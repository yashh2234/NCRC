<?php

namespace App\Services;

use App\Models\Notification;
use App\Models\PmcMonthlyReport;
use App\Models\PmcProject;
use App\Models\PmcReport;
use App\Models\PmcScheduleUpdate;
use App\Models\PmcVisitReport;
use App\Models\PmcWeeklyReport;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * PMC Monthly Progress Report (format Monthly_Progress_Report Rev 1) filled on the server. A PMC month is 4 report weeks
 * (PmcMonthlyReport::periodOf). Comes from:
 * - the project schedule (latest update up to the month's end, approved first): overall planned / actual %, work package
 *   planned / actual % and status, the plan for next month (activities of the next 28 days not finished);
 * - the month's weekly reports: achievements, concerns, decisions, NCRs; all weekly reports to the month's end: billing
 *   claimed / verified to date (each RA bill once, its latest line);
 * - last month's report: the billing rows (contractor, contract value, paid, pending with) and the variations;
 * - the approved DPRs: safety (accidents, near misses, unsafe acts) and PMC services (DPRs, man-days of PM / SE);
 * - the pour cards: concrete poured, cube results.
 * Achievements, concerns, decisions and the plan for next month are filled while nobody has typed over them (`auto_last`,
 * as the weekly report).
 *
 * Made by itself (ensureFor): when the weekly report of the month's last week is approved, or by pmc:weekly-auto 2 days
 * after a month ended. A Draft / Sent back report is filled again when a weekly report of its month is approved later.
 */
class PmcMonthlyFill
{
    private const AUTO_PARTS = ['achieved', 'concerns', 'decisions', 'plan'];

    private const PM = 'Project Manager';

    private const SE = ['Site Engineer', 'Senior Site Engineer'];

    private const ACCIDENTS = ['First Aid Case', 'Medical / Lost Time Injury'];

    // ------------------------------------------------------------------ what a month is filled from

    public function source(PmcProject $project, int $monthNo): array
    {
        [$start, $end] = PmcMonthlyReport::periodOf($project, $monthNo);
        $from = $start->toDateString();
        $to = $end->toDateString();

        $weekly = PmcWeeklyReport::query()->where('project_id', $project->id)->whereDate('week_start', '>=', $from)->whereDate('week_start', '<=', $to)
            ->orderBy('week_start')->get(['id', 'report_no', 'week_start', 'status', 'data']);
        $dprs = PmcReport::query()->where('project_id', $project->id)->where('status', 'approved')
            ->whereDate('report_date', '>=', $from)->whereDate('report_date', '<=', $to)->orderBy('report_date')->get(['id', 'report_no', 'report_date', 'data']);

        // Safety to date: every approved DPR up to the month's end (only the two boxes read)
        $toDate = ['acc' => 0, 'near' => 0, 'unsafe' => 0, 'fixed' => 0];
        PmcReport::query()->where('project_id', $project->id)->where('status', 'approved')->whereDate('report_date', '<=', $to)
            ->select(['id', 'data'])->chunkById(100, function ($chunk) use (&$toDate): void {
                foreach ($chunk as $r) {
                    $this->countSafety($toDate, is_array($r->data) ? $r->data : []);
                }
            });

        // Each RA bill once (its latest line), from every weekly report up to the month's end
        $bills = [];
        PmcWeeklyReport::query()->where('project_id', $project->id)->whereDate('week_start', '<=', $to)->orderBy('week_start')
            ->get(['id', 'week_start', 'data'])->each(function (PmcWeeklyReport $w) use (&$bills, $from): void {
                foreach ((array) ($w->data['bills'] ?? []) as $b) {
                    if (! is_array($b) || trim((string) ($b['contractor'] ?? '')) === '') {
                        continue;
                    }
                    $no = trim((string) ($b['bill_no'] ?? ''));
                    $key = mb_strtolower(trim((string) $b['contractor'])).'|'.($no !== '' ? mb_strtolower($no) : 'w'.$w->id);
                    $bills[$key] = [
                        'contractor' => trim((string) $b['contractor']), 'claimed' => $this->number($b['claimed'] ?? null),
                        'verified' => $this->number($b['verified'] ?? null), 'sent' => ($b['status'] ?? '') === 'sent',
                        'in_month' => $w->week_start?->toDateString() >= $from,
                    ];
                }
            });

        $sched = PmcScheduleUpdate::query()->where('project_id', $project->id)->whereDate('data_date', '<=', $to)
            ->orderByRaw("status = 'approved' desc")->orderByDesc('data_date')->orderByDesc('id')->first(['id', 'report_no', 'data_date', 'data']);
        $prev = $monthNo > 1 ? PmcMonthlyReport::query()->where('project_id', $project->id)->where('month_no', $monthNo - 1)->first(['id', 'data']) : null;

        return [
            'month_no' => $monthNo,
            'period_start' => $from,
            'period_end' => $to,
            'weekly' => $weekly->map(fn (PmcWeeklyReport $w) => [
                'id' => $w->id, 'report_no' => $w->report_no ?? '', 'week_start' => $w->week_start?->toDateString() ?? '', 'status' => $w->status,
                'data' => is_array($w->data) ? $w->data : [],
            ])->values()->all(),
            'dprs' => $dprs->map(fn (PmcReport $r) => ['id' => $r->id, 'report_no' => $r->report_no ?? '', 'report_date' => $r->report_date?->toDateString() ?? '', 'data' => is_array($r->data) ? $r->data : []])->values()->all(),
            'safety_to_date' => $toDate,
            'bills' => array_values($bills),
            'visits' => PmcVisitReport::query()->where('project_id', $project->id)->whereDate('visit_date', '>=', $from)->whereDate('visit_date', '<=', $to)->count(),
            'schedule' => $sched ? ['report_no' => $sched->report_no ?? '', 'data_date' => $sched->data_date?->toDateString() ?? '', 'activities' => array_values(array_filter((array) ($sched->data['activities'] ?? []), 'is_array'))] : null,
            'previous' => $prev && is_array($prev->data) ? $prev->data : null,
            'pours' => PmcWeeklyFill::pourCounts($project->id, $from, $to),
        ];
    }

    /** What the page shows about the source (without the sheets) */
    public function sourceJson(array $src): array
    {
        return [
            'month_no' => $src['month_no'], 'period_start' => $src['period_start'], 'period_end' => $src['period_end'],
            'weekly' => array_map(fn ($w) => ['id' => $w['id'], 'report_no' => $w['report_no'], 'week_start' => $w['week_start'], 'status' => $w['status']], $src['weekly']),
            'dprs' => count($src['dprs']),
            'schedule' => $src['schedule'] ? ['report_no' => $src['schedule']['report_no'], 'data_date' => $src['schedule']['data_date']] : null,
            'pours' => $src['pours'] ? $src['pours']['period']['signed'] : 0,
        ];
    }

    // ------------------------------------------------------------------ fill

    public function fill(array $cur, array $src, PmcProject $project): array
    {
        $out = $cur;
        $prev = $src['previous'];

        // Progress and work packages from the schedule
        $packages = [];
        $auto = ['overall' => ''];
        if ($src['schedule']) {
            [$rows, $overall] = $this->scheduleAt($src['schedule']['activities'], $src['period_end']);
            $curPk = array_values(array_filter((array) ($cur['packages'] ?? []), 'is_array'));
            foreach ($rows as $r) {
                if (! $r['group'] || $r['planned'] === null) {
                    continue;
                }
                $was = $this->findBy($curPk, 'package', $r['name']);
                $packages[] = [
                    'package' => $r['name'], 'planned' => $this->pct($r['planned']), 'actual' => $this->pct($r['actual']),
                    'status' => $r['actual'] !== null ? ($r['actual'] >= $r['planned'] - 5 ? 'on_time' : 'delayed') : '',
                    'remarks' => (string) ($was['remarks'] ?? ''),
                ];
            }
            if ($overall['planned'] !== null) {
                $out['planned_pct'] = $this->pct($overall['planned']);
                $out['actual_pct'] = $this->pct($overall['actual']);
                $gap = ($overall['actual'] ?? 0) - $overall['planned'];
                $auto['overall'] = $gap >= -5 ? 'on_track' : ($gap >= -15 ? 'at_risk' : 'delayed');
            }
        }
        if ($packages) {
            $out['packages'] = $packages;
        }
        $lastAuto = is_array($cur['auto_last'] ?? null) ? $cur['auto_last'] : [];
        if (($cur['overall'] ?? '') === '' || ($cur['overall'] ?? '') === ($lastAuto['overall'] ?? null)) {
            $out['overall'] = $auto['overall'];
        }

        $out['bills'] = $this->bills($cur, $prev, $src['bills'], $project);
        foreach (['var_submitted', 'var_recommended', 'var_approved', 'forecast', 'forecast_side'] as $k) {
            $out[$k] = (string) (($cur[$k] ?? '') !== '' ? $cur[$k] : '');
        }

        // Quality: pour cards; NCRs from the weekly reports' QC
        $q = is_array($cur['quality'] ?? null) ? $cur['quality'] : [];
        if ($src['pours']) {
            $p = $src['pours'];
            $q['poured_m'] = $this->num2($p['period']['poured']);
            $q['poured_t'] = $this->num2($p['cum']['poured']);
            $q['cubes_m'] = $p['period']['pass'] || $p['period']['fail'] ? "{$p['period']['pass']} / {$p['period']['fail']}" : '';
            $q['cubes_t'] = $p['cum']['pass'] || $p['cum']['fail'] ? "{$p['cum']['pass']} / {$p['cum']['fail']}" : '';
        }
        $raised = 0.0;
        $any = false;
        $last = null;
        foreach ($src['weekly'] as $w) {
            $qc = array_values((array) ($w['data']['qc'] ?? []));
            $r = $this->number($qc[7]['week'] ?? null);
            if ($r !== null) {
                $raised += $r;
                $any = true;
            }
            if (trim((string) ($qc[7]['cum'] ?? '')) !== '' || trim((string) ($qc[9]['week'] ?? '')) !== '' || trim((string) ($qc[9]['cum'] ?? '')) !== '') {
                $last = $qc;
            }
        }
        $open = $last ? trim((string) (($last[9]['cum'] ?? '') !== '' ? $last[9]['cum'] : ($last[9]['week'] ?? ''))) : '';
        if ($any || $open !== '') {
            $q['ncr_m'] = ($any ? $this->num2($raised) : '–').' / '.($open !== '' ? $open : '–');
        }
        if ($last && trim((string) ($last[7]['cum'] ?? '')) !== '') {
            $q['ncr_t'] = trim((string) $last[7]['cum']).' / '.($open !== '' ? $open : '–');
        }
        $out['quality'] = $this->keys($q, ['poured_m', 'poured_t', 'cubes_m', 'cubes_t', 'ncr_m', 'ncr_t']);

        // Safety: from the DPRs of the month and to date
        $m = ['acc' => 0, 'near' => 0, 'unsafe' => 0, 'fixed' => 0];
        foreach ($src['dprs'] as $r) {
            $this->countSafety($m, $r['data']);
        }
        $t = $src['safety_to_date'];
        $out['safety'] = [
            'acc_m' => (string) $m['acc'], 'acc_t' => (string) $t['acc'], 'near_m' => (string) $m['near'], 'near_t' => (string) $t['near'],
            'unsafe_m' => "{$m['unsafe']} / {$m['fixed']}", 'unsafe_t' => "{$t['unsafe']} / {$t['fixed']}",
        ];
        if (! $src['dprs'] && is_array($cur['safety'] ?? null)) {
            $out['safety'] = $this->keys($cur['safety'], array_keys($out['safety']));
        }

        // PMC services this month
        $s = is_array($cur['services'] ?? null) ? $cur['services'] : [];
        $pm = 0;
        $se = 0;
        foreach ($src['dprs'] as $r) {
            foreach ((array) ($r['data']['team'] ?? []) as $tm) {
                if (! is_array($tm) || ! in_array($tm['status'] ?? '', ['present', 'visited'], true)) {
                    continue;
                }
                $pos = (string) ($tm['position'] ?? '');
                $pm += $pos === self::PM ? 1 : 0;
                $se += in_array($pos, self::SE, true) ? 1 : 0;
            }
        }
        $out['services'] = [
            'dprs' => (string) count($src['dprs']), 'weekly' => (string) count($src['weekly']), 'visits' => (string) $src['visits'],
            'meetings' => (string) ($s['meetings'] ?? ''),
            'bills' => (string) count(array_filter($src['bills'], fn ($b) => $b['sent'] && $b['in_month'])),
            'md_pm' => (string) $pm, 'md_se' => (string) $se,
        ];

        // Parts filled while nobody has typed over them since the last fill
        $fresh = [
            'achieved' => $this->achieved($packages, $src['weekly']),
            'concerns' => $this->concerns($packages, $src['weekly']),
            'decisions' => $this->decisions($src['weekly']),
            'plan' => $src['schedule'] ? $this->plan($src['schedule']['activities'], $src['period_end']) : [],
        ];
        $kept = ['overall' => $auto['overall']];
        foreach (self::AUTO_PARTS as $part) {
            $now = $this->solid($cur[$part] ?? []);
            $untouched = $now === [] || (array_key_exists($part, $lastAuto) && $now === $this->solid($lastAuto[$part]));
            if ($untouched) {
                $out[$part] = $fresh[$part];
                $kept[$part] = $fresh[$part];
            } else {
                $kept[$part] = $lastAuto[$part] ?? null;
            }
        }
        $out['auto_last'] = array_filter($kept, fn ($v) => $v !== null);

        return $out;
    }

    // ------------------------------------------------------------------ made by itself

    /** A month's report: made (Draft, the Project Manager told) when there is none and `$create`; a Draft / Sent back one filled again */
    public function ensureFor(PmcProject $project, int $monthNo, bool $create): ?PmcMonthlyReport
    {
        if (! $project->start_date || $monthNo < 1) {
            return null;
        }

        return DB::transaction(function () use ($project, $monthNo, $create): ?PmcMonthlyReport {
            PmcProject::query()->whereKey($project->id)->lockForUpdate()->value('id');
            $report = PmcMonthlyReport::query()->where('project_id', $project->id)->where('month_no', $monthNo)->first();
            if ($report && ! in_array($report->status, ['draft', 'returned'], true)) {
                return null;
            }
            if (! $report && ! $create) {
                return null;
            }
            $src = $this->source($project, $monthNo);
            if (! $report && ! $src['dprs']) {
                return null;
            }
            $data = $this->fill(is_array($report?->data) ? $report->data : $this->emptyData($project), $src, $project);
            if ($report) {
                $report->update(['data' => $data]);

                return $report;
            }
            $pm = (int) ($project->project_manager_id ?: ($project->checkerIds()[0] ?? 0)) ?: null;
            $report = PmcMonthlyReport::create([
                'project_id' => $project->id, 'report_no' => PmcProject::nextReportNo($project->id, 'MPR'), 'month_no' => $monthNo,
                'period_start' => $src['period_start'], 'period_end' => $src['period_end'], 'status' => 'draft', 'data' => $data,
                'created_by' => $pm, 'updated_by' => $pm,
            ]);
            if ($pm) {
                $period = Carbon::parse($src['period_start'])->format('d/m').'–'.Carbon::parse($src['period_end'])->format('d/m/Y');
                Notification::create([
                    'user_id' => $pm, 'type' => 'pmc_mpr', 'title' => 'Monthly report ready to check',
                    'message' => mb_strimwidth("{$report->report_no} · Month {$monthNo} · {$period} · {$project->short_name} · Made from the month's reports. Check it, add what is missing and send it for checking.", 0, 400, '…'),
                    'data' => ['monthly_id' => $report->id, 'project_id' => $project->id], 'created_at' => now(),
                ]);
            }

            return $report;
        });
    }

    /** After a weekly report is approved: its month's report is made (the month's last week) or filled again (Draft / Sent back) */
    public function afterWeeklyApproved(PmcWeeklyReport $weekly): void
    {
        $project = $weekly->project;
        if (! $project || ! $weekly->week_start) {
            return;
        }
        $month = PmcMonthlyReport::monthNoFor($project, $weekly->week_start);
        if (! $month) {
            return;
        }
        [, $end] = PmcMonthlyReport::periodOf($project, $month);
        try {
            $this->ensureFor($project, $month, $weekly->week_start->copy()->addDays(6)->toDateString() === $end->toDateString());
        } catch (\Throwable $e) {
            report($e);
        }
    }

    /** pmc:weekly-auto: months that ended 2 to 30 days ago without a report. @return int made */
    public function autoMake(PmcProject $project, Carbon $today): int
    {
        $month = PmcMonthlyReport::monthNoFor($project, $today->copy()->subDays(2));
        if (! $month) {
            return 0;
        }
        $made = 0;
        // The month that has 2 days ago (when it ended that day) and the two before it
        foreach ([$month, $month - 1, $month - 2] as $no) {
            if ($no < 1) {
                continue;
            }
            [, $end] = PmcMonthlyReport::periodOf($project, $no);
            if ($end->gt($today->copy()->subDays(2)) || $end->lt($today->copy()->subDays(30))) {
                continue;
            }
            if (PmcMonthlyReport::query()->where('project_id', $project->id)->where('month_no', $no)->exists()) {
                continue;
            }
            if ($this->ensureFor($project, $no, true)) {
                $made++;
            }
        }

        return $made;
    }

    /** A new report's data before it is filled (as the page's emptyMpr) */
    public function emptyData(PmcProject $project): array
    {
        return [
            'overall' => '', 'planned_pct' => '', 'actual_pct' => '',
            'achieved' => [], 'concerns' => [], 'decisions' => [],
            'packages' => [], 'bills' => [],
            'var_submitted' => '', 'var_recommended' => '', 'var_approved' => '', 'forecast' => '', 'forecast_side' => '',
            'quality' => ['poured_m' => '', 'poured_t' => '', 'cubes_m' => '', 'cubes_t' => '', 'ncr_m' => '', 'ncr_t' => ''],
            'safety' => ['acc_m' => '', 'acc_t' => '', 'near_m' => '', 'near_t' => '', 'unsafe_m' => '', 'unsafe_t' => ''],
            'plan' => [],
            'services' => ['dprs' => '', 'weekly' => '', 'visits' => '', 'meetings' => '', 'bills' => '', 'md_pm' => '', 'md_se' => ''],
            'client_rep' => (string) ($project->client_rep ?? ''),
        ];
    }

    // ------------------------------------------------------------------ parts

    /** Billing rows: last month's (else this report's, else the contractors of the weekly bills); claimed / verified to date from the bills */
    private function bills(array $cur, ?array $prev, array $bills, PmcProject $project): array
    {
        $rows = array_values(array_filter((array) ($cur['bills'] ?? []), fn ($b) => is_array($b) && trim((string) ($b['contractor'] ?? '')) !== ''));
        $prevRows = array_values(array_filter((array) ($prev['bills'] ?? []), fn ($b) => is_array($b) && trim((string) ($b['contractor'] ?? '')) !== ''));
        if (! $rows) {
            $rows = array_map(fn ($b) => [
                'contractor' => (string) $b['contractor'], 'contract_value' => (string) ($b['contract_value'] ?? ''), 'claimed' => '', 'verified' => '',
                'paid' => (string) ($b['paid'] ?? ''), 'pending_with' => (string) ($b['pending_with'] ?? ''),
            ], $prevRows);
        }
        $by = [];
        foreach ($bills as $b) {
            $k = mb_strtolower($b['contractor']);
            $by[$k] ??= ['name' => $b['contractor'], 'claimed' => null, 'verified' => null];
            foreach (['claimed', 'verified'] as $f) {
                if ($b[$f] !== null) {
                    $by[$k][$f] = ($by[$k][$f] ?? 0) + $b[$f];
                }
            }
        }
        foreach ($by as $k => $b) {
            if ($this->findBy($rows, 'contractor', $b['name']) === null) {
                $rows[] = ['contractor' => $b['name'], 'contract_value' => '', 'claimed' => '', 'verified' => '', 'paid' => '', 'pending_with' => ''];
            }
        }
        if (! $rows && trim((string) $project->contractor_name) !== '') {
            $rows[] = ['contractor' => trim((string) $project->contractor_name), 'contract_value' => '', 'claimed' => '', 'verified' => '', 'paid' => '', 'pending_with' => ''];
        }
        foreach ($rows as &$r) {
            $r = array_map(fn ($v) => is_scalar($v) ? (string) $v : '', $r + ['contract_value' => '', 'claimed' => '', 'verified' => '', 'paid' => '', 'pending_with' => '']);
            $b = $by[mb_strtolower(trim($r['contractor']))] ?? null;
            if ($b) {
                if ($b['claimed'] !== null) {
                    $r['claimed'] = $this->num2($b['claimed']);
                }
                if ($b['verified'] !== null) {
                    $r['verified'] = $this->num2($b['verified']);
                }
            }
            $p = $this->findBy($prevRows, 'contractor', $r['contractor']);
            if ($p) {
                foreach (['contract_value', 'paid', 'pending_with'] as $f) {
                    if ($r[$f] === '' && trim((string) ($p[$f] ?? '')) !== '') {
                        $r[$f] = (string) $p[$f];
                    }
                }
            }
        }
        unset($r);

        return $rows;
    }

    private function achieved(array $packages, array $weekly): array
    {
        $out = [];
        foreach ($packages as $p) {
            if ($this->number($p['actual']) > 0 && count($out) < 3) {
                $out[] = "{$p['package']}: {$p['actual']} % done (plan {$p['planned']} %).";
            }
        }
        foreach ($weekly as $w) {
            foreach ((array) ($w['data']['achievements'] ?? []) as $a) {
                $a = trim(is_scalar($a) ? (string) $a : '');
                if ($a !== '' && ! preg_match('/^site worked/i', $a)) {
                    $out[] = $a;
                }
            }
        }

        return array_slice($this->unique($out), 0, 6);
    }

    private function concerns(array $packages, array $weekly): array
    {
        $out = [];
        foreach ($packages as $p) {
            if ($p['status'] === 'delayed') {
                $out[] = "Behind plan: {$p['package']} ({$p['actual']} % against {$p['planned']} %).";
            }
        }
        foreach ($weekly as $w) {
            foreach ((array) ($w['data']['concerns'] ?? []) as $c) {
                $out[] = trim(is_scalar($c) ? (string) $c : '');
            }
        }

        return array_slice($this->unique($out), 0, 6);
    }

    /** The weekly reports' decisions, and their open issues pending with the client */
    private function decisions(array $weekly): array
    {
        $out = [];
        foreach ($weekly as $w) {
            foreach ((array) ($w['data']['decisions'] ?? []) as $d) {
                $out[] = trim(is_scalar($d) ? (string) $d : '');
            }
            foreach ((array) ($w['data']['issues'] ?? []) as $i) {
                if (is_array($i) && ($i['status'] ?? '') !== 'closed' && preg_match('/client/i', (string) ($i['pending_with'] ?? ''))) {
                    $out[] = trim((string) ($i['issue'] ?? ''));
                }
            }
        }

        return array_slice($this->unique($out), 0, 6);
    }

    /** Activities of the next PMC month (28 days after this month) not finished: activity, by, target (baseline finish) */
    private function plan(array $acts, string $periodEnd): array
    {
        $from = Carbon::parse($periodEnd)->addDay()->toDateString();
        $to = Carbon::parse($periodEnd)->addDays(PmcMonthlyReport::DAYS)->toDateString();
        $out = [];
        foreach ($acts as $a) {
            $name = trim((string) ($a['name'] ?? ''));
            if (! empty($a['group']) || $name === '') {
                continue;
            }
            $bs = (string) ($a['b_start'] ?? '');
            $bf = (string) ($a['b_finish'] ?? '');
            $done = trim((string) ($a['a_finish'] ?? '')) !== '' || ($this->number($a['pct'] ?? null) ?? 0) >= 100;
            if ($done || $bs === '' || $bs > $to || ($bf !== '' && $bf < $from)) {
                continue;
            }
            $out[] = ['activity' => mb_strimwidth($name, 0, 200, '…'), 'by' => trim((string) ($a['responsible'] ?? '')), 'target' => preg_match('/^\d{4}-\d{2}-\d{2}$/', $bf) ? $bf : ''];
            if (count($out) >= 10) {
                break;
            }
        }

        return $out;
    }

    /**
     * Every row of a schedule at a date (as the page's calcSchedule): planned % to date, % complete, plan days; a group
     * from its activities weighted by plan days. Also the whole schedule's planned / actual.
     *
     * @return array{0: array<int, array>, 1: array{planned: ?float, actual: ?float}}
     */
    private function scheduleAt(array $acts, string $date): array
    {
        $day = fn (string $iso) => preg_match('/^\d{4}-\d{2}-\d{2}$/', $iso) ? Carbon::parse($iso)->startOfDay() : null;
        $today = Carbon::parse($date)->startOfDay();
        $rows = [];
        foreach ($acts as $a) {
            $group = ! empty($a['group']);
            $s = $day((string) ($a['b_start'] ?? ''));
            $f = $day((string) ($a['b_finish'] ?? ''));
            $days = $s && $f ? (int) $s->diffInDays($f, false) + 1 : null;
            $planned = null;
            if (! $group && $s) {
                $planned = $today->lt($s) ? 0.0 : (! $f || $today->gte($f) ? 100.0 : (((int) $s->diffInDays($today, false) + 1) / max(1, $days ?? 1)) * 100);
            }
            $pct = trim((string) ($a['pct'] ?? ''));
            $actual = ! $group && $pct !== '' ? max(0.0, min(100.0, (float) ($this->number($pct) ?? 0))) : null;
            $rows[] = ['group' => $group, 'name' => trim((string) ($a['name'] ?? '')), 'days' => $group ? null : $days, 'planned' => $planned, 'actual' => $actual];
        }
        $wAll = 0;
        $pAll = 0.0;
        $aAll = 0.0;
        foreach ($rows as $i => $r) {
            if (! $r['group']) {
                $wAll += $r['days'] ?? 0;
                $pAll += ($r['days'] ?? 0) * ($r['planned'] ?? 0);
                $aAll += ($r['days'] ?? 0) * ($r['actual'] ?? 0);

                continue;
            }
            $w = 0;
            $p = 0.0;
            $ac = 0.0;
            for ($j = $i + 1; $j < count($rows) && ! $rows[$j]['group']; $j++) {
                $w += $rows[$j]['days'] ?? 0;
                $p += ($rows[$j]['days'] ?? 0) * ($rows[$j]['planned'] ?? 0);
                $ac += ($rows[$j]['days'] ?? 0) * ($rows[$j]['actual'] ?? 0);
            }
            $rows[$i]['planned'] = $w ? $p / $w : null;
            $rows[$i]['actual'] = $w ? $ac / $w : null;
        }

        return [$rows, ['planned' => $wAll ? $pAll / $wAll : null, 'actual' => $wAll ? $aAll / $wAll : null]];
    }

    // ------------------------------------------------------------------ helpers

    private function countSafety(array &$into, array $d): void
    {
        $incident = trim(is_scalar($d['incident'] ?? null) ? (string) $d['incident'] : '');
        $safety = trim(is_scalar($d['safety'] ?? null) ? (string) $d['safety'] : '');
        $into['acc'] += in_array($incident, self::ACCIDENTS, true) ? 1 : 0;
        $into['near'] += $incident === 'Near Miss' ? 1 : 0;
        if ($safety !== '' && ! preg_match('/^all safe/i', $safety)) {
            $into['unsafe']++;
            $into['fixed'] += preg_match('/fixed/i', $safety) ? 1 : 0;
        }
    }

    private function solid($value): array
    {
        $out = [];
        foreach (is_array($value) ? $value : [] as $row) {
            $flat = is_array($row) ? implode('|', array_map(fn ($v) => trim(is_scalar($v) ? (string) $v : ''), $row)) : trim(is_scalar($row) ? (string) $row : '');
            if (trim($flat, '|') !== '') {
                $out[] = $flat;
            }
        }

        return $out;
    }

    private function unique(array $list): array
    {
        $seen = [];
        $out = [];
        foreach ($list as $x) {
            $k = mb_strtolower(trim($x));
            if ($k !== '' && ! isset($seen[$k])) {
                $seen[$k] = true;
                $out[] = mb_strimwidth(trim($x), 0, 300, '…');
            }
        }

        return $out;
    }

    private function findBy(array $rows, string $key, string $value): ?array
    {
        foreach ($rows as $r) {
            if (is_array($r) && mb_strtolower(trim((string) ($r[$key] ?? ''))) === mb_strtolower(trim($value))) {
                return $r;
            }
        }

        return null;
    }

    private function keys(array $values, array $keys): array
    {
        $out = [];
        foreach ($keys as $k) {
            $out[$k] = is_scalar($values[$k] ?? null) ? (string) $values[$k] : '';
        }

        return $out;
    }

    private function number($v): ?float
    {
        $s = str_replace(',', '', trim(is_scalar($v) ? (string) $v : ''));

        return $s !== '' && is_numeric($s) ? (float) $s : null;
    }

    private function pct(?float $n): string
    {
        return $n === null ? '' : $this->num2(round($n, 1));
    }

    private function num2(float $n): string
    {
        $r = round($n, 2);

        return $r == (int) $r ? (string) (int) $r : rtrim(rtrim(number_format($r, 2, '.', ''), '0'), '.');
    }
}
