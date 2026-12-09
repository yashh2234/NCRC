<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Notification;
use App\Models\PmcProject;
use App\Models\PmcReport;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * PMC (page key pmc, below Tenders): PMC projects and their Daily Progress Reports (format NCS/PMC/F-01).
 * The Site Engineer fills the DPR (computer or phone) and sends it for checking; the project's Project Manager
 * (or a full admin) approves it or sends it back with a reason. Both get a bell notice.
 * Photos are private files (storage/app/pmc/{report id}); the page loads them with the login token.
 */
class PmcController extends Controller
{
    private const DISK = 'local';

    /** Page load: the projects, the staff to pick a team from, and what this user may do (one request) */
    public function index(Request $request): JsonResponse
    {
        $user = $this->allowed($request);
        $projects = PmcProject::query()->orderByDesc('is_active')->orderBy('short_name')->get();
        $staff = User::query()->where(fn ($q) => $q->whereNull('is_active')->orWhere('is_active', true))
            ->orderBy('firstname')->orderBy('lastname')->get()
            ->reject(fn (User $u): bool => $u->isAttendanceStaff())
            ->map(fn (User $u): array => ['id' => $u->id, 'name' => $u->name])->values();
        $names = $staff->pluck('name', 'id')->all();

        return response()->json(['data' => [
            'projects' => $projects->map(fn (PmcProject $p) => $p->toApi($names))->values(),
            'staff' => $staff,
            'me' => ['id' => $user->id, 'is_admin' => $user->isFullAdmin()],
        ]]);
    }

    public function saveProject(Request $request, ?PmcProject $pmcProject = null): JsonResponse
    {
        $user = $this->allowed($request);
        $values = $request->validate([
            'short_name' => ['required', 'string', 'max:200'],
            'project' => ['required', 'string', 'max:2000'],
            'client_name' => ['nullable', 'string', 'max:300'],
            'pmc_name' => ['nullable', 'string', 'max:300'],
            'start_date' => ['nullable', 'date'],
            'site_hours' => ['nullable', 'string', 'max:200'],
            'agreement_ref' => ['nullable', 'string', 'max:200'],
            'project_manager_id' => ['nullable', 'integer', 'exists:users,id'],
            'site_engineer_id' => ['nullable', 'integer', 'exists:users,id'],
            'senior_pm_id' => ['nullable', 'integer', 'exists:users,id'],
            'client_rep' => ['nullable', 'string', 'max:200'],
            'work_packages' => ['nullable', 'array', 'max:40'],
            'work_packages.*' => ['nullable', 'string', 'max:300'],
            'is_active' => ['nullable', 'boolean'],
        ]);
        $values['work_packages'] = array_values(array_filter(array_map(fn ($x) => trim((string) $x), $values['work_packages'] ?? []), fn ($x) => $x !== ''));
        $values['is_active'] = $values['is_active'] ?? true;
        foreach (['client_name', 'pmc_name', 'site_hours', 'agreement_ref', 'client_rep'] as $key) {
            $values[$key] = trim((string) ($values[$key] ?? '')) ?: null;
        }
        if ($pmcProject?->exists) {
            // Changing a project's team or header is for its Project Manager or a full admin
            abort_unless($this->canCheck($user, $pmcProject), 403, 'Only the Project Manager or an admin can change this project.');
            $pmcProject->update($values);
        } else {
            $pmcProject = PmcProject::create($values + ['created_by' => $user->id]);
        }

        return response()->json(['data' => $pmcProject->toApi($this->names([$pmcProject->project_manager_id, $pmcProject->site_engineer_id, $pmcProject->senior_pm_id]))]);
    }

    public function destroyProject(Request $request, PmcProject $pmcProject): JsonResponse
    {
        $user = $this->allowed($request);
        abort_unless($user->isFullAdmin(), 403, 'Only an admin can delete a project.');
        abort_if(PmcReport::query()->where('project_id', $pmcProject->id)->exists(), 422, 'This project has reports. Mark it as closed instead, or delete its reports first.');
        $pmcProject->delete();

        return response()->json(['message' => 'Project deleted']);
    }

    /** A project's DPRs, newest first (without the sheets) */
    public function reports(Request $request, PmcProject $pmcProject): JsonResponse
    {
        $this->allowed($request);
        $list = PmcReport::query()->with('project')->where('project_id', $pmcProject->id)->orderByDesc('report_date')->limit(400)->get();
        $names = $this->names($list->flatMap(fn (PmcReport $r) => [$r->submitted_by, $r->approved_by, $r->created_by])->all());

        return response()->json(['data' => $list->map(fn (PmcReport $r) => $r->toApi($names, false))->values()]);
    }

