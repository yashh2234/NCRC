<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\LeaveType;
use App\Models\User;
use App\Services\AttendanceEditor;
use App\Services\Payroll;
use App\Services\WorkCalendar;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

/** Edit Attendance (full admins and users given "Attendance"): the month's day codes, and changing a day. */
class AttendanceEditController extends Controller
{
    public function __construct(private AttendanceEditor $editor, private Payroll $payroll) {}

    /** Everyone's day codes of a month, without any money */
    public function month(Request $request): JsonResponse
    {
        $by = $this->editor($request);
        $v = $request->validate(['month' => ['required', 'date_format:Y-m']]);
        $sheet = $this->payroll->month($v['month']);
        $users = collect($sheet['users'])->map(fn (array $u) => [
            'user_id' => $u['user_id'], 'name' => $u['name'], 'days' => $u['days'], 'count' => $u['count'], 'pay_days' => $u['pay_days'], 'pmc' => $u['pmc'],
            'self' => $u['user_id'] === $by->id,
        ])->values();

        return response()->json(['data' => [
            'month' => $sheet['month'],
            'days_in_month' => $sheet['days_in_month'],
            'users' => $users,
            'can_edit' => substr(WorkCalendar::today(), 0, 7) <= $v['month'] || $by->isSuperAdmin(),
            'leave_types' => LeaveType::query()->where('active', true)->orderBy('sort_order')->get(['id', 'name', 'code']),
        ]]);
    }

    public function history(Request $request, User $user): JsonResponse
    {
        $this->editor($request);
        $v = $request->validate(['month' => ['required', 'date_format:Y-m']]);
        $first = Carbon::parse("{$v['month']}-01");

        return response()->json(['data' => $this->editor->history($user->id, $first->toDateString(), $first->copy()->endOfMonth()->toDateString())]);
    }

    public function mark(Request $request, User $user): JsonResponse
    {
        $by = $this->editor($request);
        $v = $request->validate([
            'date' => ['required', 'date_format:Y-m-d'],
            'code' => ['nullable', 'in:'.implode(',', AttendanceEditor::CODES)],
            'reason' => ['required', 'string', 'max:480'],
        ], ['reason.required' => 'Write why this day is changed.']);
        $this->editor->mark($by, $user, $v['date'], $v['code'] ?? null, trim($v['reason']));

        return response()->json(['message' => 'Saved.']);
    }

    public function times(Request $request, User $user): JsonResponse
    {
        $by = $this->editor($request);
        $v = $request->validate([
            'date' => ['required', 'date_format:Y-m-d'],
            'check_in' => ['required', 'date_format:H:i'],
            'check_out' => ['nullable', 'date_format:H:i'],
            'reason' => ['required', 'string', 'max:400'],
        ], ['reason.required' => 'Write why the times are changed.']);
        $this->editor->times($by, $user, $v['date'], $v['check_in'], $v['check_out'] ?? null, trim($v['reason']));

        return response()->json(['message' => 'Saved.']);
    }

    public function leave(Request $request, User $user): JsonResponse
    {
        $by = $this->editor($request);
        $v = $request->validate([
            'leave_type_id' => ['required', 'integer'],
            'from_date' => ['required', 'date_format:Y-m-d'],
            'to_date' => ['required', 'date_format:Y-m-d'],
            'half' => ['nullable', 'in:first,second'],
            'reason' => ['required', 'string', 'max:400'],
        ], ['reason.required' => 'Write why this leave is added.']);
        $this->editor->leave($by, $user, (int) $v['leave_type_id'], $v['from_date'], $v['to_date'], $v['half'] ?? null, trim($v['reason']));

        return response()->json(['message' => 'Saved.'], 201);
    }

    private function editor(Request $request): User
    {
        $user = $request->user();
        abort_unless($user instanceof User && $user->canEditAttendance(), 403, 'You cannot change attendance.');

        return $user;
    }
}
