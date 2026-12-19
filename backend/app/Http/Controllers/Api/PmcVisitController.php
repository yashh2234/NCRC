<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Notification;
use App\Models\PmcProject;
use App\Models\PmcScheduleUpdate;
use App\Models\PmcVisitReport;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * PMC: Senior PM Site Visit Reports (format Rev 1). Those who check the project's reports (and admins) make one per
 * visit and finalise it themselves: no second approval. A draft is seen by them only (it reviews the site team); a
 * final one by everyone with PMC, and by the client in the client portal.
 */
class PmcVisitController extends Controller
{
    private const DISK = 'local';

    /** A project's visit reports, newest first (without the sheets) */
    public function index(Request $request, PmcProject $pmcProject): JsonResponse
    {
        $user = $this->allowed($request);
        $list = PmcVisitReport::query()->where('project_id', $pmcProject->id)
            ->when(! $this->canCheck($user, $pmcProject), fn ($q) => $q->where('status', 'final'))
            ->orderByDesc('visit_date')->limit(300)
            ->get(['id', 'project_id', 'report_no', 'visit_date', 'status', 'finalised_by', 'finalised_at', 'created_by', 'updated_at']);
        $names = $this->names($list->flatMap(fn (PmcVisitReport $r) => [$r->finalised_by, $r->created_by])->all());

        return response()->json(['data' => $list->map(fn (PmcVisitReport $r) => $r->toApi($names, false))->values()]);
    }

    /**
     * What a new report starts with: who the Senior PM is, planned / actual % of the latest approved project schedule,
     * and the last final visit before this date (its open actions go to section 08)
     */
    public function start(Request $request, PmcProject $pmcProject): JsonResponse
    {
        $user = $this->checker($request, $pmcProject);
        $date = $request->validate(['date' => ['required', 'date_format:Y-m-d']])['date'];
        $schedule = PmcScheduleUpdate::query()->where('project_id', $pmcProject->id)->where('status', 'approved')
            ->whereDate('data_date', '<=', $date)->orderByDesc('data_date')->first(['id', 'report_no', 'data_date', 'planned_pct', 'actual_pct']);
        $last = PmcVisitReport::query()->where('project_id', $pmcProject->id)->where('status', 'final')
            ->whereDate('visit_date', '<', $date)->orderByDesc('visit_date')->first();
        $checkers = $pmcProject->checkerIds();
        $senior = in_array($user->id, $checkers, true) || ! $checkers ? $user->name : ($this->names([$checkers[0]])[$checkers[0]] ?? $user->name);

        return response()->json(['data' => [
            'senior_pm' => $senior,
            'schedule' => $schedule ? [
                'report_no' => $schedule->report_no ?? '', 'data_date' => $schedule->data_date?->format('Y-m-d') ?? '',
                'planned_pct' => $schedule->planned_pct === null ? null : (float) $schedule->planned_pct,
                'actual_pct' => $schedule->actual_pct === null ? null : (float) $schedule->actual_pct,
            ] : null,
            'last' => $last?->toApi(),
        ]]);
    }

    public function show(Request $request, PmcVisitReport $pmcVisitReport): JsonResponse
    {
        $this->visible($request, $pmcVisitReport);

        return response()->json(['data' => $this->full($pmcVisitReport)]);
    }

    public function store(Request $request): JsonResponse
    {
        $values = $this->validated($request, null);
        $project = PmcProject::query()->findOrFail($values['project_id']);
        $user = $this->checker($request, $project);
        $report = PmcVisitReport::create($values + [
            'report_no' => PmcProject::nextReportNo($project->id, 'SPM'), 'status' => 'draft', 'created_by' => $user->id, 'updated_by' => $user->id,
        ]);
        $this->claimFiles($report);

        return response()->json(['data' => $this->full($report)], 201);
    }

    /** A final report that is changed is a draft again: the client sees it once it is finalised again */
    public function update(Request $request, PmcVisitReport $pmcVisitReport): JsonResponse
    {
        $user = $this->checker($request, $pmcVisitReport->project);
        $values = $this->validated($request, $pmcVisitReport);
        unset($values['project_id']);
        $before = $pmcVisitReport->files();
        $pmcVisitReport->update($values + ['status' => 'draft', 'finalised_by' => null, 'finalised_at' => null, 'updated_by' => $user->id]);
        $this->claimFiles($pmcVisitReport);
        foreach (array_diff($before, $pmcVisitReport->files()) as $gone) {
            Storage::disk(self::DISK)->delete($pmcVisitReport->dir().'/'.$gone);
        }

        return response()->json(['data' => $this->full($pmcVisitReport)]);
    }

