<?php

namespace App\Services;

use App\Models\Notification;
use App\Models\PmcPourCard;
use App\Models\PmcProject;
use App\Models\PmcReport;
use App\Models\PmcScheduleUpdate;
use App\Models\PmcWeeklyReport;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * PMC Weekly Progress Report filled from the week's approved DPRs (moved here from the page, so the software can make it
 * by itself). Comes from the DPRs: header counts, team attendance, day by day, work done, manpower / machinery, materials.
 * Also filled, while nobody has changed them since: the 4 key photos (from 4 different days), the executive summary
 * (achievements, concerns), issues (delays, rejected materials, safety, incidents) and the look-ahead (next week's
 * activities of the project schedule). `auto_last` keeps what was last filled in those parts: a part that no longer
 * matches it was typed over, and is left as it is.
 *
 * Made by itself (ensureFor): when the DPR of a week's last day is approved, or by pmc:weekly-auto 2 days after a week
 * ended. A Draft / Sent back report is filled again when a DPR of its week is approved later.
 */
class PmcWeeklyFill
{
    public const MAN_CATEGORIES = [
        'Engineer / Supervisor', 'Mason', 'Carpenter / Shuttering', 'Bar Bender / Fitter', 'Welder / Erector', 'Electrician / Plumber',
        'Machine Operator / Driver', 'Helper / Labour',
    ];

    public const MACHINES = ['JCB / Excavator', 'Hydra / Crane', 'Transit Mixer', 'Concrete Mixer', 'Vibrator / Needle', 'Roller / Compactor', 'Tractor / Dumper', 'Water Tanker'];

    private const MAN_COLUMNS = ['Civil', 'Road', 'PEB', 'Others'];

    private const CIVIL_ROAD = 'Civil & Road';

    private const PM = 'Project Manager';

    private const SSE = 'Senior Site Engineer';

    private const SE = 'Site Engineer';

    private const SPM = 'Senior Project Manager';

    private const MARK = ['present' => 'P', 'absent' => 'A', 'leave' => 'L', 'visited' => 'V'];

    /** The quality control lines of section 08 (as the page's QC_ITEMS); lines 1–4 come from the pour cards */
    public const QC_ITEMS = [
        'Inspections / RFIs done', 'Pour cards signed', 'Concrete poured (cum)', 'Cube sets cast', 'Cube results pass / fail',
        'Material tests done', 'Material tests failed', 'NCRs raised', 'NCRs closed', 'NCRs still open',
    ];

    /** Parts filled while untouched since the last fill */
    private const AUTO_PARTS = ['achievements', 'concerns', 'issues', 'look', 'photos'];

    // ------------------------------------------------------------------ what a week is filled from

    /** The week's approved DPRs and the cumulative quantities up to its end (also the page's "weekDprs") */
    public function week(PmcProject $project, string $date): array
    {
        $start = PmcWeeklyReport::weekStartFor($project, $date);
        $end = $start->copy()->addDays(6);
        $week = PmcReport::query()->where('project_id', $project->id)->where('status', 'approved')
            ->whereDate('report_date', '>=', $start->toDateString())->whereDate('report_date', '<=', $end->toDateString())
            ->orderBy('report_date')->get(['id', 'report_no', 'report_date', 'data']);

        $work = [];
        $materials = [];
        $add = function (array &$into, string $name, string $unit, $qty): void {
            $n = $this->number($qty);
            if (trim($name) === '' || $n === null) {
                return;
            }
            $k = $this->key($name, $unit);
            $into[$k] = ($into[$k] ?? 0) + $n;
        };
        PmcReport::query()->where('project_id', $project->id)->where('status', 'approved')
            ->whereDate('report_date', '<=', $end->toDateString())->select(['id', 'data'])
            ->chunkById(100, function ($chunk) use (&$work, &$materials, $add): void {
                foreach ($chunk as $r) {
                    foreach ((array) ($r->data['work'] ?? []) as $w) {
                        if (is_array($w)) {
                            $add($work, (string) ($w['package'] ?? ''), (string) ($w['unit'] ?? ''), $w['qty'] ?? null);
                        }
                    }
                    foreach ((array) ($r->data['materials'] ?? []) as $m) {
                        if (is_array($m)) {
                            $add($materials, (string) ($m['material'] ?? ''), (string) ($m['unit'] ?? ''), $m['qty'] ?? null);
                        }
                    }
                }
            });

        return [
            'week_start' => $start->toDateString(),
            'week_end' => $end->toDateString(),
            'pours' => self::pourCounts($project->id, $start->toDateString(), $end->toDateString()),
            'dprs' => $week->map(fn (PmcReport $r): array => [
                'id' => $r->id, 'report_no' => $r->report_no ?? '', 'report_date' => $r->report_date?->format('Y-m-d') ?? '',
                'data' => is_array($r->data) ? $r->data : [],
            ])->values()->all(),
            'cum' => ['work' => array_map(fn ($n) => round($n, 3), $work), 'materials' => array_map(fn ($n) => round($n, 3), $materials)],
        ];
    }