    public function show(Request $request, PmcReport $pmcReport): JsonResponse
    {
        $this->allowed($request);

        return response()->json(['data' => $this->full($pmcReport)]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $this->allowed($request);
        $values = $this->validated($request, null);
        $project = PmcProject::query()->findOrFail($values['project_id']);
        $report = PmcReport::create($values + [
            'report_no' => $this->nextNo($project->id), 'status' => 'draft', 'created_by' => $user->id, 'updated_by' => $user->id,
        ]);
        $this->claimFiles($report);

        return response()->json(['data' => $this->full($report)], 201);
    }

    public function update(Request $request, PmcReport $pmcReport): JsonResponse
    {
        $user = $this->allowed($request);
        $values = $this->validated($request, $pmcReport);
        unset($values['project_id']);
        if ($pmcReport->status === 'approved') {
            // A checked report that is changed needs checking again
            abort_unless($this->canCheck($user, $pmcReport->project), 403, 'This report is approved. Only the Project Manager can change it.');
            $values += ['status' => 'draft', 'approved_by' => null, 'approved_at' => null];
        }
        $before = $pmcReport->files();
        $pmcReport->update($values + ['updated_by' => $user->id]);
        $this->claimFiles($pmcReport);
        foreach (array_diff($before, $pmcReport->files()) as $gone) {
            Storage::disk(self::DISK)->delete($this->dir($pmcReport->id).'/'.$gone);
        }

        return response()->json(['data' => $this->full($pmcReport)]);
    }

    public function destroy(Request $request, PmcReport $pmcReport): JsonResponse
    {
        $user = $this->allowed($request);
        abort_unless(
            $user->isFullAdmin() || ($pmcReport->status !== 'approved' && ($pmcReport->created_by === $user->id || $this->canCheck($user, $pmcReport->project))),
            403, 'You cannot delete this report.'
        );
        Storage::disk(self::DISK)->deleteDirectory($this->dir($pmcReport->id));
        $pmcReport->delete();

        return response()->json(['message' => 'Report deleted']);
    }

    /** Site Engineer → Project Manager */
    public function submit(Request $request, PmcReport $pmcReport): JsonResponse
    {
        $user = $this->allowed($request);
        abort_if($pmcReport->status === 'approved', 422, 'This report is already approved.');
        $pmcReport->update(['status' => 'submitted', 'return_reason' => null, 'submitted_by' => $user->id, 'submitted_at' => now(), 'updated_by' => $user->id]);
        $pm = (int) $pmcReport->project?->project_manager_id;
        if ($pm && $pm !== $user->id) {
            $this->notify($pm, $pmcReport, 'DPR to check', "{$user->name} sent it for checking.");
        }

        return response()->json(['data' => $this->full($pmcReport)]);
    }

    public function approve(Request $request, PmcReport $pmcReport): JsonResponse
    {
        $user = $this->allowed($request);
        abort_unless($this->canCheck($user, $pmcReport->project), 403, 'Only the Project Manager of this project can approve it.');
        abort_unless($pmcReport->status === 'submitted', 422, 'Only a report sent for checking can be approved.');
        $pmcReport->update(['status' => 'approved', 'approved_by' => $user->id, 'approved_at' => now(), 'return_reason' => null]);
        $to = (int) ($pmcReport->submitted_by ?: $pmcReport->created_by);
        if ($to && $to !== $user->id) {
            $this->notify($to, $pmcReport, 'DPR approved', "Checked by {$user->name}.");
        }

        return response()->json(['data' => $this->full($pmcReport)]);
    }

    public function sendBack(Request $request, PmcReport $pmcReport): JsonResponse
    {
        $user = $this->allowed($request);
        abort_unless($this->canCheck($user, $pmcReport->project), 403, 'Only the Project Manager of this project can send it back.');
        abort_unless($pmcReport->status === 'submitted', 422, 'Only a report sent for checking can be sent back.');
        $reason = trim((string) $request->validate(['reason' => ['required', 'string', 'max:1000']])['reason']);
        $pmcReport->update(['status' => 'returned', 'return_reason' => $reason]);
        $to = (int) ($pmcReport->submitted_by ?: $pmcReport->created_by);
        if ($to && $to !== $user->id) {
            $this->notify($to, $pmcReport, 'DPR sent back', "{$user->name}: {$reason}");
        }

        return response()->json(['data' => $this->full($pmcReport)]);
    }

    /** A photo (already made smaller in the browser). A report not saved yet keeps it under "new" until saved. */
    public function upload(Request $request): JsonResponse
    {
        $this->allowed($request);
        $request->validate([
            'file' => ['required', 'file', 'mimes:jpg,jpeg,png,webp', 'max:8192'],
            'report_id' => ['nullable', 'integer'],
        ]);
        $reportId = (int) $request->input('report_id');
        $folder = $reportId && PmcReport::query()->whereKey($reportId)->exists() ? $this->dir($reportId) : 'pmc/new';
        $ext = strtolower($request->file('file')->getClientOriginalExtension() ?: 'jpg');
        $name = Str::random(24).'.'.(in_array($ext, ['jpg', 'jpeg', 'png', 'webp'], true) ? $ext : 'jpg');
        $request->file('file')->storeAs($folder, $name, self::DISK);

        return response()->json(['data' => ['file' => $name]], 201);
    }

    public function file(Request $request, string $name): StreamedResponse
    {
        $this->allowed($request);
        abort_unless(preg_match('/^[A-Za-z0-9]{24}\.(jpg|jpeg|png|webp)$/', $name) === 1, 404);
        $reportId = (int) $request->query('report');
        $disk = Storage::disk(self::DISK);
        $path = $reportId && $disk->exists($this->dir($reportId).'/'.$name) ? $this->dir($reportId).'/'.$name : 'pmc/new/'.$name;
        abort_unless($disk->exists($path), 404);

        return $disk->response($path, null, ['Cache-Control' => 'private, max-age=86400']);
    }

    private function full(PmcReport $report): array
    {
        $report->loadMissing('project');

        return $report->toApi($this->names([$report->submitted_by, $report->approved_by, $report->created_by]));
    }

    /** DPR/001, DPR/002 … numbered within the project */
    private function nextNo(int $projectId): string
    {
        $max = 0;
        PmcReport::query()->where('project_id', $projectId)->pluck('report_no')->each(function ($no) use (&$max): void {
            if (preg_match('/(\d+)\s*$/', (string) $no, $m) && (int) $m[1] > $max) {
                $max = (int) $m[1];
            }
        });

        return 'DPR/'.str_pad((string) ($max + 1), 3, '0', STR_PAD_LEFT);
    }

    private function validated(Request $request, ?PmcReport $report): array
    {
        $values = $request->validate([
            'project_id' => [$report ? 'nullable' : 'required', 'integer', 'exists:pmc_projects,id'],
            'report_date' => ['required', 'date'],
            'data' => ['required', 'array'],
        ]);
        abort_if(strlen((string) json_encode($values['data'])) > 2_000_000, 422, 'The report is too large to save.');
        $projectId = $report?->project_id ?? (int) $values['project_id'];
        $taken = PmcReport::query()->where('project_id', $projectId)->whereDate('report_date', $values['report_date'])
            ->when($report, fn ($q) => $q->whereKeyNot($report->id))->value('report_no');
        abort_if($taken !== null, 422, "There is already a DPR for this date ({$taken}). Open that one instead.");

        return $values;
    }

    /** Photos uploaded before the report was saved move from pmc/new to the report's folder */
    private function claimFiles(PmcReport $report): void
    {
        $disk = Storage::disk(self::DISK);
        foreach ($report->files() as $name) {
            if (! $disk->exists($this->dir($report->id).'/'.$name) && $disk->exists('pmc/new/'.$name)) {
                $disk->move('pmc/new/'.$name, $this->dir($report->id).'/'.$name);
            }
        }
    }

    private function notify(int $userId, PmcReport $report, string $title, string $message): void
    {
        $report->loadMissing('project');
        Notification::create([
            'user_id' => $userId, 'type' => 'pmc_dpr', 'title' => $title,
            'message' => mb_strimwidth("{$report->report_no} · {$report->report_date?->format('d/m/Y')} · {$report->project?->short_name} · {$message}", 0, 400, '…'),
            'data' => ['report_id' => $report->id, 'project_id' => $report->project_id], 'created_at' => now(),
        ]);
    }

    /** @return array<int, string> */
    private function names(array $ids): array
    {
        $ids = array_values(array_unique(array_filter(array_map('intval', $ids))));

        return $ids ? User::query()->whereIn('id', $ids)->get()->mapWithKeys(fn (User $u) => [$u->id => $u->name])->all() : [];
    }

    /** The project's Project Manager, or a full admin (also when the project has no Project Manager) */
    private function canCheck(User $user, ?PmcProject $project): bool
    {
        return $user->isFullAdmin() || ($project && (int) $project->project_manager_id === $user->id);
    }

    private function dir(int $id): string
    {
        return 'pmc/'.$id;
    }

    private function allowed(Request $request): User
    {
        $user = $request->user();
        abort_unless($user instanceof User && $user->canOpen('pmc'), 403, 'You do not have access to PMC.');

        return $user;
    }
}
