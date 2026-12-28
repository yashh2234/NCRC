<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Notification;
use App\Models\PmcPourCard;
use App\Models\PmcProject;
use App\Models\User;
use App\Services\PmcPourTasks;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * PMC: Concrete Pour Cards, one per pour (Concrete_Pour_Card Rev 2). No pour approval (removed 28 Dec 2026):
 * 1. The site engineer fills the header, Part A (pre-pour inspection) and, on pour day, Part B (truck by truck) and marks
 *    the card Poured; the header and Parts A and B are locked from then on.
 * 2. Part C (cube results, curing) when the results come; the Project Manager closes the card. Cube test reminders: PmcPourTasks.
 * Poured and closed cards (and the older approved ones) count as signed: the DPR of the pour date lists them, the client
 * portal shows them.
 */
class PmcPourCardController extends Controller
{
    /** The header and Part A: locked once the card is marked poured */
    private const PART_A = [
        'planned_time', 'contractor', 'element', 'element_other', 'location', 'drawing', 'grade', 'grade_other', 'mix_ref', 'est_qty',
        'source', 'rmc_plant', 'placing', 'checks', 'cover_mm', 'contractor_engineer',
    ];

    /** Parts B and C (B locked once poured unless a checker edits a closed card, C open after the pour) */
    private const PART_BC = [
        'trucks', 'pour_start', 'pour_end', 'total_poured', 'cube_sets', 'cube_ids', 'cold_joint', 'cold_joint_note',
        'cubes', 'curing_method', 'curing_from', 'curing_to', 'deshutter_date', 'defects', 'ncr_no', 'close_contractor',
    ];

    /** The 8 checks of Part A */
    public const CHECKS = ['line', 'formwork', 'rebar', 'cover', 'anchor', 'clean', 'vibrators', 'curing'];

    /** Not poured yet: everything can be changed ('approved' = cards approved before the approval step was removed) */
    private const OPEN = ['draft', 'approved'];

    public function index(Request $request, PmcProject $pmcProject): JsonResponse
    {
        $this->allowed($request);
        $list = PmcPourCard::query()->where('project_id', $pmcProject->id)->orderByDesc('pour_date')->orderByDesc('id')->limit(500)->get();
        $names = $this->names($list->flatMap(fn (PmcPourCard $c) => [$c->submitted_by, $c->approved_by, $c->created_by, $c->poured_by, $c->closed_by])->all());

        return response()->json(['data' => $list->map(fn (PmcPourCard $c) => $c->toApi($names, false))->values()]);
    }

