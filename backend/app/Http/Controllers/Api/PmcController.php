<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Attendance;
use App\Models\Notification;
use App\Models\PmcProject;
use App\Models\PmcReport;
use App\Models\PmcReportComment;
use App\Models\User;
use App\Services\WorkCalendar;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Carbon;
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

    private const MAX_PACKAGES = 200;

    /** Boxes taken off the sheet on 10 Dec 2026: not shown any more, but kept in DPRs that have them */
    private const OLD_BOXES = ['stopped', 'stopped_hours', 'quality', 'quality_remarks', 'safety', 'safety_remarks', 'issues', 'plan'];

    /** Page load: the projects, the staff to pick a team from, and what this user may do (one request) */
    public function index(Request $request): JsonResponse
    {
        $user = $this->allowed($request);
        $projects = PmcProject::query()->with('clients:id')->orderByDesc('is_active')->orderBy('short_name')->get();
        $staff = User::query()->staff()->where(fn ($q) => $q->whereNull('is_active')->orWhere('is_active', true))
            ->orderBy('firstname')->orderBy('lastname')->get()
            ->reject(fn (User $u): bool => $u->isAttendanceStaff())
            ->map(fn (User $u): array => ['id' => $u->id, 'name' => $u->name, 'pmc' => $u->isPmc(), 'access' => $u->canOpen('pmc')])->values();
        $names = $staff->pluck('name', 'id')->all();

        return response()->json(['data' => [
            'projects' => $projects->map(fn (PmcProject $p) => $p->toApi($names))->values(),
            'staff' => $staff,
            // Client portal: the logins with job role Client, to tick on a project
            'clients' => User::query()->where('tracker_role', User::CLIENT_ROLE)->where(fn ($q) => $q->whereNull('is_active')->orWhere('is_active', true))
                ->orderBy('firstname')->orderBy('lastname')->get()->filter(fn (User $u) => $u->isClient())
                ->map(fn (User $u): array => ['id' => $u->id, 'name' => $u->name, 'phone' => $u->phone ?? ''])->values(),
            'me' => ['id' => $user->id, 'is_admin' => $user->isFullAdmin()],
        ]]);
    }

    /**
     * The dashboard of job role PMC: today's DPR of each active project the user is on the team of, the DPRs sent
     * back to them, and (Project Manager) the DPRs waiting for their approval
     */
    public function home(Request $request): JsonResponse
    {
        $user = $this->allowed($request);
        $projects = PmcProject::query()->where('is_active', true)
            ->where(fn ($q) => $q->where('project_manager_id', $user->id)->orWhereJsonContains('checker_ids', $user->id)->orWhereJsonContains('site_engineer_ids', $user->id))
            ->orderBy('short_name')->get()->keyBy('id');
        $today = WorkCalendar::today();
        $columns = ['id', 'project_id', 'report_no', 'report_date', 'status', 'return_reason', 'submitted_by', 'created_by'];
        $reports = PmcReport::query()->whereIn('project_id', $projects->keys())->whereDate('report_date', $today)->get($columns)->keyBy('project_id');
        $waiting = PmcReport::query()->with('project:id,short_name')
            ->where(fn ($q) => $q
                // Sent back: to whoever sent it, or made it
                ->where(fn ($q) => $q->where('status', 'returned')->where(fn ($q) => $q->where('submitted_by', $user->id)
                    ->orWhere(fn ($q) => $q->whereNull('submitted_by')->where('created_by', $user->id))))
                ->orWhere(fn ($q) => $q->where('status', 'submitted')->whereIn('project_id', PmcProject::query()->where(fn ($q) => $q->where('project_manager_id', $user->id)->orWhereJsonContains('checker_ids', $user->id))->select('id'))))
            ->orderByDesc('report_date')->limit(50)->get($columns);
        $names = $this->names($waiting->pluck('submitted_by')->all());

        return response()->json(['data' => [
            'date' => $today,
            'projects' => $projects->values()->map(fn (PmcProject $p): array => [
                'id' => $p->id,
                'short_name' => $p->short_name ?? '',
                'role' => in_array($user->id, $p->checkerIds(), true) ? 'Checks the DPRs' : 'Assigned',
                'report' => ($r = $reports->get($p->id)) ? ['id' => $r->id, 'report_no' => $r->report_no ?? '', 'status' => $r->status] : null,
            ]),
            'waiting' => $waiting->map(fn (PmcReport $r): array => [
                'id' => $r->id, 'report_no' => $r->report_no ?? '', 'report_date' => $r->report_date?->format('Y-m-d') ?? '', 'status' => $r->status,
                'project' => $r->project?->short_name ?? '', 'return_reason' => $r->return_reason ?? '', 'submitted_by_name' => $names[$r->submitted_by] ?? '',
            ])->values(),
        ]]);
    }

    public function saveProject(Request $request, ?PmcProject $pmcProject = null): JsonResponse
    {
        $user = $this->allowed($request);
        // A person removed from the users since the project was saved is left out (the form no longer shows them,
        // so they could not be unticked and every save would fail)
        foreach (['checker_ids', 'assigned_ids', 'client_user_ids'] as $list) {
            $ids = $request->input($list);
            if (is_array($ids) && $ids) {
                $known = User::query()->whereIn('id', array_filter($ids, 'is_numeric'))->pluck('id')->map(fn ($id) => (int) $id)->all();
                $request->merge([$list => array_values(array_filter($ids, fn ($id) => is_numeric($id) && in_array((int) $id, $known, true)))]);
            }
        }
        foreach (['project_manager_id', 'senior_se_id'] as $one) {
            $id = $request->input($one);
            if (is_numeric($id) && ! User::query()->whereKey((int) $id)->exists()) {
                $request->merge([$one => null]);
            }
        }
        $values = $request->validate([
            'short_name' => ['required', 'string', 'max:200'],
            'code' => ['required', 'string', 'regex:/^[A-Za-z0-9]{2,8}$/', \Illuminate\Validation\Rule::unique('pmc_projects', 'code')->ignore($pmcProject?->id)],
            'project' => ['required', 'string', 'max:2000'],
            'client_name' => ['nullable', 'string', 'max:300'],
            'contractor_name' => ['nullable', 'string', 'max:300'],
            'pmc_name' => ['nullable', 'string', 'max:300'],
            'start_date' => ['nullable', 'date'],
            'site_hours' => ['nullable', 'string', 'max:200'],
            'agreement_ref' => ['nullable', 'string', 'max:200'],
            'project_manager_id' => ['nullable', 'integer', 'exists:users,id'],
            'checker_ids' => ['nullable', 'array', 'max:20'],
            'checker_ids.*' => ['integer', 'distinct', 'exists:users,id'],
            'assigned_ids' => ['nullable', 'array', 'max:50'],
            'assigned_ids.*' => ['integer', 'distinct', 'exists:users,id'],
            'senior_se_id' => ['nullable', 'integer', 'exists:users,id'],
            'site_lat' => ['nullable', 'numeric', 'between:-90,90', 'required_with:site_lng'],
            'site_lng' => ['nullable', 'numeric', 'between:-180,180', 'required_with:site_lat'],
            'site_radius' => ['nullable', 'integer', 'between:20,10000'],
            'site_link' => ['nullable', 'string', 'max:500'],
            'man_columns' => ['nullable', 'array', 'max:6'],
            'man_columns.*' => ['nullable', 'string', 'max:40'],
            'client_rep' => ['nullable', 'string', 'max:200'],
            'work_packages' => ['nullable', 'array', 'max:'.self::MAX_PACKAGES],
            'work_packages.*' => ['nullable', 'string', 'max:300'],
            'is_active' => ['nullable', 'boolean'],
            'client_user_ids' => ['nullable', 'array', 'max:50'],
            'client_user_ids.*' => ['integer', 'distinct', 'exists:users,id'],
            'client_mobiles' => ['nullable', 'string', 'max:500'],
            'pmc_months' => ['nullable', 'integer', 'between:1,60'],
            'pmc_optional_months' => ['nullable', 'integer', 'between:0,60'],
        ]);
        $clients = array_key_exists('client_user_ids', $values) ? array_map('intval', $values['client_user_ids'] ?? []) : null;
        unset($values['client_user_ids']);
        if ($clients) {
            $notClient = User::query()->whereIn('id', $clients)->get()->reject(fn (User $u) => $u->isClient());
            abort_if($notClient->isNotEmpty(), 422, 'Only users with job role Client can be given client access: '.$notClient->pluck('name')->implode(', ').'.');
        }
        if (array_key_exists('client_mobiles', $values)) {
            $values['client_mobiles'] = implode(',', PmcProject::mobiles((string) ($values['client_mobiles'] ?? ''))) ?: null;
        }
        $values['work_packages'] = array_values(array_filter(array_map(fn ($x) => trim((string) $x), $values['work_packages'] ?? []), fn ($x) => $x !== ''));
        $values['is_active'] = $values['is_active'] ?? true;
        $values['code'] = strtoupper($values['code']);
        $codeChanged = $pmcProject?->code !== $values['code'];
        // Anyone can be assigned (any job role); those who check the DPRs (one or more) are among them, the first is
        // the Project Manager. An older screen sends only project_manager_id.
        $assigned = array_map('intval', array_values($values['assigned_ids'] ?? []));
        unset($values['assigned_ids']);
        $checkers = array_key_exists('checker_ids', $values)
            ? array_values(array_unique(array_map('intval', $values['checker_ids'] ?? [])))
            : array_filter([(int) ($values['project_manager_id'] ?? 0)]);
        $values['checker_ids'] = $checkers ?: null;
        $values['project_manager_id'] = $checkers[0] ?? null;
        $values['site_engineer_ids'] = array_values(array_unique([...$checkers, ...$assigned]));
        $values['senior_pm_id'] = null;
        // The Senior Site Engineer is one of the people assigned (an older screen does not send it: kept)
        if (array_key_exists('senior_se_id', $values)) {
            $values['senior_se_id'] = in_array((int) $values['senior_se_id'], $values['site_engineer_ids'], true) ? (int) $values['senior_se_id'] : null;
        } elseif ($pmcProject?->senior_se_id && ! in_array((int) $pmcProject->senior_se_id, $values['site_engineer_ids'], true)) {
            $values['senior_se_id'] = null;
        }
        // Columns are changed in the DPR (+ / −); a project saved without them keeps its own
        if (array_key_exists('man_columns', $values)) {
            $values['man_columns'] = self::columns($values['man_columns'] ?? []) ?: ($pmcProject?->man_columns ?: PmcProject::MAN_COLUMNS);
        }
        foreach (['pmc_months', 'pmc_optional_months'] as $key) {
            if (array_key_exists($key, $values)) {
                $values[$key] = (int) ($values[$key] ?? 0) ?: null;
            }
        }
        $values['site_radius'] = (int) ($values['site_radius'] ?? 200);
        foreach (['site_lat', 'site_lng'] as $key) {
            $values[$key] = isset($values[$key]) ? round((float) $values[$key], 7) : null;
        }
        foreach (['client_name', 'contractor_name', 'pmc_name', 'site_hours', 'agreement_ref', 'client_rep', 'site_link'] as $key) {
            $values[$key] = trim((string) ($values[$key] ?? '')) ?: null;
        }
        if ($pmcProject?->exists) {
            // Changing a project's team or header is for its Project Manager or a full admin
            abort_unless($this->canCheck($user, $pmcProject), 403, 'Only the Project Manager or an admin can change this project.');
            $pmcProject->update($values);
        } else {
            $pmcProject = PmcProject::create($values + ['created_by' => $user->id]);
        }
        if ($clients !== null) {
            $pmcProject->clients()->sync($clients);
        }
        if ($codeChanged) {
            $pmcProject->renumber();
        }
        $pmcProject->load('clients:id');

        return response()->json(['data' => $pmcProject->toApi($this->names($pmcProject->assignedIds()))]);
    }

    /**
     * The site's location from a Google Maps link. A long link is read as it is; a short share link
     * (maps.app.goo.gl) is followed (Google hosts only, 4 steps at most, 8 seconds each) until the place's
     * coordinates show in the address.
     */
    public function geoLink(Request $request): JsonResponse
    {
        $this->allowed($request);
        $url = trim((string) $request->validate(['url' => ['required', 'string', 'max:1000']])['url']);
        $found = self::coordsIn($url);
        $notFound = 'No location found in this link. In Google Maps open the place (or drop a pin), tap Share, and paste that link; or use "Use my current location" at the site.';
        if (! $found) {
            DB::disconnect();
        }
        for ($i = 0; ! $found && $i < 4; $i++) {
            $parts = parse_url($url);
            $host = strtolower((string) ($parts['host'] ?? ''));
            abort_unless(($parts['scheme'] ?? '') === 'https' && preg_match('/(^|\.)(goo\.gl|google\.(com|co\.in))$/', $host) === 1, 422, $notFound);
            try {
                $res = Http::timeout(8)->connectTimeout(5)->withoutRedirecting()->withHeaders(['User-Agent' => 'Mozilla/5.0'])->get($url);
            } catch (\Throwable) {
                abort(422, 'Google Maps could not be reached. Try again, or type the latitude and longitude.');
            }
            $next = (string) $res->header('Location');
            if ($next === '') {
                break;
            }
            $url = str_starts_with($next, '/') ? 'https://'.$host.$next : $next;
            $found = self::coordsIn($url);
        }
        abort_unless($found, 422, $notFound);

        return response()->json(['data' => ['lat' => $found[0], 'lng' => $found[1]]]);
    }

    /** Coordinates in a Google Maps address (the place's own first, then the map's centre), or "lat, lng" typed */
    private static function coordsIn(string $text): ?array
    {
        $text = urldecode($text);
        $num = '(-?\d{1,3}\.\d+)';
        foreach (["/!3d{$num}!4d{$num}/", "/[?&](?:q|query|ll|center|destination|daddr)=(?:loc:)?\s*{$num}\s*,\s*\+?{$num}/", "/@{$num},{$num}/", "/\/(?:search|place|dir)\/{$num},\s*\+?{$num}/", "/^\s*{$num}\s*,\s*{$num}\s*$/"] as $pattern) {
            if (preg_match($pattern, $text, $m) === 1 && abs((float) $m[1]) <= 90 && abs((float) $m[2]) <= 180) {
                return [round((float) $m[1], 7), round((float) $m[2], 7)];
            }
        }

        return null;
    }

    public function destroyProject(Request $request, PmcProject $pmcProject): JsonResponse
    {
        $user = $this->allowed($request);
        abort_unless($user->isFullAdmin(), 403, 'Only an admin can delete a project.');
        abort_if(PmcReport::query()->where('project_id', $pmcProject->id)->exists() || \App\Models\PmcVisitReport::query()->where('project_id', $pmcProject->id)->exists(), 422, 'This project has reports. Mark it as closed instead, or delete its reports first.');
        $pmcProject->delete();

        return response()->json(['message' => 'Project deleted']);
    }

    /** A project's DPRs, newest first (without the sheets) */
    public function reports(Request $request, PmcProject $pmcProject): JsonResponse
    {
        $this->allowed($request);
        $list = PmcReport::query()->with('project')->where('project_id', $pmcProject->id)->orderByDesc('report_date')->limit(400)->get();
        $names = $this->names($list->flatMap(fn (PmcReport $r) => [$r->submitted_by, $r->approved_by, $r->created_by])->all());
        $comments = PmcReportComment::query()->whereIn('report_id', $list->pluck('id'))->groupBy('report_id')
            ->selectRaw('report_id, count(*) as n')->pluck('n', 'report_id');

        return response()->json(['data' => $list->map(fn (PmcReport $r) => $r->toApi($names, false) + ['comments_count' => (int) ($comments[$r->id] ?? 0)])->values()]);
    }

    /**
     * Who checked in on a day (a new DPR starts with these engineers, with their first check in as "In"). Only the
     * project's people; a check in turned down by the approver does not count. One small query.
     */
    public function present(Request $request, PmcProject $pmcProject): JsonResponse
    {
        $this->allowed($request);
        $date = $request->validate(['date' => ['required', 'date_format:Y-m-d']])['date'];
        $ids = array_values(array_unique(array_map('intval', [
            ...(array) ($pmcProject->site_engineer_ids ?? []), ...(array) ($pmcProject->checker_ids ?? []), (int) $pmcProject->senior_se_id,
        ])));
        $rows = Attendance::query()->where('date', $date)->whereIn('user_id', $ids)
            ->where(fn ($q) => $q->whereNull('approval')->orWhere('approval', '!=', 'rejected'))
            ->orderBy('check_in_at')->get(['user_id', 'check_in_at']);

        return response()->json(['data' => $rows->unique('user_id')->map(fn (Attendance $a): array => [
            'user_id' => (int) $a->user_id, 'in' => $a->check_in_at?->setTimezone(WorkCalendar::ZONE)->format('H:i') ?? '',
        ])->values()]);
    }

    /**
     * Materials received and work done (the usage), day by day, from the project's approved DPRs between two dates
     * (a year at most). Filters (material, supplied by, condition) are applied in the browser.
     */
    public function materials(Request $request, PmcProject $pmcProject): JsonResponse
    {
        $this->allowed($request);
        $values = $request->validate(['from' => ['required', 'date'], 'to' => ['required', 'date', 'after_or_equal:from']]);
        abort_if(Carbon::parse($values['from'])->diffInDays(Carbon::parse($values['to'])) > 366, 422, 'Choose at most one year.');
        $days = PmcReport::query()->where('project_id', $pmcProject->id)->where('status', 'approved')
            ->whereDate('report_date', '>=', $values['from'])->whereDate('report_date', '<=', $values['to'])
            ->orderBy('report_date')->limit(400)->get(['id', 'report_no', 'report_date', 'data'])
            ->map(fn (PmcReport $r): array => [
                'report_no' => $r->report_no ?? '',
                'report_date' => $r->report_date?->format('Y-m-d') ?? '',
                'materials' => collect((array) ($r->data['materials'] ?? []))->filter(fn ($m) => is_array($m) && trim((string) ($m['material'] ?? '')) !== '')
                    ->map(fn (array $m): array => [
                        'material' => trim((string) ($m['material'] ?? '')), 'challan' => (string) ($m['challan'] ?? ''), 'qty' => (string) ($m['qty'] ?? ''),
                        'unit' => (string) ($m['unit'] ?? ''), 'spec' => (string) ($m['spec'] ?? ''), 'by' => (string) ($m['by'] ?? ''), 'cond' => (string) ($m['cond'] ?? ''),
                        'remarks' => (string) ($m['remarks'] ?? ''),
                    ])->values(),
                // Work done today: its quantities are the usage
                'work' => collect((array) ($r->data['work'] ?? []))
                    ->filter(fn ($w) => is_array($w) && collect(['package', 'activity', 'location', 'qty'])->contains(fn ($k) => trim((string) ($w[$k] ?? '')) !== ''))
                    ->map(fn (array $w): array => [
                        'package' => trim((string) ($w['package'] ?? '')), 'activity' => trim((string) ($w['activity'] ?? '')), 'location' => (string) ($w['location'] ?? ''),
                        'qty' => (string) ($w['qty'] ?? ''), 'unit' => (string) ($w['unit'] ?? ''), 'spec' => (string) ($w['spec'] ?? ''), 'status' => (string) ($w['status'] ?? ''),
                    ])->values(),
            ])->filter(fn (array $d) => $d['materials']->isNotEmpty() || $d['work']->isNotEmpty())->values();

        return response()->json(['data' => $days]);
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
        $this->keepPackages($report, []);
        $this->keepColumns($report);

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
        $old = (array) $pmcReport->data;
        $values['data'] += array_intersect_key($old, array_flip(self::OLD_BOXES));
        $pmcReport->update($values + ['updated_by' => $user->id]);
        $this->claimFiles($pmcReport);
        $this->keepPackages($pmcReport, $old);
        $this->keepColumns($pmcReport);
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
        // Prepared by stays the site engineer: an admin or checker who changes it and sends it again is not put in their place
        $preparer = $user->id;
        if ($this->canCheck($user, $pmcReport->project)) {
            $preparer = $pmcReport->submitted_by ?: $pmcReport->created_by ?: $user->id;
        }
        $pmcReport->update([
            'status' => 'submitted', 'return_reason' => null, 'submitted_by' => $preparer,
            'submitted_at' => $preparer === $user->id || ! $pmcReport->submitted_at ? now() : $pmcReport->submitted_at, 'updated_by' => $user->id,
        ]);
        foreach ($pmcReport->project?->checkerIds() ?? [] as $to) {
            if ($to !== $user->id) {
                $this->notify($to, $pmcReport, 'DPR to check', "{$user->name} sent it for checking.");
            }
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
        // Client portal: the project's client logins see it from now on
        foreach ($pmcReport->project?->clientUserIds() ?? [] as $client) {
            $this->notify($client, $pmcReport, 'New daily progress report', 'Approved and ready to view.', 'client_dpr');
        }
        // The week's report: made when this is the week's last day, filled again while it is a Draft / Sent back
        app(\App\Services\PmcWeeklyFill::class)->afterDprApproved($pmcReport);

        return response()->json(['data' => $this->full($pmcReport)]);
    }

    /**
     * Approved → To check again (checkers / admins), with a reason. The client portal and the QR link stop showing it
     * until it is approved again (only approved DPRs are shown there); the client's comments stay. The Site Engineer who
     * prepared it is told; the week's report is filled again while it is a Draft.
     */
    public function unapprove(Request $request, PmcReport $pmcReport): JsonResponse
    {
        $user = $this->allowed($request);
        abort_unless($this->canCheck($user, $pmcReport->project), 403, 'Only those who check this project\'s DPRs can unapprove it.');
        abort_unless($pmcReport->status === 'approved', 422, 'Only an approved DPR can be unapproved.');
        $reason = trim((string) $request->validate(['reason' => ['required', 'string', 'max:1000']])['reason']);
        $pmcReport->update(['status' => 'submitted', 'approved_by' => null, 'approved_at' => null, 'return_reason' => "Unapproved by {$user->name}: {$reason}", 'updated_by' => $user->id]);
        $to = (int) ($pmcReport->submitted_by ?: $pmcReport->created_by);
        if ($to && $to !== $user->id) {
            $this->notify($to, $pmcReport, 'DPR unapproved', "{$user->name}: {$reason}");
        }
        app(\App\Services\PmcWeeklyFill::class)->afterDprApproved($pmcReport, false);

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

    /** The team answers the client under an approved DPR; the project's client logins get a notice */
    public function comment(Request $request, PmcReport $pmcReport): JsonResponse
    {
        $user = $this->allowed($request);
        abort_unless($pmcReport->status === 'approved', 422, 'Comments are for approved reports (the ones the client sees).');
        $body = trim((string) $request->validate(['body' => ['required', 'string', 'max:2000']])['body']);
        PmcReportComment::create(['report_id' => $pmcReport->id, 'user_id' => $user->id, 'body' => $body, 'created_at' => now()]);
        foreach ($pmcReport->project?->clientUserIds() ?? [] as $client) {
            $this->notify($client, $pmcReport, 'Reply on a DPR', "{$user->name}: {$body}", 'client_dpr');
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

        return $report->toApi($this->names([$report->submitted_by, $report->approved_by, $report->created_by])) + [
            // The signed pour cards of its date (shown in the DPR and on its print)
            'pours' => \App\Models\PmcPourCard::forDay($report->project_id, $report->report_date),
            'comments' => PmcReportComment::query()->with('user')->where('report_id', $report->id)->orderBy('id')->limit(300)->get()
                ->map(fn (PmcReportComment $c) => $c->toApi())->values(),
        ];
    }

    /** DPR/001, DPR/002 … numbered within the project */
    private function nextNo(int $projectId): string
    {
        return PmcProject::nextReportNo($projectId, 'DPR');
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

    /**
     * A work package typed in the DPR joins the project's list, to pick next time. One the DPR had already is left
     * alone, so a package taken off the project's list does not come back.
     */
    private function keepPackages(PmcReport $report, array $old): void
    {
        $names = fn (array $data) => collect((array) ($data['work'] ?? []))->map(fn ($w) => trim((string) (is_array($w) ? $w['package'] ?? '' : '')))
            ->filter(fn (string $p) => $p !== '' && mb_strlen($p) <= 300)->unique(fn (string $p) => mb_strtolower($p));
        $had = $names($old)->map(fn (string $p) => mb_strtolower($p));
        $typed = $names((array) $report->data)->reject(fn (string $p) => $had->contains(mb_strtolower($p)));
        if ($typed->isEmpty()) {
            return;
        }
        DB::transaction(function () use ($report, $typed): void {
            $project = PmcProject::query()->lockForUpdate()->find($report->project_id);
            $list = collect($project?->work_packages ?? []);
            $known = $list->map(fn ($p) => mb_strtolower(trim((string) $p)));
            $new = $typed->reject(fn (string $p) => $known->contains(mb_strtolower($p)));
            if ($project && $new->isNotEmpty() && $list->count() < self::MAX_PACKAGES) {
                $project->update(['work_packages' => $list->concat($new)->take(self::MAX_PACKAGES)->values()->all()]);
            }
        });
    }

    /** Manpower column names: trimmed, no blanks or repeats (case ignored), 6 at most */
    private static function columns(array $list): array
    {
        $out = [];
        foreach ($list as $c) {
            $c = mb_substr(trim((string) $c), 0, 40);
            if ($c !== '' && ! in_array(mb_strtolower($c), array_map('mb_strtolower', $out), true)) {
                $out[] = $c;
            }
        }

        return array_slice($out, 0, 6);
    }

    /** Columns added or removed in the newest DPR (+ / −) become the project's: its next DPRs start with them */
    private function keepColumns(PmcReport $report): void
    {
        // "Civil & Road" of a DPR made before they were separate: the project's next DPRs have Civil and Road
        $cols = self::columns(collect((array) ($report->data['man_cols'] ?? []))
            ->flatMap(fn ($c) => mb_strtolower(trim((string) $c)) === 'civil & road' ? ['Civil', 'Road'] : [$c])->all());
        $project = PmcProject::query()->find($report->project_id);
        // Only the newest DPR: an older one changed later does not bring back the columns it had
        $newer = PmcReport::query()->where('project_id', $report->project_id)->whereKeyNot($report->id)->whereDate('report_date', '>', $report->report_date)->exists();
        if ($cols && $project && ! $newer && $cols !== ($project->man_columns ?: PmcProject::MAN_COLUMNS)) {
            $project->update(['man_columns' => $cols]);
        }
    }

    private function notify(int $userId, PmcReport $report, string $title, string $message, string $type = 'pmc_dpr'): void
    {
        $report->loadMissing('project');
        Notification::create([
            'user_id' => $userId, 'type' => $type, 'title' => $title,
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

    /** One of those who check the project's DPRs, or a full admin (also when the project has none) */
    private function canCheck(User $user, ?PmcProject $project): bool
    {
        return $user->isFullAdmin() || ($project && in_array($user->id, $project->checkerIds(), true));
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
