<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Notification;
use App\Models\PmcProject;
use App\Models\PmcReport;
use App\Models\PmcWeeklyReport;
use App\Models\User;
use App\Services\PmcWeeklyFill;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * PMC: Weekly Progress Reports (7 days from the project start). Made by itself as a Draft when the DPR of the week's last
 * day is approved (or 2 days after the week, pmc:weekly-auto), filled from the week's approved DPRs (PmcWeeklyFill); the
 * Project Manager can also start one. It is sent for checking, approved or sent back like a DPR. Approved ones
 * are shown in the client portal. Its photos are picked from the week's DPRs (the DPRs' own files).
 */
class PmcWeeklyController extends Controller
{
    /** A project's weekly reports, newest week first (without the sheets) */
    public function index(Request $request, PmcProject $pmcProject): JsonResponse
    {
        $this->allowed($request);
        $list = PmcWeeklyReport::query()->with('project')->where('project_id', $pmcProject->id)->orderByDesc('week_start')->limit(300)->get();
        $names = $this->names($list->flatMap(fn (PmcWeeklyReport $r) => [$r->submitted_by, $r->approved_by, $r->created_by])->all());

        return response()->json(['data' => $list->map(fn (PmcWeeklyReport $r) => $r->toApi($names, false))->values()]);
    }

    /**
     * What a week's report is filled from: the project's approved DPRs of that week (with their sheets), and the
     * quantities of work done and materials received in all its approved DPRs up to the week's end (cumulative)
     */
    public function weekDprs(Request $request, PmcProject $pmcProject): JsonResponse
    {
        $this->allowed($request);
        $date = $request->validate(['week_start' => ['required', 'date']])['week_start'];

        return response()->json(['data' => $this->weekJson(app(PmcWeeklyFill::class)->week($pmcProject, $date))]);
    }

    /** "Fill from DPRs": the report's data as on the page, filled from its week's DPRs (as the reports made by themselves) */
    public function fill(Request $request, PmcProject $pmcProject): JsonResponse
    {
        $this->allowed($request);
        $values = $request->validate(['week_start' => ['required', 'date'], 'data' => ['nullable', 'array']]);
        abort_if(strlen((string) json_encode($values['data'] ?? [])) > 1_000_000, 422, 'The report is too large.');
        $filler = app(PmcWeeklyFill::class);
        $week = $filler->week($pmcProject, $values['week_start']);
        $data = $filler->fill($values['data'] ?? $filler->emptyData($pmcProject), $week, $pmcProject);

        return response()->json(['data' => ['data' => $data, 'week' => $this->weekJson($week)]]);
    }

    /** Empty lists and maps go out as JSON objects where the page expects them */
    private function weekJson(array $week): array
    {
        $week['dprs'] = array_map(fn ($r) => ['data' => $r['data'] ?: (object) []] + $r, $week['dprs']);
        $week['cum'] = ['work' => (object) $week['cum']['work'], 'materials' => (object) $week['cum']['materials']];

        return $week;
    }