    // ------------------------------------------------------------------ fill

    /** `$cur` (a report's data) filled from `$week` (see week()); parts typed over are kept */
    public function fill(array $cur, array $week, PmcProject $project): array
    {
        $start = Carbon::parse($week['week_start']);
        $dates = array_map(fn ($i) => $start->copy()->addDays($i)->toDateString(), range(0, 6));
        $byDate = [];
        foreach ($week['dprs'] as $r) {
            $byDate[$r['report_date']] = $r + ['d' => $this->dpr($r['data'])];
        }
        $list = array_map(fn ($dt) => $byDate[$dt] ?? null, $dates);
        $found = array_values(array_filter($list));

        // Day by day
        $days = array_map(function ($r) {
            if (! $r) {
                return $this->emptyDay();
            }
            $d = $r['d'];

            return [
                'dpr_no' => $r['report_no'], 'weather' => implode(', ', $d['weather']),
                'temp' => $d['temp_min'] !== '' || $d['temp_max'] !== '' ? ($d['temp_min'] ?: '–').' / '.($d['temp_max'] ?: '–') : '',
                'work' => $d['work_start'] !== '' || $d['work_end'] !== '' ? ($d['work_start'] ?: '–').' – '.($d['work_end'] ?: '–') : '',
                'hours' => $this->workHours($d['work_start'], $d['work_end']), 'safety' => $d['safety'], 'incident' => $d['incident'],
            ];
        }, $list);

        // Team: every name of the week's DPRs; PM, Senior SE, Site Engineers, other positions, Senior PM
        $team = [];
        foreach ($found as $r) {
            $i = array_search($r['report_date'], $dates, true);
            foreach ($r['d']['team'] as $t) {
                if (trim($t['name']) === '' && $t['position'] !== self::PM && $t['position'] !== self::SPM) {
                    continue;
                }
                $k = null;
                foreach ($team as $j => $x) {
                    if ($x['position'] === $t['position'] && $x['name'] === $t['name']) {
                        $k = $j;
                        break;
                    }
                }
                if ($k === null) {
                    $team[] = ['position' => $t['position'], 'name' => $t['name'], 'days' => array_fill(0, 7, ''), 'remarks' => ''];
                    $k = count($team) - 1;
                }
                if (isset(self::MARK[$t['status']])) {
                    $team[$k]['days'][$i] = self::MARK[$t['status']];
                }
                $rem = trim($t['remarks']);
                if ($rem !== '' && ! str_contains($team[$k]['remarks'], $rem)) {
                    $team[$k]['remarks'] = implode('; ', array_filter([$team[$k]['remarks'], $rem], fn ($s) => $s !== ''));
                }
            }
        }
        $order = [self::PM, self::SSE, self::SE, self::SPM];
        $rank = fn (string $p) => in_array($p, $order, true) ? array_search($p, $order, true) : 2.5;
        usort($team, fn ($a, $b) => $rank($a['position']) <=> $rank($b['position']));
        $keptTeam = $team ?: (array) ($cur['team'] ?? []);

        // Work: one line per package and unit (Plan % / Actual % / Status kept from the same line)
        $curWork = array_values(array_filter((array) ($cur['work'] ?? []), 'is_array'));
        $work = [];
        foreach ($found as $r) {
            foreach ($r['d']['work'] as $w) {
                if (trim($w['package']) === '' && trim($w['activity']) === '' && trim($w['qty']) === '') {
                    continue;
                }
                $k = $this->find($work, fn ($x) => $this->key($x['package'], $x['unit']) === $this->key($w['package'], $w['unit']));
                if ($k === null) {
                    $was = $curWork[$this->find($curWork, fn ($x) => $this->key((string) ($x['package'] ?? ''), (string) ($x['unit'] ?? '')) === $this->key($w['package'], $w['unit'])) ?? -1] ?? [];
                    $work[] = ['package' => trim($w['package']), 'done' => '', 'qty' => '', 'unit' => trim($w['unit']), 'cum' => '',
                        'plan' => (string) ($was['plan'] ?? ''), 'actual' => (string) ($was['actual'] ?? ''), 'status' => (string) ($was['status'] ?? '')];
                    $k = count($work) - 1;
                }
                $act = implode(' ', array_filter([trim($w['activity']), trim($w['location']) !== '' ? '('.trim($w['location']).')' : ''], fn ($s) => $s !== ''));
                if ($act !== '' && ! in_array($act, explode('; ', $work[$k]['done']), true)) {
                    $work[$k]['done'] = implode('; ', array_filter([$work[$k]['done'], $act], fn ($s) => $s !== ''));
                }
                if (trim($w['qty']) !== '') {
                    $work[$k]['qty'] = $this->round($this->num($work[$k]['qty']) + $this->num($w['qty']));
                }
                if ($w['status'] === 'delayed') {
                    $work[$k]['status'] = 'delayed';
                } elseif ($w['status'] === 'on_time' && $work[$k]['status'] === '') {
                    $work[$k]['status'] = 'on_time';
                }
            }
        }
        foreach ($work as &$w) {
            $c = $week['cum']['work'][$this->key($w['package'], $w['unit'])] ?? null;
            if ($c !== null) {
                $w['cum'] = $this->round($c);
            }
        }
        unset($w);

        // Manpower columns of the week, men per column per day, machines per day
        $cols = $this->orderCols(array_merge([], ...array_map(fn ($r) => $r['d']['man_cols'], $found)));
        $manCols = $cols ?: array_values((array) ($cur['man_cols'] ?? []));
        $man = array_map(function ($r) use ($manCols) {
            if (! $r) {
                return ['men' => array_fill(0, count($manCols), ''), 'machines' => array_fill(0, count(self::MACHINES), ''), 'hours' => ''];
            }
            $d = $r['d'];
            $men = array_map(function ($c) use ($d) {
                $k = $this->find($d['man_cols'], fn ($x) => mb_strtolower(trim($x)) === mb_strtolower(trim($c)));

                return $k === null ? '' : $this->total(array_map(fn ($m) => (string) ($m['n'][$k] ?? ''), $d['manpower']));
            }, $manCols);
            $machines = array_map(function ($name) use ($d) {
                foreach ($d['machinery'] as $m) {
                    if ($m['name'] === $name) {
                        return $m['nos'];
                    }
                }

                return '';
            }, self::MACHINES);

            return ['men' => $men, 'machines' => $machines, 'hours' => $this->total(array_map(fn ($m) => $m['hours'], $d['machinery']))];
        }, $list);
        $trades = array_map(function ($cat) use ($found) {
            $all = [];
            foreach ($found as $r) {
                foreach ($r['d']['manpower'] as $m) {
                    if ($m['cat'] === $cat) {
                        array_push($all, ...$m['n']);
                    }
                }
            }

            return $this->total($all);
        }, self::MAN_CATEGORIES);

        // Materials: one line per material and unit
        $curMat = array_values(array_filter((array) ($cur['materials'] ?? []), 'is_array'));
        $materials = [];
        foreach ($found as $r) {
            foreach ($r['d']['materials'] as $m) {
                if (trim($m['material']) === '') {
                    continue;
                }
                $k = $this->find($materials, fn ($x) => $this->key($x['material'], $x['unit']) === $this->key($m['material'], $m['unit']));
                if ($k === null) {
                    $was = $curMat[$this->find($curMat, fn ($x) => $this->key((string) ($x['material'] ?? ''), (string) ($x['unit'] ?? '')) === $this->key($m['material'], $m['unit'])) ?? -1] ?? [];
                    $materials[] = ['material' => trim($m['material']), 'unit' => trim($m['unit']), 'week' => '', 'cum' => '', 'by' => '', 'rejected' => '', 'balance' => (string) ($was['balance'] ?? '')];
                    $k = count($materials) - 1;
                }
                if (trim($m['qty']) !== '') {
                    $materials[$k]['week'] = $this->round($this->num($materials[$k]['week']) + $this->num($m['qty']));
                }
                if ($m['cond'] === 'rejected' && trim($m['qty']) !== '') {
                    $materials[$k]['rejected'] = $this->round($this->num($materials[$k]['rejected']) + $this->num($m['qty']));
                }
                if ($materials[$k]['by'] === '' && $m['by'] !== '') {
                    $materials[$k]['by'] = $m['by'];
                }
            }
        }
        foreach ($materials as &$m) {
            $c = $week['cum']['materials'][$this->key($m['material'], $m['unit'])] ?? null;
            if ($c !== null) {
                $m['cum'] = $this->round($c);
            }
        }
        unset($m);

        $last = $found ? $found[count($found) - 1] : null;
        $out = array_merge($cur, [
            'contractor' => ($last['d']['contractor'] ?? '') ?: (string) ($cur['contractor'] ?? ''),
            'dpr_from' => $found[0]['report_no'] ?? '', 'dpr_to' => $last['report_no'] ?? '',
            'days_worked' => (string) count($found),
            'incidents' => (string) count(array_filter($found, fn ($r) => ! $this->isNil($r['d']['incident']))),
            'team' => $keptTeam,
            'spm_visits' => (string) (array_sum(array_map(fn ($t) => $t['position'] === self::SPM ? count(array_keys((array) $t['days'], 'V', true)) : 0, $keptTeam)) ?: ''),
            'days' => $days, 'man_cols' => $manCols, 'man' => $man, 'trades' => $trades,
            'work' => $work ?: $curWork,
            'materials' => $materials ?: $curMat,
            'qc' => $this->qc((array) ($cur['qc'] ?? []), $week['pours'] ?? null),
        ]);

        // Parts filled while nobody has typed over them since the last fill
        $auto = [
            'photos' => $this->photos($found),
            'achievements' => $this->achievements($work, count($found)),
            'concerns' => $this->concerns($work, $materials, $found),
            'issues' => $this->issues($found),
            'look' => $this->lookAhead($project, $week['week_end']),
        ];
        $lastAuto = is_array($cur['auto_last'] ?? null) ? $cur['auto_last'] : [];
        $kept = [];
        foreach (self::AUTO_PARTS as $part) {
            $now = $this->solid($part, $cur[$part] ?? []);
            $untouched = $now === [] || (array_key_exists($part, $lastAuto) && $now === $this->solid($part, $lastAuto[$part]));
            if ($untouched) {
                $out[$part] = $this->padPart($part, $auto[$part]);
                $kept[$part] = $auto[$part];
            } else {
                $kept[$part] = $lastAuto[$part] ?? null;
            }
        }
        $out['auto_last'] = array_filter($kept, fn ($v) => $v !== null);

        return $out;
    }

