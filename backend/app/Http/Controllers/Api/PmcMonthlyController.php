<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Notification;
use App\Models\PmcMonthlyReport;
use App\Models\PmcProject;
use App\Models\User;
use App\Services\PmcMonthlyFill;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * PMC: Monthly Progress Reports (a PMC month = 4 report weeks from the project start). Made by itself as a Draft when the
 * weekly report of the month's last week is approved (or 2 days after the month, pmc:weekly-auto), filled on the server
 * (PmcMonthlyFill); the Project Manager can also start one. Sent for checking, approved or sent back like the weekly
 * reports; approved ones are shown in the client portal.
 */
class PmcMonthlyController extends Controller
{
    /** A project's monthly reports, newest first (without the sheets) */
    public function index(Request $request, PmcProject $pmcProject): JsonResponse
    {
        $this->allowed($request);
        $list = PmcMonthlyReport::query()->where('project_id', $pmcProject->id)->orderByDesc('month_no')->limit(200)->get();
        $names = $this->names($list->flatMap(fn (PmcMonthlyReport $r) => [$r->submitted_by, $r->approved_by, $r->created_by])->all());

        return response()->json(['data' => $list->map(fn (PmcMonthlyReport $r) => $r->toApi($names, false))->values()]);
    }

    /** "Fill from reports": the report's data as on the page, filled from its month (as the reports made by themselves) */
    public function fill(Request $request, PmcProject $pmcProject): JsonResponse
    {
        $this->allowed($request);
        abort_unless($pmcProject->start_date, 422, 'Set the project\'s start date first: PMC months count from it.');
        $values = $request->validate(['month_no' => ['required', 'integer', 'between:1,500'], 'data' => ['nullable', 'array']]);
        abort_if(strlen((string) json_encode($values['data'] ?? [])) > 1_000_000, 422, 'The report is too large.');
        $filler = app(PmcMonthlyFill::class);
        $src = $filler->source($pmcProject, (int) $values['month_no']);
        $data = $filler->fill($values['data'] ?? $filler->emptyData($pmcProject), $src, $pmcProject);

        return response()->json(['data' => ['data' => $data, 'source' => $filler->sourceJson($src)]]);
    }