    public function show(Request $request, PmcWeeklyReport $pmcWeeklyReport): JsonResponse
    {
        $this->allowed($request);

        return response()->json(['data' => $this->full($pmcWeeklyReport)]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $this->allowed($request);
        $values = $this->validated($request, null);
        $project = PmcProject::query()->findOrFail($values['project_id']);
        $report = PmcWeeklyReport::create($values + [
            'report_no' => $this->nextNo($project->id), 'status' => 'draft', 'created_by' => $user->id, 'updated_by' => $user->id,
        ]);

        return response()->json(['data' => $this->full($report)], 201);
    }

    public function update(Request $request, PmcWeeklyReport $pmcWeeklyReport): JsonResponse
    {
        $user = $this->allowed($request);
        $values = $this->validated($request, $pmcWeeklyReport);
        unset($values['project_id']);
        if ($pmcWeeklyReport->status === 'approved') {
            // A checked report that is changed needs checking again
            abort_unless($this->canCheck($user, $pmcWeeklyReport->project), 403, 'This report is approved. Only those who check the reports can change it.');
            $values += ['status' => 'draft', 'approved_by' => null, 'approved_at' => null];
        }
        $pmcWeeklyReport->update($values + ['updated_by' => $user->id]);

        return response()->json(['data' => $this->full($pmcWeeklyReport)]);
    }

    public function destroy(Request $request, PmcWeeklyReport $pmcWeeklyReport): JsonResponse
    {
        $user = $this->allowed($request);
        abort_unless(
            $user->isFullAdmin() || ($pmcWeeklyReport->status !== 'approved' && ($pmcWeeklyReport->created_by === $user->id || $this->canCheck($user, $pmcWeeklyReport->project))),
            403, 'You cannot delete this report.'
        );
        $pmcWeeklyReport->delete();

        return response()->json(['message' => 'Report deleted']);
    }

    /** Project Manager → those who check the reports (the Senior PM) */
    public function submit(Request $request, PmcWeeklyReport $pmcWeeklyReport): JsonResponse
    {
        $user = $this->allowed($request);
        abort_if($pmcWeeklyReport->status === 'approved', 422, 'This report is already approved.');
        // Prepared by stays who made it: a checker who changes it and sends it again is not put in their place
        $preparer = $user->id;
        if ($this->canCheck($user, $pmcWeeklyReport->project)) {
            $preparer = $pmcWeeklyReport->submitted_by ?: $pmcWeeklyReport->created_by ?: $user->id;
        }
        $pmcWeeklyReport->update([
            'status' => 'submitted', 'return_reason' => null, 'submitted_by' => $preparer,
            'submitted_at' => $preparer === $user->id || ! $pmcWeeklyReport->submitted_at ? now() : $pmcWeeklyReport->submitted_at, 'updated_by' => $user->id,
        ]);
        foreach ($pmcWeeklyReport->project?->checkerIds() ?? [] as $to) {
            if ($to !== $user->id) {
                $this->notify($to, $pmcWeeklyReport, 'Weekly report to check', "{$user->name} sent it for checking.");
            }
        }

        return response()->json(['data' => $this->full($pmcWeeklyReport)]);
    }

    public function approve(Request $request, PmcWeeklyReport $pmcWeeklyReport): JsonResponse
    {
        $user = $this->allowed($request);
        abort_unless($this->canCheck($user, $pmcWeeklyReport->project), 403, 'Only those who check this project\'s reports can approve it.');
        abort_unless($pmcWeeklyReport->status === 'submitted', 422, 'Only a report sent for checking can be approved.');
        $pmcWeeklyReport->update(['status' => 'approved', 'approved_by' => $user->id, 'approved_at' => now(), 'return_reason' => null]);
        $to = (int) ($pmcWeeklyReport->submitted_by ?: $pmcWeeklyReport->created_by);
        if ($to && $to !== $user->id) {
            $this->notify($to, $pmcWeeklyReport, 'Weekly report approved', "Checked by {$user->name}.");
        }
        // Client portal: the project's client logins see it from now on
        foreach ($pmcWeeklyReport->project?->clientUserIds() ?? [] as $client) {
            $this->notify($client, $pmcWeeklyReport, 'New weekly progress report', 'Approved and ready to view.', 'client_wpr');
        }
        // The month's report: made when this is the month's last week, filled again while it is a Draft / Sent back
        app(\App\Services\PmcMonthlyFill::class)->afterWeeklyApproved($pmcWeeklyReport);

        return response()->json(['data' => $this->full($pmcWeeklyReport)]);
    }

    public function sendBack(Request $request, PmcWeeklyReport $pmcWeeklyReport): JsonResponse
    {
        $user = $this->allowed($request);
        abort_unless($this->canCheck($user, $pmcWeeklyReport->project), 403, 'Only those who check this project\'s reports can send it back.');
        abort_unless($pmcWeeklyReport->status === 'submitted', 422, 'Only a report sent for checking can be sent back.');
        $reason = trim((string) $request->validate(['reason' => ['required', 'string', 'max:1000']])['reason']);
        $pmcWeeklyReport->update(['status' => 'returned', 'return_reason' => $reason]);
        $to = (int) ($pmcWeeklyReport->submitted_by ?: $pmcWeeklyReport->created_by);
        if ($to && $to !== $user->id) {
            $this->notify($to, $pmcWeeklyReport, 'Weekly report sent back', "{$user->name}: {$reason}");
        }

        return response()->json(['data' => $this->full($pmcWeeklyReport)]);
    }

    private function full(PmcWeeklyReport $report): array
    {
        $report->loadMissing('project');

        return $report->toApi($this->names([$report->submitted_by, $report->approved_by, $report->created_by]));
    }

    /** WPR/001, WPR/002 … numbered within the project */
    private function nextNo(int $projectId): string
    {
        return PmcProject::nextReportNo($projectId, 'WPR');
    }

    private function validated(Request $request, ?PmcWeeklyReport $report): array
    {
        $values = $request->validate([
            'project_id' => [$report ? 'nullable' : 'required', 'integer', 'exists:pmc_projects,id'],
            'week_start' => ['required', 'date'],
            'data' => ['required', 'array'],
        ]);
        abort_if(strlen((string) json_encode($values['data'])) > 1_000_000, 422, 'The report is too large to save.');
        // A week runs from the project's start date (7 days); Monday to Sunday without a start date
        $projectId = $report?->project_id ?? (int) $values['project_id'];
        $values['week_start'] = PmcWeeklyReport::weekStartFor(PmcProject::query()->find($projectId), $values['week_start'])->toDateString();
        $taken = PmcWeeklyReport::query()->where('project_id', $projectId)->whereDate('week_start', $values['week_start'])
            ->when($report, fn ($q) => $q->whereKeyNot($report->id))->value('report_no');
        abort_if($taken !== null, 422, "There is already a weekly report for this week ({$taken}). Open that one instead.");
        // Photos only from this project's DPRs
        $refs = (new PmcWeeklyReport(['data' => $values['data']]))->photoRefs();
        if ($refs) {
            $own = PmcReport::query()->where('project_id', $projectId)->whereIn('id', array_keys($refs))->count();
            abort_if($own !== count($refs), 422, 'A photo is not from this project\'s DPRs.');
        }

        return $values;
    }

    private function notify(int $userId, PmcWeeklyReport $report, string $title, string $message, string $type = 'pmc_wpr'): void
    {
        $report->loadMissing('project');
        $period = $report->week_start ? $report->week_start->format('d/m').'–'.$report->week_start->copy()->addDays(6)->format('d/m/Y') : '';
        Notification::create([
            'user_id' => $userId, 'type' => $type, 'title' => $title,
            'message' => mb_strimwidth("{$report->report_no} · {$period} · {$report->project?->short_name} · {$message}", 0, 400, '…'),
            'data' => ['weekly_id' => $report->id, 'project_id' => $report->project_id], 'created_at' => now(),
        ]);
    }

    /** @return array<int, string> */
    private function names(array $ids): array
    {
        $ids = array_values(array_unique(array_filter(array_map('intval', $ids))));

        return $ids ? User::query()->whereIn('id', $ids)->get()->mapWithKeys(fn (User $u) => [$u->id => $u->name])->all() : [];
    }

    /** One of those who check the project's reports, or a full admin (also when the project has none) */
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