    // ------------------------------------------------------------------ made by itself

    /**
     * The week of this date: a report is made (Draft, filled from the DPRs, the Project Manager told) when there is none and
     * `$create`; a Draft / Sent back one is filled again. Returns the report, or null when nothing was done.
     */
    public function ensureFor(PmcProject $project, string $date, bool $create): ?PmcWeeklyReport
    {
        $start = PmcWeeklyReport::weekStartFor($project, $date)->toDateString();

        return DB::transaction(function () use ($project, $start, $create): ?PmcWeeklyReport {
            // One at a time per project, so two approvals at once make one report
            PmcProject::query()->whereKey($project->id)->lockForUpdate()->value('id');
            $report = PmcWeeklyReport::query()->where('project_id', $project->id)->whereDate('week_start', $start)->first();
            if ($report && ! in_array($report->status, ['draft', 'returned'], true)) {
                return null;
            }
            if (! $report && ! $create) {
                return null;
            }
            $week = $this->week($project, $start);
            if (! $report && ! $week['dprs']) {
                return null;
            }
            $data = $this->fill(is_array($report?->data) ? $report->data : $this->emptyData($project), $week, $project);
            if ($report) {
                $report->update(['data' => $data]);

                return $report;
            }
            $pm = (int) ($project->project_manager_id ?: ($project->checkerIds()[0] ?? 0)) ?: null;
            $report = PmcWeeklyReport::create([
                'project_id' => $project->id, 'report_no' => PmcProject::nextReportNo($project->id, 'WPR'), 'week_start' => $start,
                'status' => 'draft', 'data' => $data, 'created_by' => $pm, 'updated_by' => $pm,
            ]);
            if ($pm) {
                $period = Carbon::parse($start)->format('d/m').'–'.Carbon::parse($start)->addDays(6)->format('d/m/Y');
                Notification::create([
                    'user_id' => $pm, 'type' => 'pmc_wpr', 'title' => 'Weekly report ready to check',
                    'message' => mb_strimwidth("{$report->report_no} · {$period} · {$project->short_name} · Made from the week's approved DPRs. Check it, add what is missing and send it for checking.", 0, 400, '…'),
                    'data' => ['weekly_id' => $report->id, 'project_id' => $project->id], 'created_at' => now(),
                ]);
            }

            return $report;
        });
    }

