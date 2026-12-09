<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Attendance;
use App\Models\Notification;
use App\Models\User;
use App\Services\WorkCalendar;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * A check in without location (GPS off or not working), or at a site / client visit away from the office, waits for
 * an approver: a full admin or anyone allowed to
 * edit attendance. Until then the day shows "Waiting" and the person cannot be given work. Turned down, the
 * check in is closed and does not count; the person checks in again.
 */
class CheckinApprovalController extends Controller
{
    /** The check ins of a day (default today) waiting for approval or decided (no location / site visit), waiting first */
    public function index(Request $request): JsonResponse
    {
        $this->approver($request);
        $request->validate(['date' => ['nullable', 'date_format:Y-m-d']]);
        $date = $request->query('date') ?: WorkCalendar::today();
        $rows = Attendance::query()->with(['user', 'approver'])->where('date', $date)->whereNotNull('approval')
            ->orderByRaw("approval = 'pending' desc")->orderByDesc('id')->get();

        return response()->json(['data' => $rows->map(fn (Attendance $a) => $this->present($a))->values()]);
    }

    public function decide(Request $request, Attendance $attendance): JsonResponse
    {
        $by = $this->approver($request);
        abort_if($attendance->user_id === $by->id && ! $by->isFullAdmin(), 403, 'Someone else approves your own check in.');
        $v = $request->validate(['approve' => ['required', 'boolean'], 'remark' => ['nullable', 'string', 'max:500']]);
        $approve = (bool) $v['approve'];
        $remark = trim((string) ($v['remark'] ?? '')) ?: null;
        abort_if(! $approve && $remark === null, 422, 'Write why it is turned down.');

        $done = Attendance::query()->whereKey($attendance->id)->where('approval', 'pending')->update([
            'approval' => $approve ? 'approved' : 'rejected', 'approved_by' => $by->id, 'approved_at' => now(),
            'approval_remark' => $remark, 'updated_at' => now(),
        ]);
        abort_unless($done, 422, 'This check in was already decided.');
        $attendance->refresh();
        // Turned down: close it so the person can check in again
        if (! $approve && $attendance->check_out_at === null) {
            $attendance->forceFill(['check_out_at' => now(), 'auto_closed' => true])->save();
        }
        // Approved without location (not a site visit): today's repeating tasks are given now
        if ($approve && $attendance->in_lat === null && $attendance->user) {
            try {
                app(\App\Services\TaskRepeater::class)->forUser($attendance->user, $attendance->date->toDateString());
            } catch (\Throwable $e) {
                report($e);
            }
        }

        Notification::create([
            'user_id' => $attendance->user_id, 'type' => 'attendance',
            'title' => $approve ? 'Check in approved' : 'Check in not approved',
            'message' => mb_strimwidth($approve
                ? "{$by->name} approved your check in.".($remark ? " · {$remark}" : '')
                : ($attendance->in_lat !== null ? "{$by->name}: {$remark}. The site visit does not count." : "{$by->name}: {$remark}. Turn on the location and check in again."), 0, 400, '…'),
            'data' => ['attendance_id' => $attendance->id], 'created_at' => now(),
        ]);

        return response()->json(['data' => $this->present($attendance->load(['user', 'approver']))]);
    }

    private function present(Attendance $a): array
    {
        return [
            'id' => $a->id, 'user_id' => $a->user_id, 'user_name' => $a->user?->name, 'date' => $a->date?->format('Y-m-d'),
            'check_in_at' => $a->check_in_at?->toIso8601String(), 'note' => $a->in_note,
            // With a location it was a site / client visit away from the office
            'site' => $a->in_lat !== null, 'lat' => $a->in_lat, 'lng' => $a->in_lng,
            'status' => $a->approval, 'remark' => $a->approval_remark,
            'decided_by' => $a->approver?->name, 'decided_at' => $a->approved_at?->toIso8601String(),
        ];
    }

    private function approver(Request $request): User
    {
        $user = $request->user();
        abort_unless($user instanceof User, 401);
        abort_unless($user->canEditAttendance(), 403, 'Only an attendance approver can decide this.');

        return $user;
    }
}
