<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Notification;
use App\Models\PmcProject;
use App\Models\PmcReport;
use App\Models\PmcScheduleUpdate;
use App\Models\User;
use App\Services\XlsxReader;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

/**
 * PMC: Project Schedule (Project_Schedule Rev 3: baseline & progress). Each weekly update (status date) holds the whole
 * list; a new one starts from the last update. Actual start / finish and % complete of an activity can be filled from
 * the approved DPRs whose work lines picked it (actuals). The list can be read from an Excel in the same format.
 * Checked like the WPRs; approved updates are shown in the client portal.
 */
class PmcScheduleController extends Controller
{
    /** A project's updates, newest first, with the figures of the update log and the S-curve (without the schedules) */
    public function index(Request $request, PmcProject $pmcProject): JsonResponse
    {
        $this->allowed($request);
        $list = PmcScheduleUpdate::query()->where('project_id', $pmcProject->id)->orderByDesc('data_date')->limit(300)->get();
        $names = $this->names($list->flatMap(fn (PmcScheduleUpdate $r) => [$r->submitted_by, $r->approved_by, $r->created_by])->all());

        return response()->json(['data' => $list->map(fn (PmcScheduleUpdate $r) => $r->toApi($names, false) + ['log' => $this->log($r)])->values()]);
    }

    /** The activities of the project's latest update, for the DPR's work lines ("Schedule activity") */
    public function activities(Request $request, PmcProject $pmcProject): JsonResponse
    {
        $this->allowed($request);
        $last = PmcScheduleUpdate::query()->where('project_id', $pmcProject->id)->orderByDesc('data_date')->first();
        $out = [];
        foreach ((array) ((is_array($last?->data) ? $last->data : [])['activities'] ?? []) as $a) {
            if (is_array($a) && empty($a['group']) && trim((string) ($a['id'] ?? '')) !== '') {
                $out[] = ['id' => trim((string) $a['id']), 'name' => (string) ($a['name'] ?? '')];
            }
        }

        return response()->json(['data' => $out]);
    }

    /**
     * From the approved DPRs up to the status date: for each schedule activity picked on a work line, the first and last
     * day it was worked on, the latest % complete written on it and the first day it reached 100% (actual finish)
     */
    public function actuals(Request $request, PmcProject $pmcProject): JsonResponse
    {
        $this->allowed($request);
        $date = Carbon::parse($request->validate(['date' => ['required', 'date']])['date'])->toDateString();
        $acts = [];
        PmcReport::query()->where('project_id', $pmcProject->id)->where('status', 'approved')
            ->whereDate('report_date', '<=', $date)->select(['id', 'report_date', 'data'])
            ->chunkById(100, function ($chunk) use (&$acts): void {
                foreach ($chunk as $r) {
                    $day = $r->report_date?->format('Y-m-d');
                    foreach ((array) ($r->data['work'] ?? []) as $w) {
                        $id = is_array($w) ? trim((string) ($w['act'] ?? '')) : '';
                        if ($id === '' || ! $day) {
                            continue;
                        }
                        $a = $acts[$id] ?? ['first' => $day, 'last' => $day, 'days' => 0, 'pct' => null, 'pct_day' => '', 'done' => ''];
                        $a['first'] = min($a['first'], $day);
                        $a['last'] = max($a['last'], $day);
                        $a['days']++;
                        $p = $this->number($w['act_pct'] ?? null);
                        if ($p !== null) {
                            $p = max(0, min(100, $p));
                            if ($day >= $a['pct_day']) {
                                $a['pct'] = $p;
                                $a['pct_day'] = $day;
                            }
                            if ($p >= 100 && ($a['done'] === '' || $day < $a['done'])) {
                                $a['done'] = $day;
                            }
                        }
                        $acts[$id] = $a;
                    }
                }
            });
        foreach ($acts as $id => $a) {
            unset($acts[$id]['pct_day']);
        }

        return response()->json(['data' => ['date' => $date, 'activities' => (object) $acts]]);
    }