    public function show(Request $request, PmcMonthlyReport $pmcMonthlyReport): JsonResponse
    {
        $this->allowed($request);

        return response()->json(['data' => $this->full($pmcMonthlyReport)]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $this->allowed($request);
        $values = $this->validated($request, null);
        $project = PmcProject::query()->findOrFail($values['project_id']);
        $report = PmcMonthlyReport::create($values + [
            'report_no' => PmcProject::nextReportNo($project->id, 'MPR'), 'status' => 'draft', 'created_by' => $user->id, 'updated_by' => $user->id,
        ]);

        return response()->json(['data' => $this->full($report)], 201);
    }

    public function update(Request $request, PmcMonthlyReport $pmcMonthlyReport): JsonResponse
    {
        $user = $this->allowed($request);
        $values = $this->validated($request, $pmcMonthlyReport);
        unset($values['project_id']);
        if ($pmcMonthlyReport->status === 'approved') {
            abort_unless($this->canCheck($user, $pmcMonthlyReport->project), 403, 'This report is approved. Only those who check the reports can change it.');
            $values += ['status' => 'draft', 'approved_by' => null, 'approved_at' => null];
        }
        $pmcMonthlyReport->update($values + ['updated_by' => $user->id]);

        return response()->json(['data' => $this->full($pmcMonthlyReport)]);
    }

    public function destroy(Request $request, PmcMonthlyReport $pmcMonthlyReport): JsonResponse
    {
        $user = $this->allowed($request);
        abort_unless(
            $user->isFullAdmin() || ($pmcMonthlyReport->status !== 'approved' && ($pmcMonthlyReport->created_by === $user->id || $this->canCheck($user, $pmcMonthlyReport->project))),
            403, 'You cannot delete this report.'
        );
        $pmcMonthlyReport->delete();

        return response()->json(['message' => 'Report deleted']);
    }

    public function submit(Request $request, PmcMonthlyReport $pmcMonthlyReport): JsonResponse
    {
        $user = $this->allowed($request);
        abort_if($pmcMonthlyReport->status === 'approved', 422, 'This report is already approved.');
        $preparer = $user->id;
        if ($this->canCheck($user, $pmcMonthlyReport->project)) {
            $preparer = $pmcMonthlyReport->submitted_by ?: $pmcMonthlyReport->created_by ?: $user->id;
        }
        $pmcMonthlyReport->update([
            'status' => 'submitted', 'return_reason' => null, 'submitted_by' => $preparer,
            'submitted_at' => $preparer === $user->id || ! $pmcMonthlyReport->submitted_at ? now() : $pmcMonthlyReport->submitted_at, 'updated_by' => $user->id,
        ]);
        foreach ($pmcMonthlyReport->project?->checkerIds() ?? [] as $to) {
            if ($to !== $user->id) {
                $this->notify($to, $pmcMonthlyReport, 'Monthly report to check', "{$user->name} sent it for checking.");
            }
        }

        return response()->json(['data' => $this->full($pmcMonthlyReport)]);
    }

    public function approve(Request $request, PmcMonthlyReport $pmcMonthlyReport): JsonResponse
    {
        $user = $this->allowed($request);
        abort_unless($this->canCheck($user, $pmcMonthlyReport->project), 403, 'Only those who check this project\'s reports can approve it.');
        abort_unless($pmcMonthlyReport->status === 'submitted', 422, 'Only a report sent for checking can be approved.');
        $pmcMonthlyReport->update(['status' => 'approved', 'approved_by' => $user->id, 'approved_at' => now(), 'return_reason' => null]);
        $to = (int) ($pmcMonthlyReport->submitted_by ?: $pmcMonthlyReport->created_by);
        if ($to && $to !== $user->id) {
            $this->notify($to, $pmcMonthlyReport, 'Monthly report approved', "Checked by {$user->name}.");
        }
        foreach ($pmcMonthlyReport->project?->clientUserIds() ?? [] as $client) {
            $this->notify($client, $pmcMonthlyReport, 'New monthly progress report', 'Approved and ready to view.', 'client_mpr');
        }

        return response()->json(['data' => $this->full($pmcMonthlyReport)]);
    }

    public function sendBack(Request $request, PmcMonthlyReport $pmcMonthlyReport): JsonResponse
    {
        $user = $this->allowed($request);
        abort_unless($this->canCheck($user, $pmcMonthlyReport->project), 403, 'Only those who check this project\'s reports can send it back.');
        abort_unless($pmcMonthlyReport->status === 'submitted', 422, 'Only a report sent for checking can be sent back.');
        $reason = trim((string) $request->validate(['reason' => ['required', 'string', 'max:1000']])['reason']);
        $pmcMonthlyReport->update(['status' => 'returned', 'return_reason' => $reason]);
        $to = (int) ($pmcMonthlyReport->submitted_by ?: $pmcMonthlyReport->created_by);
        if ($to && $to !== $user->id) {
            $this->notify($to, $pmcMonthlyReport, 'Monthly report sent back', "{$user->name}: {$reason}");
        }

        return response()->json(['data' => $this->full($pmcMonthlyReport)]);
    }

    private function full(PmcMonthlyReport $report): array
    {
        $report->loadMissing('project');

        return $report->toApi($this->names([$report->submitted_by, $report->approved_by, $report->created_by]));
    }

    private function validated(Request $request, ?PmcMonthlyReport $report): array
    {
        $values = $request->validate([
            'project_id' => [$report ? 'nullable' : 'required', 'integer', 'exists:pmc_projects,id'],
            'month_no' => ['required', 'integer', 'between:1,500'],
            'data' => ['required', 'array'],
        ]);
        abort_if(strlen((string) json_encode($values['data'])) > 1_000_000, 422, 'The report is too large to save.');
        $projectId = $report?->project_id ?? (int) $values['project_id'];
        $project = PmcProject::query()->find($projectId);
        abort_unless($project?->start_date, 422, 'Set the project\'s start date first: PMC months count from it.');
        $values['month_no'] = (int) $values['month_no'];
        [$start, $end] = PmcMonthlyReport::periodOf($project, $values['month_no']);
        $values['period_start'] = $start->toDateString();
        $values['period_end'] = $end->toDateString();
        $taken = PmcMonthlyReport::query()->where('project_id', $projectId)->where('month_no', $values['month_no'])
            ->when($report, fn ($q) => $q->whereKeyNot($report->id))->value('report_no');
        abort_if($taken !== null, 422, "There is already a monthly report for month {$values['month_no']} ({$taken}). Open that one instead.");

        return $values;
    }

    private function notify(int $userId, PmcMonthlyReport $report, string $title, string $message, string $type = 'pmc_mpr'): void
    {
        $report->loadMissing('project');
        $period = $report->period_start ? $report->period_start->format('d/m').'–'.$report->period_end?->format('d/m/Y') : '';
        Notification::create([
            'user_id' => $userId, 'type' => $type, 'title' => $title,
            'message' => mb_strimwidth("{$report->report_no} · Month {$report->month_no} · {$period} · {$report->project?->short_name} · {$message}", 0, 400, '…'),
            'data' => ['monthly_id' => $report->id, 'project_id' => $report->project_id], 'created_at' => now(),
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