    public function show(Request $request, PmcPourCard $pmcPourCard): JsonResponse
    {
        $this->allowed($request);

        return response()->json(['data' => $this->full($pmcPourCard)]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $this->allowed($request);
        $values = $request->validate([
            'project_id' => ['required', 'integer', 'exists:pmc_projects,id'],
            'pour_date' => ['nullable', 'date'],
            'data' => ['required', 'array'],
        ]);
        $this->size($values['data']);
        $card = PmcPourCard::create([
            'project_id' => $values['project_id'], 'pour_date' => $values['pour_date'] ?? null,
            'report_no' => PmcProject::nextReportNo((int) $values['project_id'], 'PC'), 'status' => 'draft',
            'data' => $this->only($values['data'], self::PART_A) + $this->only($values['data'], self::PART_BC), 'created_by' => $user->id, 'updated_by' => $user->id,
        ]);

        return response()->json(['data' => $this->full($card)], 201);
    }

    /** What can be changed follows the stage: everything before the pour, Parts B and C after */
    public function update(Request $request, PmcPourCard $pmcPourCard): JsonResponse
    {
        $user = $this->allowed($request);
        $values = $request->validate(['pour_date' => ['nullable', 'date'], 'data' => ['required', 'array']]);
        $this->size($values['data']);
        $status = $pmcPourCard->status;
        abort_if($status === 'closed' && ! $this->canCheck($user, $pmcPourCard->project), 403, 'This card is closed. Only those who check the reports can change it.');
        $old = is_array($pmcPourCard->data) ? $pmcPourCard->data : [];
        $new = $values['data'];
        $open = in_array($status, self::OPEN, true);
        $data = ($open ? $this->only($new, self::PART_A) : $this->only($old, self::PART_A)) + $this->only($new, self::PART_BC);
        $pmcPourCard->update([
            'data' => $data, 'updated_by' => $user->id,
            // Sent with Part A; a save without it keeps the date
            'pour_date' => $open && $request->exists('pour_date') ? ($values['pour_date'] ?? null) : $pmcPourCard->pour_date,
        ]);
        app(PmcPourTasks::class)->closeDone($pmcPourCard, $user);

        return response()->json(['data' => $this->full($pmcPourCard)]);
    }

    public function destroy(Request $request, PmcPourCard $pmcPourCard): JsonResponse
    {
        $user = $this->allowed($request);
        abort_unless(
            $user->isFullAdmin() || (in_array($pmcPourCard->status, self::OPEN, true)
                && ($pmcPourCard->created_by === $user->id || $this->canCheck($user, $pmcPourCard->project))),
            403, 'A poured card can only be deleted by an admin.'
        );
        app(PmcPourTasks::class)->cancel($pmcPourCard, $user);
        $pmcPourCard->delete();

        return response()->json(['message' => 'Pour card deleted']);
    }

    /** The header, Part A and Part B filled: the concrete is poured */
    public function poured(Request $request, PmcPourCard $pmcPourCard): JsonResponse
    {
        $user = $this->allowed($request);
        abort_unless(in_array($pmcPourCard->status, self::OPEN, true), 422, 'This card is already marked poured.');
        $d = is_array($pmcPourCard->data) ? $pmcPourCard->data : [];
        $missing = array_keys(array_filter([
            'Date' => ! $pmcPourCard->pour_date,
            'Element' => trim((string) ($d['element'] ?? '')) === '' || (($d['element'] ?? '') === 'Other' && trim((string) ($d['element_other'] ?? '')) === ''),
            'Location / Grid' => trim((string) ($d['location'] ?? '')) === '',
            'Concrete grade' => trim((string) ($d['grade'] ?? '')) === '' || (($d['grade'] ?? '') === 'Other' && trim((string) ($d['grade_other'] ?? '')) === ''),
            'Est. quantity' => trim((string) ($d['est_qty'] ?? '')) === '',
        ]));
        abort_if($missing !== [], 422, 'Fill these first: '.implode(', ', $missing).'.');
        $checks = is_array($d['checks'] ?? null) ? $d['checks'] : [];
        $open = array_filter(self::CHECKS, fn ($k) => ! in_array($checks[$k] ?? '', ['Y', 'N', 'NA'], true));
        abort_if($open !== [], 422, 'Answer all 8 checks of Part A (Y, N or NA).');
        abort_if($pmcPourCard->pouredQty() <= 0, 422, 'Fill Part B first: the trucks or the total poured (cum).');
        $pmcPourCard->update(['status' => 'poured', 'poured_by' => $user->id, 'poured_at' => now(), 'updated_by' => $user->id]);

        return response()->json(['data' => $this->full($pmcPourCard)]);
    }

    /** Part C filled: the Project Manager closes the card */
    public function close(Request $request, PmcPourCard $pmcPourCard): JsonResponse
    {
        $user = $this->allowed($request);
        abort_unless($this->canCheck($user, $pmcPourCard->project), 403, 'Only those who check this project\'s reports can close a pour card.');
        abort_unless($pmcPourCard->status === 'poured', 422, 'Only a poured card can be closed.');
        abort_unless($pmcPourCard->hasResults(28), 422, 'Fill the 28-day result of every cube set in Part C first.');
        abort_if(array_filter($pmcPourCard->cubes(), fn ($c) => ! in_array($c['result'] ?? '', ['pass', 'fail'], true)) !== [], 422, 'Mark every cube set Pass or Fail in Part C first.');
        $pmcPourCard->update(['status' => 'closed', 'closed_by' => $user->id, 'closed_at' => now(), 'updated_by' => $user->id]);
        app(PmcPourTasks::class)->closeDone($pmcPourCard, $user);
        $to = (int) ($pmcPourCard->poured_by ?: $pmcPourCard->submitted_by ?: $pmcPourCard->created_by);
        if ($to && $to !== $user->id) {
            $this->notify($to, $pmcPourCard, 'Pour card closed', "Closed by {$user->name}.");
        }
        foreach ($pmcPourCard->project?->clientUserIds() ?? [] as $client) {
            $this->notify($client, $pmcPourCard, 'Concrete pour card closed', 'Cube results in, ready to view.', 'client_pour');
        }

        return response()->json(['data' => $this->full($pmcPourCard)]);
    }

    private function full(PmcPourCard $card): array
    {
        $card->loadMissing('project');

        return $card->toApi($this->names([$card->submitted_by, $card->approved_by, $card->created_by, $card->poured_by, $card->closed_by]));
    }

    private function only(array $data, array $keys): array
    {
        return array_intersect_key($data, array_flip($keys));
    }

    private function size(array $data): void
    {
        abort_if(strlen((string) json_encode($data)) > 200_000, 422, 'The card is too large to save.');
    }

    private function notify(int $userId, PmcPourCard $card, string $title, string $message, string $type = 'pmc_pour'): void
    {
        $card->loadMissing('project');
        $what = implode(' · ', array_filter([$card->report_no, $card->elementText(), trim((string) ($card->data['location'] ?? '')), $card->pour_date?->format('d/m/Y'), $card->project?->short_name]));
        Notification::create([
            'user_id' => $userId, 'type' => $type, 'title' => $title,
            'message' => mb_strimwidth("{$what} · {$message}", 0, 400, '…'),
            'data' => ['pour_id' => $card->id, 'project_id' => $card->project_id], 'created_at' => now(),
        ]);
    }

    /** @return array<int, string> */
    private function names(array $ids): array
    {
        $ids = array_values(array_unique(array_filter(array_map('intval', $ids))));

        return $ids ? User::query()->whereIn('id', $ids)->get()->mapWithKeys(fn (User $u) => [$u->id => $u->name])->all() : [];
    }

    private function canCheck(User $user, ?PmcProject $project): bool
    {
        return $user->isFullAdmin() || ($project && in_array($user->id, $project->checkerIds(), true));
    }

    private function allowed(Request $request): User
    {
        $user = $request->user();
        abort_unless($user instanceof User && $user->canOpen('pmc'), 403, 'You do not have access to PMC.');

        return $user;
    }
}