    /**
     * After a DPR is approved: its week's report is made (DPR of the week's last day) or filled again (Draft / Sent back).
     * `$mayCreate` false (a DPR unapproved): only filled again.
     */
    public function afterDprApproved(PmcReport $dpr, bool $mayCreate = true): void
    {
        $project = $dpr->project;
        if (! $project || ! $dpr->report_date) {
            return;
        }
        $date = $dpr->report_date->toDateString();
        $lastDay = PmcWeeklyReport::weekStartFor($project, $date)->addDays(6)->toDateString();
        try {
            $this->ensureFor($project, $date, $mayCreate && $date === $lastDay);
        } catch (\Throwable $e) {
            // The approval stands; the weekly report is made by pmc:weekly-auto or by hand
            report($e);
        }
    }

    /** A new report's data before it is filled (as the page's emptyWpr) */
    public function emptyData(PmcProject $project): array
    {
        $shown = [];
        foreach (array_filter((array) ($project->man_columns ?? []), 'is_string') as $c) {
            array_push($shown, ...(mb_strtolower(trim($c)) === mb_strtolower(self::CIVIL_ROAD) ? ['Civil', 'Road'] : [$c]));
        }
        $cols = $this->orderCols($shown) ?: ['Civil', 'Road', 'Others'];

        return [
            'week_no' => '', 'contractor' => (string) ($project->contractor_name ?? ''), 'dpr_from' => '', 'dpr_to' => '', 'days_worked' => '', 'days_lost' => '', 'lost_reason' => '',
            'overall' => '', 'incidents' => '', 'planned_pct' => '', 'actual_pct' => '', 'week_planned_pct' => '', 'week_actual_pct' => '',
            'achievements' => [], 'concerns' => [], 'decisions' => [],
            'team' => [], 'spm_visits' => '', 'spm_visit_ref' => '',
            'days' => array_fill(0, 7, $this->emptyDay()), 'man_cols' => $cols, 'man' => [], 'trades' => array_fill(0, count(self::MAN_CATEGORIES), ''),
            'work' => [], 'milestones' => [], 'materials' => [],
            'qc' => [], 'bills' => [],
            'issues' => [], 'look' => [], 'photos' => [], 'client_rep' => (string) ($project->client_rep ?? ''),
        ];
    }