    public function destroy(Request $request, PmcVisitReport $pmcVisitReport): JsonResponse
    {
        $user = $this->checker($request, $pmcVisitReport->project);
        abort_if($pmcVisitReport->isFinal() && ! $user->isFullAdmin(), 403, 'Only an admin can delete a final report.');
        Storage::disk(self::DISK)->deleteDirectory($pmcVisitReport->dir());
        $pmcVisitReport->delete();

        return response()->json(['message' => 'Report deleted']);
    }

    /** Final: the people assigned and the project's client logins get a notice and see it from now on */
    public function finalise(Request $request, PmcVisitReport $pmcVisitReport): JsonResponse
    {
        $user = $this->checker($request, $pmcVisitReport->project);
        abort_if($pmcVisitReport->isFinal(), 422, 'This report is already final.');
        $pmcVisitReport->update(['status' => 'final', 'finalised_by' => $user->id, 'finalised_at' => now(), 'updated_by' => $user->id]);
        foreach ($pmcVisitReport->project?->assignedIds() ?? [] as $to) {
            if ($to !== $user->id) {
                $this->notify($to, $pmcVisitReport, 'Site visit report', "Finalised by {$user->name}.", 'pmc_visit');
            }
        }
        foreach ($pmcVisitReport->project?->clientUserIds() ?? [] as $client) {
            $this->notify($client, $pmcVisitReport, 'New site visit report', 'Ready to view.', 'client_visit');
        }

        return response()->json(['data' => $this->full($pmcVisitReport)]);
    }

    /** A photo of a saved report, or one just added to it and not saved yet (pmc/new) */
    public function file(Request $request, PmcVisitReport $pmcVisitReport, string $name): StreamedResponse
    {
        $this->visible($request, $pmcVisitReport);
        abort_unless(preg_match('/^[A-Za-z0-9]{24}\.(jpg|jpeg|png|webp)$/', $name) === 1, 404);
        $disk = Storage::disk(self::DISK);
        $path = $pmcVisitReport->dir().'/'.$name;
        if (! $disk->exists($path)) {
            $path = 'pmc/new/'.$name;
        }
        abort_unless($disk->exists($path), 404);

        return $disk->response($path, null, ['Cache-Control' => 'private, max-age=86400']);
    }

    private function full(PmcVisitReport $report): array
    {
        return $report->toApi($this->names([$report->finalised_by, $report->created_by]));
    }

    private function validated(Request $request, ?PmcVisitReport $report): array
    {
        $values = $request->validate([
            'project_id' => [$report ? 'nullable' : 'required', 'integer', 'exists:pmc_projects,id'],
            'visit_date' => ['required', 'date_format:Y-m-d'],
            'data' => ['required', 'array'],
        ]);
        abort_if(strlen((string) json_encode($values['data'])) > 1_000_000, 422, 'The report is too large to save.');
        $projectId = $report?->project_id ?? (int) $values['project_id'];
        $taken = PmcVisitReport::query()->where('project_id', $projectId)->whereDate('visit_date', $values['visit_date'])
            ->when($report, fn ($q) => $q->whereKeyNot($report->id))->value('report_no');
        abort_if($taken !== null, 422, "There is already a visit report for this date ({$taken}). Open that one instead.");

        return $values;
    }

    /** Photos uploaded in the form move from pmc/new to the report's folder when it is saved */
    private function claimFiles(PmcVisitReport $report): void
    {
        $disk = Storage::disk(self::DISK);
        foreach ($report->files() as $name) {
            if (! $disk->exists($report->dir().'/'.$name) && $disk->exists('pmc/new/'.$name)) {
                $disk->move('pmc/new/'.$name, $report->dir().'/'.$name);
            }
        }
    }

    private function notify(int $userId, PmcVisitReport $report, string $title, string $message, string $type): void
    {
        Notification::create([
            'user_id' => $userId, 'type' => $type, 'title' => $title,
            'message' => mb_strimwidth("{$report->report_no} · {$report->visit_date?->format('d/m/Y')} · {$report->project?->short_name} · {$message}", 0, 400, '…'),
            'data' => ['visit_id' => $report->id, 'project_id' => $report->project_id], 'created_at' => now(),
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

    /** One of those who check the project's reports, or a full admin */
    private function checker(Request $request, ?PmcProject $project): User
    {
        $user = $this->allowed($request);
        abort_unless($this->canCheck($user, $project), 403, 'Site visit reports are made by those who check this project\'s reports.');

        return $user;
    }

    /** A draft is seen only by those who can make it */
    private function visible(Request $request, PmcVisitReport $report): void
    {
        $user = $this->allowed($request);
        abort_unless($report->isFinal() || $this->canCheck($user, $report->project), 403, 'This site visit report is not final yet.');
    }

    private function allowed(Request $request): User
    {
        $user = $request->user();
        abort_unless($user instanceof User && $user->canOpen('pmc'), 403, 'You do not have access to PMC.');

        return $user;
    }
}