    /**
     * Reads a schedule Excel (Project_Schedule format: a header row with ID, ACTIVITY, RESPONSIBLE, PREDECESSOR,
     * BASELINE START / FINISH, ACTUAL START / FINISH, % COMPLETE, CRITICAL, REMARKS) into the activities; nothing is
     * saved. A row whose ID is a whole number is a group heading. Notes under it ("1. …") are returned too.
     */
    public function import(Request $request, PmcProject $pmcProject): JsonResponse
    {
        $this->allowed($request);
        $request->validate(['file' => ['required', 'file', 'max:10240']]);
        try {
            $rows = XlsxReader::firstSheetRows($request->file('file')->getRealPath());
        } catch (\Throwable $e) {
            return response()->json(['message' => 'Could not read the Excel file: '.$e->getMessage()], 422);
        }

        // The header row: the one with ID and ACTIVITY
        $cols = [];
        $headerRow = null;
        foreach (array_slice($rows, 0, 40, true) as $n => $cells) {
            $found = [];
            foreach ($cells as $col => $value) {
                $v = strtolower(trim(preg_replace('/\s+/', ' ', $value)));
                $key = match (true) {
                    $v === 'id' => 'id',
                    $v === 'activity' || str_starts_with($v, 'activity') => 'name',
                    str_starts_with($v, 'responsib') => 'responsible',
                    str_starts_with($v, 'predecessor') => 'pred',
                    str_contains($v, 'baseline') && str_contains($v, 'start') => 'b_start',
                    str_contains($v, 'baseline') && str_contains($v, 'finish') => 'b_finish',
                    str_contains($v, 'actual') && str_contains($v, 'start') => 'a_start',
                    str_contains($v, 'actual') && str_contains($v, 'finish') => 'a_finish',
                    str_contains($v, 'complete') => 'pct',
                    str_starts_with($v, 'critical') => 'critical',
                    str_starts_with($v, 'remark') => 'remarks',
                    default => null,
                };
                if ($key !== null && ! isset($found[$key])) {
                    $found[$key] = $col;
                }
            }
            if (isset($found['id'], $found['name'])) {
                $cols = $found;
                $headerRow = $n;
                break;
            }
        }
        if ($headerRow === null) {
            return response()->json(['message' => 'The Excel needs a header row with "ID" and "Activity" columns (as in Project_Schedule).'], 422);
        }

        $acts = [];
        $notes = [];
        $inNotes = false;
        foreach ($rows as $n => $cells) {
            if ($n <= $headerRow) {
                continue;
            }
            $get = fn (string $k) => isset($cols[$k]) ? trim((string) ($cells[$cols[$k]] ?? '')) : '';
            $id = $get('id');
            $name = $get('name');
            $first = trim((string) (reset($cells) ?: ''));
            if (strcasecmp($id, 'notes') === 0 || strcasecmp($first, 'notes') === 0) {
                $inNotes = true;

                continue;
            }
            if ($inNotes) {
                if (preg_match('/^\d+\.\s*(.+)$/s', $first, $m)) {
                    $notes[] = trim($m[1]);
                }

                continue;
            }
            if ($name === '' || $id === '' || preg_match('/^(prepared|reviewed|name|revision)/i', $name)) {
                continue;
            }
            // Excel keeps 1.10 as the number 1.1: the IDs are written as text in the Project_Schedule file
            $group = (bool) preg_match('/^\d+$/', $id);
            $pct = $this->number($get('pct'));
            $acts[] = [
                'id' => $id, 'group' => $group, 'name' => $name,
                'responsible' => $group ? '' : $get('responsible'),
                'pred' => $group ? '' : $get('pred'),
                'b_start' => $group ? '' : $this->excelDate($get('b_start')),
                'b_finish' => $group ? '' : $this->excelDate($get('b_finish')),
                'a_start' => $group ? '' : $this->excelDate($get('a_start')),
                'a_finish' => $group ? '' : $this->excelDate($get('a_finish')),
                // 0.45 in the cell (shown 45%) or 45 typed
                'pct' => $group || $pct === null ? '' : (string) round($pct <= 1 && ! str_contains($get('pct'), '%') ? $pct * 100 : $pct, 1),
                'critical' => ! $group && in_array(strtolower($get('critical')), ['y', 'yes', 'true', '1'], true),
                'remarks' => $group ? '' : $get('remarks'),
            ];
            if (count($acts) >= 600) {
                break;
            }
        }
        if (! $acts) {
            return response()->json(['message' => 'No activities were found under the header row of the Excel.'], 422);
        }

        return response()->json(['data' => ['activities' => $acts, 'notes' => $notes]]);
    }