    // ------------------------------------------------------------------ the auto parts

    /** 4 photos from 4 different days, spread over the week; more from the same days when fewer days have photos */
    private function photos(array $found): array
    {
        $byDay = [];
        foreach ($found as $r) {
            $list = [];
            foreach ($r['d']['photos'] as $p) {
                if ($p['file'] !== '') {
                    $list[] = ['file' => $p['file'], 'report_id' => $r['id'], 'date' => $r['report_date'], 'location' => $p['location'], 'activity' => $p['activity']];
                }
            }
            if ($list) {
                $byDay[] = $list;
            }
        }
        $n = count($byDay);
        if ($n === 0) {
            return [];
        }
        $picked = [];
        if ($n >= 4) {
            foreach ([0, 1, 2, 3] as $k) {
                $picked[] = $byDay[(int) round($k * ($n - 1) / 3)][0];
            }

            return $picked;
        }
        // Fewer than 4 days: one from each day in turn
        for ($round = 0; count($picked) < 4; $round++) {
            $any = false;
            foreach ($byDay as $list) {
                if (isset($list[$round]) && count($picked) < 4) {
                    $picked[] = $list[$round];
                    $any = true;
                }
            }
            if (! $any) {
                break;
            }
        }
        usort($picked, fn ($a, $b) => strcmp($a['date'], $b['date']));

        return $picked;
    }

    /** Key achievements: what was done per package (quantity and work), and the days worked */
    private function achievements(array $work, int $days): array
    {
        $out = [];
        foreach ($work as $w) {
            if ($w['package'] === '' && $w['done'] === '') {
                continue;
            }
            $qty = $w['qty'] !== '' ? " {$w['qty']}".($w['unit'] !== '' ? " {$w['unit']}" : '') : '';
            // The kinds of work done, without the locations (each day's grid would repeat them)
            $acts = array_values(array_unique(array_filter(array_map(fn ($a) => trim((string) preg_replace('/\s*\([^)]*\)$/', '', $a)), explode('; ', $w['done'])), fn ($a) => $a !== '')));
            $done = implode(', ', $acts);
            $out[] = mb_strimwidth(trim(($w['package'] !== '' ? "{$w['package']}:" : '').$qty.($done !== '' ? " – {$done}" : ''), ' :–'), 0, 220, '…');
            if (count($out) >= 6) {
                break;
            }
        }
        if ($days) {
            $out[] = "Site worked {$days} of 7 days.";
        }

        return $out;
    }

    /** Main concerns: delayed packages, rejected materials, safety observations and incidents of the week */
    private function concerns(array $work, array $materials, array $found): array
    {
        $out = [];
        $late = array_values(array_filter(array_map(fn ($w) => $w['status'] === 'delayed' ? ($w['package'] ?: $w['done']) : '', $work)));
        if ($late) {
            $out[] = 'Delayed: '.implode(', ', $late).'.';
        }
        $rej = array_values(array_filter(array_map(fn ($m) => $m['rejected'] !== '' ? "{$m['material']} ({$m['rejected']}".($m['unit'] !== '' ? " {$m['unit']}" : '').')' : '', $materials)));
        if ($rej) {
            $out[] = 'Material rejected: '.implode(', ', $rej).'.';
        }
        $obs = count(array_filter($found, fn ($r) => $this->isObservation($r['d']['safety'])));
        if ($obs) {
            $out[] = "{$obs} safety observation".($obs > 1 ? 's' : '').' this week.';
        }
        $inc = count(array_filter($found, fn ($r) => ! $this->isNil($r['d']['incident'])));
        if ($inc) {
            $out[] = "{$inc} incident".($inc > 1 ? 's' : '').' logged.';
        }

        return array_map(fn ($s) => mb_strimwidth($s, 0, 300, '…'), $out);
    }

