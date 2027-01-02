<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Equipment;
use App\Models\EquipmentCalibration;
use App\Models\EquipmentLog;
use App\Models\User;
use App\Services\WorkCalendar;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * Equipment register (instruments with their calibration), the log sheet of each instrument
 * (who used it, when, for which test) and its calibration / maintenance history (those two are no longer on
 * the page), with the day it went out of the office and the day it came back in.
 */
class EquipmentController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $today = WorkCalendar::today();
        $soon = Carbon::parse($today)->addDays(30)->toDateString();

        $list = Equipment::query()
            ->withCount('logs')
            ->withMax('logs', 'log_date')
            ->when($request->filled('status'), fn ($q) => $q->where('status', $request->query('status')))
            ->when($request->query('due') === 'overdue', fn ($q) => $q->whereNotNull('calibration_due_date')->where('calibration_due_date', '<', $today))
            ->when($request->query('due') === 'soon', fn ($q) => $q->whereBetween('calibration_due_date', [$today, $soon]))
            ->orderByDesc('id')
            ->get();

        return response()->json([
            'data' => $list->map(fn (Equipment $e) => $this->present($e, $today)),
            'today' => $today,
            'people' => User::query()->staff()->where('is_active', true)->get()->map(fn (User $u) => ['id' => $u->id, 'name' => $u->name])->sortBy('name')->values(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);
        $data['created_by'] = $request->user()?->id;
        $data['status'] = $data['status'] ?? 'working';
        $data['code'] = trim((string) ($data['code'] ?? '')) ?: self::nextCode();
        $equipment = Equipment::query()->create($data);

        return response()->json(['data' => $this->present($equipment->loadCount('logs'), WorkCalendar::today())], 201);
    }

    public function update(Request $request, Equipment $equipment): JsonResponse
    {
        $data = $this->validated($request, $equipment);
        // Status is no longer asked on the page: keep what it has
        if (($data['status'] ?? null) === null) {
            unset($data['status']);
        }
        $equipment->update($data);

        return response()->json(['data' => $this->present($equipment->fresh()->loadCount('logs'), WorkCalendar::today())]);
    }

    public function destroy(Equipment $equipment): JsonResponse
    {
        DB::transaction(function () use ($equipment): void {
            $equipment->logs()->delete();
            $equipment->calibrations()->delete();
            $equipment->delete();
        });

        return response()->json(['message' => 'Deleted']);
    }

    // ── Log sheet ──

    public function logs(Request $request, Equipment $equipment): JsonResponse
    {
        $v = $request->validate(['from' => ['nullable', 'date'], 'to' => ['nullable', 'date']]);
        $logs = $equipment->logs()
            ->when($v['from'] ?? null, fn ($q, $d) => $q->whereDate('log_date', '>=', $d))
            ->when($v['to'] ?? null, fn ($q, $d) => $q->whereDate('log_date', '<=', $d))
            ->orderBy('log_date')->orderBy('start_time')->orderBy('id')
            ->get();

        return response()->json(['data' => $logs->map(fn (EquipmentLog $l) => $this->presentLog($l))]);
    }

    public function addLog(Request $request, Equipment $equipment): JsonResponse
    {
        $data = $this->validatedLog($request);
        $data['equipment_id'] = $equipment->id;
        $data['created_by'] = $request->user()?->id;
        $log = EquipmentLog::query()->create($data);

        return response()->json(['data' => $this->presentLog($log)], 201);
    }

    public function updateLog(Request $request, EquipmentLog $log): JsonResponse
    {
        $log->update($this->validatedLog($request));

        return response()->json(['data' => $this->presentLog($log->fresh())]);
    }

    public function deleteLog(EquipmentLog $log): JsonResponse
    {
        $log->delete();

        return response()->json(['message' => 'Deleted']);
    }

    // ── Calibration / maintenance ──

    public function calibrations(Equipment $equipment): JsonResponse
    {
        return response()->json(['data' => $equipment->calibrations()->orderByDesc('done_on')->orderByDesc('id')->get()]);
    }

    public function addCalibration(Request $request, Equipment $equipment): JsonResponse
    {
        $v = $request->validate([
            'kind' => ['required', Rule::in(['calibration', 'maintenance', 'repair'])],
            'done_on' => ['required', 'date'],
            'next_due_on' => ['nullable', 'date', 'after:done_on'],
            'agency' => ['nullable', 'string', 'max:200'],
            'certificate_no' => ['nullable', 'string', 'max:120'],
            'result' => ['nullable', 'string', 'max:60'],
            'cost' => ['nullable', 'numeric', 'min:0'],
            'remarks' => ['nullable', 'string', 'max:500'],
        ], ['next_due_on.after' => 'The next due date must be after the date it was done.']);

        $row = DB::transaction(function () use ($v, $equipment, $request) {
            $row = $equipment->calibrations()->create($v + ['created_by' => $request->user()?->id]);
            // The latest calibration is the instrument's current one
            $last = optional($equipment->last_calibration_date)->format('Y-m-d');
            if ($v['kind'] === 'calibration' && (! $last || $v['done_on'] >= $last)) {
                $next = $v['next_due_on'] ?? ($equipment->calibration_frequency_months
                    ? Carbon::parse($v['done_on'])->addMonths($equipment->calibration_frequency_months)->subDay()->toDateString() : null);
                $equipment->update(array_filter([
                    'last_calibration_date' => $v['done_on'],
                    'calibration_due_date' => $next,
                    'calibration_agency' => $v['agency'] ?? null,
                    'certificate_no' => $v['certificate_no'] ?? null,
                ], fn ($x) => $x !== null) + ['due_reminded_on' => null]);
                if (! $row->next_due_on && $next) $row->update(['next_due_on' => $next]);
            }

            return $row;
        });

        return response()->json(['data' => $row->fresh()], 201);
    }

    public function deleteCalibration(EquipmentCalibration $calibration): JsonResponse
    {
        $calibration->delete();

        return response()->json(['message' => 'Deleted']);
    }

    // ── helpers ──

    private function validated(Request $request, ?Equipment $equipment = null): array
    {
        return $request->validate([
            'code' => ['nullable', 'string', 'max:60', Rule::unique('equipment', 'code')->ignore($equipment?->id)],
            'name' => ['required', 'string', 'max:200'],
            'qty' => ['required', 'integer', 'min:1', 'max:100000'],
            'agency_name' => ['nullable', 'string', 'max:200'],
            'mobile_no' => ['nullable', 'string', 'max:20'],
            'out_date' => ['nullable', 'date'],
            'in_date' => ['nullable', 'date'],
            'make' => ['nullable', 'string', 'max:120'],
            'model' => ['nullable', 'string', 'max:120'],
            'serial_no' => ['nullable', 'string', 'max:120'],
            'range_capacity' => ['nullable', 'string', 'max:120'],
            'least_count' => ['nullable', 'string', 'max:60'],
            'location' => ['nullable', 'string', 'max:150'],
            'purchase_date' => ['nullable', 'date'],
            'calibration_agency' => ['nullable', 'string', 'max:200'],
            'certificate_no' => ['nullable', 'string', 'max:120'],
            'last_calibration_date' => ['nullable', 'date'],
            'calibration_due_date' => ['nullable', 'date'],
            'calibration_frequency_months' => ['nullable', 'integer', 'min:1', 'max:120'],
            'status' => ['nullable', Rule::in(Equipment::STATUSES)],
            'remarks' => ['nullable', 'string', 'max:2000'],
        ], ['code.unique' => 'Another instrument already has this ID No.']);
    }

    /** The next ID No. after the highest of the latest series: NCS/EQ/002 -> NCS/EQ/003 (at least 3 digits) */
    private static function nextCode(): string
    {
        $codes = Equipment::query()->whereNotNull('code')->orderByDesc('id')->pluck('code')
            ->map(fn ($c) => preg_match('/^(.*?)(\d+)\s*$/', trim((string) $c), $m) ? $m : null)->filter()->values();
        if ($codes->isEmpty()) {
            return 'NCS/EQ/001';
        }
        $prefix = $codes[0][1];
        $same = $codes->filter(fn ($m) => $m[1] === $prefix);
        $digits = max(3, $same->map(fn ($m) => strlen($m[2]))->max());
        do {
            $code = $prefix . str_pad((string) ($same->map(fn ($m) => (int) $m[2])->max() + 1), $digits, '0', STR_PAD_LEFT);
            $same->push([null, $prefix, (string) ($same->map(fn ($m) => (int) $m[2])->max() + 1)]);
        } while (Equipment::query()->where('code', $code)->exists());

        return $code;
    }

    private function validatedLog(Request $request): array
    {
        $v = $request->validate([
            'log_date' => ['required', 'date'],
            'start_time' => ['nullable', 'date_format:H:i'],
            'end_time' => ['nullable', 'date_format:H:i'],
            'used_by' => ['nullable', 'integer', 'exists:users,id'],
            'used_by_name' => ['nullable', 'string', 'max:150'],
            'uid_no' => ['nullable', 'string', 'max:60'],
            'test_name' => ['nullable', 'string', 'max:200'],
            'condition_before' => ['nullable', Rule::in(['OK', 'Not OK'])],
            'condition_after' => ['nullable', Rule::in(['OK', 'Not OK'])],
            'remarks' => ['nullable', 'string', 'max:500'],
        ]);
        if (! empty($v['start_time']) && ! empty($v['end_time']) && $v['end_time'] < $v['start_time']) {
            abort(response()->json(['message' => 'The end time is before the start time.'], 422));
        }
        if (! empty($v['used_by'])) {
            $v['used_by_name'] = User::query()->find($v['used_by'])?->name ?? ($v['used_by_name'] ?? null);
        }

        return $v;
    }

    private function present(Equipment $e, string $today): array
    {
        $due = optional($e->calibration_due_date)->format('Y-m-d');
        $days = $due ? (int) Carbon::parse($today)->diffInDays(Carbon::parse($due), false) : null;

        return $e->toArray() + [
            'due_in_days' => $days,
            'due_state' => $due === null ? 'none' : ($days < 0 ? 'overdue' : ($days <= 30 ? 'soon' : 'ok')),
            'last_used' => $e->logs_max_log_date ? substr((string) $e->logs_max_log_date, 0, 10) : null,
        ];
    }

    private function presentLog(EquipmentLog $l): array
    {
        return [
            'id' => $l->id,
            'equipment_id' => $l->equipment_id,
            'log_date' => optional($l->log_date)->format('Y-m-d'),
            'start_time' => $l->start_time ? substr((string) $l->start_time, 0, 5) : null,
            'end_time' => $l->end_time ? substr((string) $l->end_time, 0, 5) : null,
            'used_by' => $l->used_by,
            'used_by_name' => $l->used_by_name,
            'uid_no' => $l->uid_no,
            'test_name' => $l->test_name,
            'condition_before' => $l->condition_before,
            'condition_after' => $l->condition_after,
            'remarks' => $l->remarks,
        ];
    }
}
