<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Notification;
use App\Models\PmcMonthlyReport;
use App\Models\PmcPourCard;
use App\Models\PmcProject;
use App\Models\PmcReport;
use App\Models\PmcReportComment;
use App\Models\PmcWeeklyReport;
use App\Models\PmcScheduleUpdate;
use App\Models\PmcVisitReport;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Client portal (job role Client, paths client/*): the PMC projects linked to the client login and their approved
 * reports (DPR, WPR, MPR, site visits, pour cards, schedule updates), photos, the Materials report and comments to the team. Lab reports come here later.
 * A project is linked when it is ticked for the client (on the project or the user) or the client's mobile is one
 * of the project's client mobiles (PmcProject::forClient).
 */
class ClientPortalController extends Controller
{
    /** Page load: the client's projects with their approved DPRs, newest first (one request) */
    public function home(Request $request): JsonResponse
    {
        $user = $this->client($request);
        $projects = PmcProject::forClient($user)->orderByDesc('is_active')->orderBy('short_name')->get();
        $reports = PmcReport::query()->whereIn('project_id', $projects->pluck('id'))->where('status', 'approved')
            ->orderByDesc('report_date')->limit(1000)->get(['id', 'project_id', 'report_no', 'report_date', 'approved_at']);
        $comments = PmcReportComment::query()->whereIn('report_id', $reports->pluck('id'))->groupBy('report_id')
            ->selectRaw('report_id, count(*) as n')->pluck('n', 'report_id');
        $byProject = $reports->groupBy('project_id');
        $weekly = PmcWeeklyReport::query()->whereIn('project_id', $projects->pluck('id'))->where('status', 'approved')
            ->orderByDesc('week_start')->limit(500)->get(['id', 'project_id', 'report_no', 'week_start', 'approved_at'])->groupBy('project_id');
        $schedules = PmcScheduleUpdate::query()->whereIn('project_id', $projects->pluck('id'))->where('status', 'approved')
            ->orderByDesc('data_date')->limit(500)->get(['id', 'project_id', 'report_no', 'data_date', 'planned_pct', 'actual_pct', 'approved_at'])->groupBy('project_id');
        $visits = PmcVisitReport::query()->whereIn('project_id', $projects->pluck('id'))->where('status', 'final')
            ->orderByDesc('visit_date')->limit(500)->get(['id', 'project_id', 'report_no', 'visit_date', 'finalised_at'])->groupBy('project_id');
        $monthly = PmcMonthlyReport::query()->whereIn('project_id', $projects->pluck('id'))->where('status', 'approved')
            ->orderByDesc('month_no')->limit(200)->get(['id', 'project_id', 'report_no', 'month_no', 'period_start', 'period_end', 'approved_at'])->groupBy('project_id');
        $pours = PmcPourCard::query()->whereIn('project_id', $projects->pluck('id'))->whereIn('status', PmcPourCard::SIGNED)
            ->orderByDesc('pour_date')->orderByDesc('id')->limit(500)->get()->groupBy('project_id');
        $names = $this->names($projects->pluck('project_manager_id')->all());

        return response()->json(['data' => [
            'name' => $user->name,
            'projects' => $projects->map(fn (PmcProject $p): array => [
                'id' => $p->id,
                'short_name' => $p->short_name ?? '',
                'project' => $p->project ?? '',
                'client_name' => $p->client_name ?? '',
                'start_date' => $p->start_date?->format('Y-m-d') ?? '',
                'project_manager' => $names[$p->project_manager_id] ?? '',
                'is_active' => (bool) $p->is_active,
                'reports' => ($byProject->get($p->id) ?? collect())->map(fn (PmcReport $r): array => [
                    'id' => $r->id,
                    'report_no' => $r->report_no ?? '',
                    'report_date' => $r->report_date?->format('Y-m-d') ?? '',
                    'approved_at' => $r->approved_at?->toIso8601String(),
                    'comments_count' => (int) ($comments[$r->id] ?? 0),
                ])->values(),
                // Approved Weekly Progress Reports, newest week first
                'weekly' => ($weekly->get($p->id) ?? collect())->map(fn (PmcWeeklyReport $w): array => [
                    'id' => $w->id,
                    'report_no' => $w->report_no ?? '',
                    'week_start' => $w->week_start?->format('Y-m-d') ?? '',
                    'week_end' => $w->week_start?->copy()->addDays(6)->format('Y-m-d') ?? '',
                    'approved_at' => $w->approved_at?->toIso8601String(),
                ])->values(),
                // Final Senior PM Site Visit Reports, newest first
                'visits' => ($visits->get($p->id) ?? collect())->map(fn (PmcVisitReport $v): array => [
                    'id' => $v->id, 'report_no' => $v->report_no ?? '', 'visit_date' => $v->visit_date?->format('Y-m-d') ?? '',
                    'finalised_at' => $v->finalised_at?->toIso8601String(),
                ])->values(),
                // Approved Monthly Progress Reports, newest first
                'monthly' => ($monthly->get($p->id) ?? collect())->map(fn (PmcMonthlyReport $m): array => [
                    'id' => $m->id, 'report_no' => $m->report_no ?? '', 'month_no' => (int) $m->month_no,
                    'period_start' => $m->period_start?->format('Y-m-d') ?? '', 'period_end' => $m->period_end?->format('Y-m-d') ?? '',
                    'approved_at' => $m->approved_at?->toIso8601String(),
                ])->values(),
                // Pour cards approved to pour, poured or closed, newest pour first
                'pours' => ($pours->get($p->id) ?? collect())->map(fn (PmcPourCard $c): array => $c->summary() + [
                    'pour_date' => $c->pour_date?->format('Y-m-d') ?? '',
                ])->values(),
                // Approved updates of the project schedule, newest first
                'schedules' => ($schedules->get($p->id) ?? collect())->map(fn (PmcScheduleUpdate $u): array => [
                    'id' => $u->id, 'report_no' => $u->report_no ?? '', 'data_date' => $u->data_date?->format('Y-m-d') ?? '',
                    'planned_pct' => $u->planned_pct === null ? null : (float) $u->planned_pct, 'actual_pct' => $u->actual_pct === null ? null : (float) $u->actual_pct,
                    'approved_at' => $u->approved_at?->toIso8601String(),
                ])->values(),
            ])->values(),
        ]]);
    }

    /** One approved DPR with its project header and comments */
    public function show(Request $request, PmcReport $pmcReport): JsonResponse
    {
        $this->client($request);
        $this->visible($request, $pmcReport);

        return response()->json(['data' => $this->full($pmcReport)]);
    }

    /**
     * Photos tab: the site photos of the project's latest approved DPRs (30 reports, newest first, 120 photos at
     * most). Each photo is loaded on its own (client/reports/{id}/files/…) when shown.
     */
    public function photos(Request $request, PmcProject $pmcProject): JsonResponse
    {
        $user = $this->client($request);
        abort_unless(PmcProject::forClient($user)->whereKey($pmcProject->id)->exists(), 404, 'This project is not available.');
        $photos = PmcReport::query()->where('project_id', $pmcProject->id)->where('status', 'approved')
            ->orderByDesc('report_date')->limit(30)->get(['id', 'report_no', 'report_date', 'data'])
            ->flatMap(fn (PmcReport $r) => collect((array) ($r->data['photos'] ?? []))
                ->filter(fn ($p) => is_array($p) && trim((string) ($p['file'] ?? '')) !== '')
                ->map(fn (array $p): array => [
                    'report_id' => $r->id, 'report_no' => $r->report_no ?? '', 'report_date' => $r->report_date?->format('Y-m-d') ?? '',
                    'file' => (string) $p['file'], 'location' => (string) ($p['location'] ?? ''), 'activity' => (string) ($p['activity'] ?? ''),
                ]))
            ->take(120)->values();

        return response()->json(['data' => $photos]);
    }

    /** Materials report: materials received and work done, day by day, from the project's approved DPRs (as staff see it) */
    public function materials(Request $request, PmcProject $pmcProject): JsonResponse
    {
        $user = $this->client($request);
        abort_unless(PmcProject::forClient($user)->whereKey($pmcProject->id)->exists(), 404, 'This project is not available.');
        [$from, $to] = PmcReport::materialRange($request);

        return response()->json(['data' => PmcReport::materialDays($pmcProject->id, $from, $to)]);
    }

    /** One approved Weekly Progress Report with its project header */
    public function weekly(Request $request, PmcWeeklyReport $pmcWeeklyReport): JsonResponse
    {
        $this->client($request);
        abort_unless(
            $pmcWeeklyReport->status === 'approved' && PmcProject::forClient($request->user())->whereKey($pmcWeeklyReport->project_id)->exists(),
            404, 'This report is not available.'
        );
        $pmcWeeklyReport->loadMissing('project');
        $p = $pmcWeeklyReport->project;
        $names = $this->names([$pmcWeeklyReport->submitted_by, $pmcWeeklyReport->created_by, $pmcWeeklyReport->approved_by, ...$p->assignedIds()]);
        $row = $pmcWeeklyReport->toApi($names);
        unset($row['return_reason'], $row['created_by'], $row['submitted_by']);
        $project = array_diff_key($p->toApi($names), array_flip(['client_user_ids', 'client_mobiles', 'site_lat', 'site_lng', 'site_link', 'assigned_ids', 'work_packages']));

        return response()->json(['data' => $row + ['project' => $project]]);
    }

    /** One approved Monthly Progress Report with its project header */
    public function monthly(Request $request, PmcMonthlyReport $pmcMonthlyReport): JsonResponse
    {
        $this->client($request);
        abort_unless(
            $pmcMonthlyReport->status === 'approved' && PmcProject::forClient($request->user())->whereKey($pmcMonthlyReport->project_id)->exists(),
            404, 'This report is not available.'
        );

        return response()->json(['data' => $this->withProject($pmcMonthlyReport, [$pmcMonthlyReport->submitted_by, $pmcMonthlyReport->created_by, $pmcMonthlyReport->approved_by])]);
    }

    /** One pour card (approved to pour, poured or closed) with its project header */
    public function pourCard(Request $request, PmcPourCard $pmcPourCard): JsonResponse
    {
        $this->client($request);
        abort_unless(
            $pmcPourCard->isPublic() && PmcProject::forClient($request->user())->whereKey($pmcPourCard->project_id)->exists(),
            404, 'This pour card is not available.'
        );

        return response()->json(['data' => $this->withProject($pmcPourCard, [$pmcPourCard->submitted_by, $pmcPourCard->created_by, $pmcPourCard->approved_by, $pmcPourCard->poured_by, $pmcPourCard->closed_by])]);
    }

    /** A report as the print needs it, with its project's header (nothing about the team's own work) */
    private function withProject(PmcMonthlyReport|PmcPourCard $report, array $people): array
    {
        $report->loadMissing('project');
        $p = $report->project;
        $names = $this->names([...$people, ...$p->assignedIds()]);
        $row = $report->toApi($names);
        unset($row['return_reason'], $row['created_by'], $row['submitted_by']);
        $project = array_diff_key($p->toApi($names), array_flip(['client_user_ids', 'client_mobiles', 'site_lat', 'site_lng', 'site_link', 'assigned_ids', 'work_packages']));

        return $row + ['project' => $project];
    }

    /** One final Senior PM Site Visit Report with its project header */
    public function visit(Request $request, PmcVisitReport $pmcVisitReport): JsonResponse
    {
        $this->visitVisible($request, $pmcVisitReport);
        $p = $pmcVisitReport->project;
        $names = $this->names([$pmcVisitReport->finalised_by, $pmcVisitReport->created_by, ...$p->assignedIds()]);
        $project = array_diff_key($p->toApi($names), array_flip(['client_user_ids', 'client_mobiles', 'site_lat', 'site_lng', 'site_link', 'assigned_ids', 'work_packages']));

        return response()->json(['data' => $pmcVisitReport->toApi($names) + ['project' => $project]]);
    }

    /** A photo of a final visit report the client sees */
    public function visitFile(Request $request, PmcVisitReport $pmcVisitReport, string $name): StreamedResponse
    {
        $this->visitVisible($request, $pmcVisitReport);
        abort_unless(in_array($name, $pmcVisitReport->files(), true), 404);
        $disk = Storage::disk('local');
        $path = $pmcVisitReport->dir().'/'.$name;
        abort_unless($disk->exists($path), 404);

        return $disk->response($path, null, ['Cache-Control' => 'private, max-age=86400']);
    }

    private function visitVisible(Request $request, PmcVisitReport $report): void
    {
        $user = $this->client($request);
        abort_unless($report->isFinal() && PmcProject::forClient($user)->whereKey($report->project_id)->exists(), 404, 'This report is not available.');
    }

    /** One approved schedule update with its project header, and the approved updates up to it (S-curve, log) */
    public function schedule(Request $request, PmcScheduleUpdate $pmcScheduleUpdate): JsonResponse
    {
        $this->client($request);
        abort_unless(
            $pmcScheduleUpdate->status === 'approved' && PmcProject::forClient($request->user())->whereKey($pmcScheduleUpdate->project_id)->exists(),
            404, 'This report is not available.'
        );
        $pmcScheduleUpdate->loadMissing('project');
        $p = $pmcScheduleUpdate->project;
        $names = $this->names([$pmcScheduleUpdate->submitted_by, $pmcScheduleUpdate->created_by, $pmcScheduleUpdate->approved_by, ...$p->assignedIds()]);
        $row = $pmcScheduleUpdate->toApi($names);
        unset($row['return_reason'], $row['created_by'], $row['submitted_by']);
        $project = array_diff_key($p->toApi($names), array_flip(['client_user_ids', 'client_mobiles', 'site_lat', 'site_lng', 'site_link', 'assigned_ids', 'work_packages']));
        $history = PmcScheduleUpdate::query()->where('project_id', $p->id)->where('status', 'approved')
            ->whereDate('data_date', '<=', $pmcScheduleUpdate->data_date)->orderByDesc('data_date')->limit(300)->get()
            ->map(fn (PmcScheduleUpdate $u) => $u->toApi([], false) + ['log' => PmcScheduleController::log($u)])->values();

        return response()->json(['data' => $row + ['project' => $project, 'history' => $history]]);
    }

    /** The client writes under a DPR; the Project Manager and the people assigned get a notice */
    public function comment(Request $request, PmcReport $pmcReport): JsonResponse
    {
        $user = $this->client($request);
        $this->visible($request, $pmcReport);
        $body = trim((string) $request->validate(['body' => ['required', 'string', 'max:2000']])['body']);
        PmcReportComment::create(['report_id' => $pmcReport->id, 'user_id' => $user->id, 'body' => $body, 'created_at' => now()]);
        $project = $pmcReport->project;
        foreach ($project?->assignedIds() ?? [] as $to) {
            Notification::create([
                'user_id' => $to, 'type' => 'pmc_dpr', 'title' => 'Client comment on a DPR',
                'message' => mb_strimwidth("{$pmcReport->report_no} · {$pmcReport->report_date?->format('d/m/Y')} · {$project->short_name} · {$user->name}: {$body}", 0, 400, '…'),
                'data' => ['report_id' => $pmcReport->id, 'project_id' => $pmcReport->project_id], 'created_at' => now(),
            ]);
        }

        return response()->json(['data' => $this->full($pmcReport)]);
    }

    /** A photo of an approved DPR the client sees */
    public function file(Request $request, PmcReport $pmcReport, string $name): StreamedResponse
    {
        $this->client($request);
        $this->visible($request, $pmcReport);
        abort_unless(preg_match('/^[A-Za-z0-9]{24}\.(jpg|jpeg|png|webp)$/', $name) === 1 && in_array($name, $pmcReport->files(), true), 404);
        $disk = Storage::disk('local');
        $path = 'pmc/'.$pmcReport->id.'/'.$name;
        abort_unless($disk->exists($path), 404);

        return $disk->response($path, null, ['Cache-Control' => 'private, max-age=86400']);
    }

    private function full(PmcReport $report): array
    {
        $report->loadMissing('project');
        $p = $report->project;
        $names = $this->names([$report->submitted_by, $report->created_by, $report->approved_by, ...$p->assignedIds()]);
        $row = $report->toApi($names);
        // What the print needs, nothing about the team's own work (who made or returned it)
        unset($row['return_reason'], $row['created_by'], $row['submitted_by']);

        // The sheet's header; not the other clients' logins and mobiles, nor the site's location
        $project = array_diff_key($p->toApi($names), array_flip(['client_user_ids', 'client_mobiles', 'site_lat', 'site_lng', 'site_link', 'assigned_ids', 'work_packages']));

        return $row + [
            'project' => $project,
            'pours' => \App\Models\PmcPourCard::forDay($report->project_id, $report->report_date),
            'comments' => PmcReportComment::query()->with('user')->where('report_id', $report->id)->orderBy('id')->limit(300)->get()
                ->map(fn (PmcReportComment $c) => $c->toApi())->values(),
        ];
    }

    /** Approved, and of a project linked to this client; otherwise as if it were not there */
    private function visible(Request $request, PmcReport $report): void
    {
        abort_unless(
            $report->status === 'approved' && PmcProject::forClient($request->user())->whereKey($report->project_id)->exists(),
            404, 'This report is not available.'
        );
    }

    /** @return array<int, string> */
    private function names(array $ids): array
    {
        $ids = array_values(array_unique(array_filter(array_map('intval', $ids))));

        return $ids ? User::query()->whereIn('id', $ids)->get()->mapWithKeys(fn (User $u) => [$u->id => $u->name])->all() : [];
    }

    private function client(Request $request): User
    {
        $user = $request->user();
        abort_unless($user instanceof User && $user->isClient(), 403, 'The client portal is for client logins.');

        return $user;
    }
}