    /** Issues: delayed work lines, rejected materials, safety observations and incidents, each with the day raised */
    private function issues(array $found): array
    {
        $out = [];
        $seen = [];
        $add = function (string $issue, string $date, string $with, array $impact) use (&$out, &$seen): void {
            $k = mb_strtolower($issue);
            if ($issue === '' || isset($seen[$k]) || count($out) >= 12) {
                return;
            }
            $seen[$k] = true;
            $out[] = ['issue' => mb_strimwidth($issue, 0, 400, '…'), 'raised' => $date, 'pending_with' => $with, 'impact' => $impact, 'needed_by' => '', 'status' => 'open'];
        };
        foreach ($found as $r) {
            foreach ($r['d']['work'] as $w) {
                if ($w['status'] === 'delayed') {
                    $what = implode(' – ', array_filter([trim($w['package']), trim($w['activity'])], fn ($s) => $s !== ''));
                    $add("Delay: {$what}", $r['report_date'], 'Contractor', ['Time']);
                }
            }
            foreach ($r['d']['materials'] as $m) {
                if ($m['cond'] === 'rejected' && trim($m['material']) !== '') {
                    $qty = trim($m['qty']) !== '' ? ' ('.trim($m['qty']).(trim($m['unit']) !== '' ? ' '.trim($m['unit']) : '').')' : '';
                    $add('Material rejected: '.trim($m['material']).$qty, $r['report_date'], 'Contractor', ['Quality']);
                }
            }
            if ($this->isObservation($r['d']['safety'])) {
                $add('Safety: '.trim($r['d']['safety']), $r['report_date'], 'Contractor', []);
            }
            if (! $this->isNil($r['d']['incident'])) {
                $add('Incident: '.trim($r['d']['incident']), $r['report_date'], 'Contractor', []);
            }
        }

        return $out;
    }

    /** Look-ahead: activities of the latest schedule update (approved first) planned in the next 7 days and not finished */
    private function lookAhead(PmcProject $project, string $weekEnd): array
    {
        $sched = PmcScheduleUpdate::query()->where('project_id', $project->id)->whereDate('data_date', '<=', Carbon::parse($weekEnd)->addDays(7)->toDateString())
            ->orderByRaw("status = 'approved' desc")->orderByDesc('data_date')->orderByDesc('id')->first(['id', 'data']);
        $acts = is_array($sched?->data['activities'] ?? null) ? $sched->data['activities'] : [];
        $from = Carbon::parse($weekEnd)->addDay()->toDateString();
        $to = Carbon::parse($weekEnd)->addDays(7)->toDateString();
        $out = [];
        $group = '';
        foreach ($acts as $a) {
            if (! is_array($a)) {
                continue;
            }
            $name = trim((string) ($a['name'] ?? ''));
            if (! empty($a['group'])) {
                $group = $name;

                continue;
            }
            $bs = (string) ($a['b_start'] ?? '');
            $bf = (string) ($a['b_finish'] ?? '');
            $done = trim((string) ($a['a_finish'] ?? '')) !== '' || $this->num((string) ($a['pct'] ?? '')) >= 100;
            if ($name === '' || $done || $bs === '' || $bs > $to || ($bf !== '' && $bf < $from)) {
                continue;
            }
            $remarks = (string) ($a['remarks'] ?? '');
            $out[] = [
                'activity' => mb_strimwidth($name, 0, 200, '…'), 'package' => $group, 'contractor' => trim((string) ($a['responsible'] ?? '')),
                'target' => '', 'hold' => preg_match('/\b(hold|inspection|pour card|checklist)\b/i', $remarks) ? 'yes' : '', 'resources' => '',
            ];
            if (count($out) >= 12) {
                break;
            }
        }

        return $out;
    }

    // ------------------------------------------------------------------ helpers