    /** An Excel date (a day number such as 46362, or text 15-12-2026 / 2026-12-15) as YYYY-MM-DD; '' when it is not a date */
    private function excelDate(string $v): string
    {
        $v = trim($v);
        if ($v === '') {
            return '';
        }
        if (is_numeric($v) && (float) $v > 20000 && (float) $v < 80000) {
            return Carbon::create(1899, 12, 30)->addDays((int) floor((float) $v))->toDateString();
        }
        foreach (['Y-m-d', 'd-m-Y', 'd/m/Y', 'd.m.Y', 'd-M-Y', 'd-M-y', 'd/m/y'] as $f) {
            try {
                $d = Carbon::createFromFormat('!'.$f, $v);
                if ($d && $d->format($f) === $v) {
                    return $d->toDateString();
                }
            } catch (\Throwable) {
            }
        }

        return '';
    }

    public function show(Request $request, PmcScheduleUpdate $pmcScheduleUpdate): JsonResponse
    {
        $this->allowed($request);

        return response()->json(['data' => $this->full($pmcScheduleUpdate)]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $this->allowed($request);
        $values = $this->validated($request, null);
        $report = PmcScheduleUpdate::create($values + [
            'report_no' => $this->nextNo((int) $values['project_id']), 'status' => 'draft', 'created_by' => $user->id, 'updated_by' => $user->id,
        ]);

        return response()->json(['data' => $this->full($report)], 201);
    }

    public function update(Request $request, PmcScheduleUpdate $pmcScheduleUpdate): JsonResponse
    {
        $user = $this->allowed($request);
        $values = $this->validated($request, $pmcScheduleUpdate);
        unset($values['project_id']);
        if ($pmcScheduleUpdate->status === 'approved') {
            abort_unless($this->canCheck($user, $pmcScheduleUpdate->project), 403, 'This update is approved. Only those who check the reports can change it.');
            $values += ['status' => 'draft', 'approved_by' => null, 'approved_at' => null];
        }
        $pmcScheduleUpdate->update($values + ['updated_by' => $user->id]);

        return response()->json(['data' => $this->full($pmcScheduleUpdate)]);
    }

    public function destroy(Request $request, PmcScheduleUpdate $pmcScheduleUpdate): JsonResponse
    {
        $user = $this->allowed($request);
        abort_unless(
            $user->isFullAdmin() || ($pmcScheduleUpdate->status !== 'approved' && ($pmcScheduleUpdate->created_by === $user->id || $this->canCheck($user, $pmcScheduleUpdate->project))),
            403, 'You cannot delete this update.'
        );
        $pmcScheduleUpdate->delete();

        return response()->json(['message' => 'Update deleted']);
    }

    public function submit(Request $request, PmcScheduleUpdate $pmcScheduleUpdate): JsonResponse
    {
        $user = $this->allowed($request);
        abort_if($pmcScheduleUpdate->status === 'approved', 422, 'This update is already approved.');
        $preparer = $user->id;
        if ($this->canCheck($user, $pmcScheduleUpdate->project)) {
            $preparer = $pmcScheduleUpdate->submitted_by ?: $pmcScheduleUpdate->created_by ?: $user->id;
        }
        $pmcScheduleUpdate->update([
            'status' => 'submitted', 'return_reason' => null, 'submitted_by' => $preparer,
            'submitted_at' => $preparer === $user->id || ! $pmcScheduleUpdate->submitted_at ? now() : $pmcScheduleUpdate->submitted_at, 'updated_by' => $user->id,
        ]);
        foreach ($pmcScheduleUpdate->project?->checkerIds() ?? [] as $to) {
            if ($to !== $user->id) {
                $this->notify($to, $pmcScheduleUpdate, 'Schedule update to check', "{$user->name} sent it for checking.");
            }
        }

        return response()->json(['data' => $this->full($pmcScheduleUpdate)]);
    }

    public function approve(Request $request, PmcScheduleUpdate $pmcScheduleUpdate): JsonResponse
    {
        $user = $this->allowed($request);
        abort_unless($this->canCheck($user, $pmcScheduleUpdate->project), 403, 'Only those who check this project\'s reports can approve it.');
        abort_unless($pmcScheduleUpdate->status === 'submitted', 422, 'Only an update sent for checking can be approved.');
        $pmcScheduleUpdate->update(['status' => 'approved', 'approved_by' => $user->id, 'approved_at' => now(), 'return_reason' => null]);
        $to = (int) ($pmcScheduleUpdate->submitted_by ?: $pmcScheduleUpdate->created_by);
        if ($to && $to !== $user->id) {
            $this->notify($to, $pmcScheduleUpdate, 'Schedule update approved', "Checked by {$user->name}.");
        }
        foreach ($pmcScheduleUpdate->project?->clientUserIds() ?? [] as $client) {
            $this->notify($client, $pmcScheduleUpdate, 'New project schedule update', 'Approved and ready to view.', 'client_schedule');
        }

        return response()->json(['data' => $this->full($pmcScheduleUpdate)]);
    }

    public function sendBack(Request $request, PmcScheduleUpdate $pmcScheduleUpdate): JsonResponse
    {
        $user = $this->allowed($request);
        abort_unless($this->canCheck($user, $pmcScheduleUpdate->project), 403, 'Only those who check this project\'s reports can send it back.');
        abort_unless($pmcScheduleUpdate->status === 'submitted', 422, 'Only an update sent for checking can be sent back.');
        $reason = trim((string) $request->validate(['reason' => ['required', 'string', 'max:1000']])['reason']);
        $pmcScheduleUpdate->update(['status' => 'returned', 'return_reason' => $reason]);
        $to = (int) ($pmcScheduleUpdate->submitted_by ?: $pmcScheduleUpdate->created_by);
        if ($to && $to !== $user->id) {
            $this->notify($to, $pmcScheduleUpdate, 'Schedule update sent back', "{$user->name}: {$reason}");
        }

        return response()->json(['data' => $this->full($pmcScheduleUpdate)]);
    }

    /** The update log's line of an update: its typed reason / recovery plan / sent to client, and the critical ones behind */
    public static function log(PmcScheduleUpdate $r): array
    {
        $log = (array) ((is_array($r->data) ? $r->data : [])['log'] ?? []);

        return [
            'behind' => (string) ($log['behind'] ?? ''), 'reason' => (string) ($log['reason'] ?? ''),
            'recovery' => (string) ($log['recovery'] ?? ''), 'sent_on' => (string) ($log['sent_on'] ?? ''),
            'remarks' => (string) ($log['remarks'] ?? ''),
        ];
    }

    private function full(PmcScheduleUpdate $report): array
    {
        $report->loadMissing('project');

        return $report->toApi($this->names([$report->submitted_by, $report->approved_by, $report->created_by]));
    }

    /** SU/001, SU/002 … numbered within the project */
    private function nextNo(int $projectId): string
    {
        $max = 0;
        PmcScheduleUpdate::query()->where('project_id', $projectId)->pluck('report_no')->each(function ($no) use (&$max): void {
            if (preg_match('/(\d+)\s*$/', (string) $no, $m) && (int) $m[1] > $max) {
                $max = (int) $m[1];
            }
        });

        return 'SU/'.str_pad((string) ($max + 1), 3, '0', STR_PAD_LEFT);
    }

    private function validated(Request $request, ?PmcScheduleUpdate $report): array
    {
        $values = $request->validate([
            'project_id' => [$report ? 'nullable' : 'required', 'integer', 'exists:pmc_projects,id'],
            'data_date' => ['required', 'date'],
            'planned_pct' => ['nullable', 'numeric', 'between:0,100'],
            'actual_pct' => ['nullable', 'numeric', 'between:0,100'],
            'data' => ['required', 'array'],
            'data.activities' => ['nullable', 'array', 'max:600'],
        ]);
        abort_if(strlen((string) json_encode($values['data'])) > 2_000_000, 422, 'The schedule is too large to save.');
        $values['data_date'] = Carbon::parse($values['data_date'])->toDateString();
        $projectId = $report?->project_id ?? (int) $values['project_id'];
        $taken = PmcScheduleUpdate::query()->where('project_id', $projectId)->whereDate('data_date', $values['data_date'])
            ->when($report, fn ($q) => $q->whereKeyNot($report->id))->value('report_no');
        abort_if($taken !== null, 422, "There is already an update with this status date ({$taken}). Open that one instead.");

        return $values;
    }

    private function number($v): ?float
    {
        $s = str_replace(',', '', trim((string) $v));

        return $s !== '' && is_numeric($s) ? (float) $s : null;
    }

    private function notify(int $userId, PmcScheduleUpdate $report, string $title, string $message, string $type = 'pmc_schedule'): void
    {
        $report->loadMissing('project');
        Notification::create([
            'user_id' => $userId, 'type' => $type, 'title' => $title,
            'message' => mb_strimwidth("{$report->report_no} · data date {$report->data_date?->format('d/m/Y')} · {$report->project?->short_name} · {$message}", 0, 400, '…'),
            'data' => ['schedule_id' => $report->id, 'project_id' => $report->project_id], 'created_at' => now(),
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