    /** One DPR's data with every part there (as the page's normalizeData, for what the weekly report reads) */
    private function dpr(array $d): array
    {
        $s = fn ($v) => is_scalar($v) ? (string) $v : '';
        $rows = fn ($v) => array_values(array_filter(is_array($v) ? $v : [], 'is_array'));
        $legacy = ! array_filter((array) ($d['man_cols'] ?? [])) && array_filter($rows($d['manpower'] ?? []), fn ($m) => array_key_exists('civil', $m));
        $cols = $legacy ? [self::CIVIL_ROAD, 'PEB', 'Others'] : array_values(array_map($s, array_filter((array) ($d['man_cols'] ?? []), fn ($c) => $s($c) !== '')));

        return [
            'weather' => array_map($s, array_filter((array) ($d['weather'] ?? []), 'is_scalar')),
            'temp_min' => $s($d['temp_min'] ?? ''), 'temp_max' => $s($d['temp_max'] ?? ''),
            'work_start' => $s($d['work_start'] ?? ''), 'work_end' => $s($d['work_end'] ?? ''),
            'safety' => $s($d['safety'] ?? ''), 'incident' => $s($d['incident'] ?? ''), 'contractor' => $s($d['contractor'] ?? ''),
            'team' => array_map(fn ($t) => ['position' => $s($t['position'] ?? ''), 'name' => $s($t['name'] ?? ''), 'status' => $s($t['status'] ?? ''), 'remarks' => $s($t['remarks'] ?? '')], $rows($d['team'] ?? [])),
            'work' => array_map(fn ($w) => ['package' => $s($w['package'] ?? ''), 'activity' => $s($w['activity'] ?? ''), 'location' => $s($w['location'] ?? ''), 'qty' => $s($w['qty'] ?? ''), 'unit' => $s($w['unit'] ?? ''), 'status' => $s($w['status'] ?? '')], $rows($d['work'] ?? [])),
            'man_cols' => $cols,
            'manpower' => array_map(fn ($m) => ['cat' => $s($m['cat'] ?? ''), 'n' => $legacy ? [$s($m['civil'] ?? ''), $s($m['peb'] ?? ''), $s($m['others'] ?? '')] : array_map($s, (array) ($m['n'] ?? []))], $rows($d['manpower'] ?? [])),
            'machinery' => array_map(fn ($m) => ['name' => $s($m['name'] ?? ''), 'nos' => $s($m['nos'] ?? ''), 'hours' => $s($m['hours'] ?? '')], $rows($d['machinery'] ?? [])),
            'materials' => array_map(fn ($m) => ['material' => $s($m['material'] ?? ''), 'qty' => $s($m['qty'] ?? ''), 'unit' => $s($m['unit'] ?? ''), 'by' => $s($m['by'] ?? ''), 'cond' => $s($m['cond'] ?? '')], $rows($d['materials'] ?? [])),
            'photos' => array_map(fn ($p) => ['file' => $s($p['file'] ?? ''), 'location' => $s($p['location'] ?? ''), 'activity' => $s($p['activity'] ?? '')], $rows($d['photos'] ?? [])),
        ];
    }

    /** A part without its empty lines, in a form to compare (photos by file) */
    private function solid(string $part, $value): array
    {
        $list = is_array($value) ? array_values($value) : [];
        if ($part === 'photos') {
            return array_values(array_filter(array_map(fn ($p) => is_array($p) ? ($p['report_id'] ?? '').'/'.($p['file'] ?? '') : '', $list), fn ($k) => ! str_ends_with($k, '/')));
        }
        if ($part === 'achievements' || $part === 'concerns') {
            return array_values(array_filter(array_map(fn ($v) => trim(is_scalar($v) ? (string) $v : ''), $list), fn ($v) => $v !== ''));
        }
        $out = [];
        foreach ($list as $row) {
            if (! is_array($row)) {
                continue;
            }
            $flat = [];
            ksort($row);
            foreach ($row as $k => $v) {
                $flat[$k] = is_array($v) ? implode(',', array_map('strval', $v)) : trim((string) $v);
            }
            $content = $flat;
            unset($content['status']);
            if (implode('', $content) !== '') {
                $out[] = $flat;
            }
        }

        return $out;
    }

    /** The 4 photo places are always there; lists start with no empty lines */
    private function padPart(string $part, array $list): array
    {
        while ($part === 'photos' && count($list) < 4) {
            $list[] = ['file' => '', 'report_id' => null, 'date' => '', 'location' => '', 'activity' => ''];
        }

        return $list;
    }

    /**
     * Pour cards of a project (approved to pour, poured or closed) for a period and up to its end: signed cards, concrete
     * poured (cum), cube sets cast, cube results pass / fail. By the pour date. Null when the project has none yet.
     *
     * @return array{period: array, cum: array}|null
     */
    public static function pourCounts(int $projectId, string $from, string $to): ?array
    {
        $cards = PmcPourCard::query()->where('project_id', $projectId)->whereIn('status', PmcPourCard::SIGNED)
            ->whereDate('pour_date', '<=', $to)->get(['id', 'status', 'pour_date', 'data']);
        if ($cards->isEmpty()) {
            return null;
        }
        $count = function ($list): array {
            $poured = $list->filter(fn (PmcPourCard $c) => in_array($c->status, ['poured', 'closed'], true));
            $pass = 0;
            $fail = 0;
            foreach ($poured as $c) {
                [$p, $f] = $c->cubeResults();
                $pass += $p;
                $fail += $f;
            }

            return [
                'signed' => $list->count(), 'poured' => round($poured->sum(fn (PmcPourCard $c) => $c->pouredQty()), 2),
                'sets' => $poured->sum(fn (PmcPourCard $c) => $c->cubeSets()), 'pass' => $pass, 'fail' => $fail,
            ];
        };

        return [
            'period' => $count($cards->filter(fn (PmcPourCard $c) => $c->pour_date && $c->pour_date->toDateString() >= $from)),
            'cum' => $count($cards),
        ];
    }

    /** Section 08 with the pour card lines filled (the other lines as typed) */
    private function qc(array $cur, ?array $pours): array
    {
        $rows = array_map(function ($item, $i) use ($cur) {
            $q = is_array($cur[$i] ?? null) ? $cur[$i] : [];

            return ['item' => $item, 'week' => (string) ($q['week'] ?? ''), 'cum' => (string) ($q['cum'] ?? '')];
        }, self::QC_ITEMS, array_keys(self::QC_ITEMS));
        if (! $pours) {
            return $rows;
        }
        $n = fn ($v) => $v == (int) $v ? (string) (int) $v : (string) $v;
        foreach (['week' => 'period', 'cum' => 'cum'] as $col => $part) {
            $c = $pours[$part];
            $rows[1][$col] = (string) $c['signed'];
            $rows[2][$col] = $n($c['poured']);
            $rows[3][$col] = (string) $c['sets'];
            $rows[4][$col] = $c['pass'] || $c['fail'] ? "{$c['pass']} / {$c['fail']}" : '';
        }

        return $rows;
    }

    private function emptyDay(): array
    {
        return ['dpr_no' => '', 'weather' => '', 'temp' => '', 'work' => '', 'hours' => '', 'safety' => '', 'incident' => ''];
    }

    private function find(array $list, callable $match): ?int
    {
        foreach ($list as $i => $x) {
            if ($match($x)) {
                return $i;
            }
        }

        return null;
    }

    /** Civil & Road (older DPRs), Civil, Road, PEB, Others in that order, then the added ones; no repeats, at most 6 */
    private function orderCols(array $list): array
    {
        $k = fn ($c) => mb_strtolower(trim((string) $c));
        $keys = array_map($k, $list);
        $fixed = array_values(array_filter([self::CIVIL_ROAD, ...self::MAN_COLUMNS], fn ($m) => in_array($k($m), $keys, true)));
        $fixedKeys = array_map($k, [self::CIVIL_ROAD, ...self::MAN_COLUMNS]);
        $added = [];
        foreach ($list as $c) {
            $c = trim((string) $c);
            if ($c !== '' && ! in_array($k($c), $fixedKeys, true) && ! in_array($k($c), array_map($k, $added), true)) {
                $added[] = $c;
            }
        }

        return array_slice([...$fixed, ...$added], 0, 6);
    }

    private function workHours(string $start, string $end): string
    {
        $m = function (string $t): ?int {
            if (! preg_match('/^(\d{1,2}):(\d{2})/', $t, $x)) {
                return null;
            }

            return (int) $x[1] * 60 + (int) $x[2];
        };
        $a = $m($start);
        $b = $m($end);
        if ($a === null || $b === null) {
            return '';
        }
        $mins = ($b - $a + 1440) % 1440;

        return $mins ? intdiv($mins, 60).' h'.($mins % 60 ? ' '.($mins % 60).' min' : '') : '';
    }

    private function isNil(string $incident): bool
    {
        return trim($incident) === '' || preg_match('/^nil/i', trim($incident)) === 1;
    }

    private function isObservation(string $safety): bool
    {
        return trim($safety) !== '' && preg_match('/^all safe/i', trim($safety)) !== 1;
    }

    private function key(string $a, string $b): string
    {
        return mb_strtolower(trim($a)).'|'.mb_strtolower(trim($b));
    }

    private function num($v): float
    {
        return $this->number($v) ?? 0.0;
    }

    private function number($v): ?float
    {
        $s = str_replace(',', '', trim((string) $v));

        return $s !== '' && is_numeric($s) ? (float) $s : null;
    }

    private function round(float $n): string
    {
        $r = round($n, 3);

        return $r == (int) $r ? (string) (int) $r : rtrim(rtrim(number_format($r, 3, '.', ''), '0'), '.');
    }

    /** A column total, blank when nothing is written in it */
    private function total(array $values): string
    {
        $values = array_map(fn ($v) => (string) $v, $values);
        if (! array_filter($values, fn ($v) => trim($v) !== '')) {
            return '';
        }
        $t = round(array_sum(array_map(fn ($v) => $this->num($v), $values)), 2);

        return $t == (int) $t ? (string) (int) $t : (string) $t;
    }
}
