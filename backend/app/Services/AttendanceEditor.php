<?php

namespace App\Services;

use App\Models\Attendance;
use App\Models\AttendanceCorrection;
use App\Models\AttendanceEdit;
use App\Models\AttendanceOverride;
use App\Models\LeaveRequest;
use App\Models\LeaveType;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Full admins and users given "Attendance" change other people's attendance: mark a day's salary code, put in
 * check in / check out times, or add a leave that is approved at once. Each change needs a reason, is kept in
 * attendance_edits and tells the user. A month that is over can be changed by the super admin only.
 */
class AttendanceEditor
{
    public const CODES = ['P', 'H', 'A', 'EL', 'WO', 'EH'];

    public function __construct(private AttendanceBook $book, private LeaveBook $leaves) {}

    /** Can $by change $user's attendance on these days? Aborts with the reason when not. */
    public function guard(User $by, User $user, string $from, ?string $to = null): void
    {
        abort_unless($by->canEditAttendance(), 403, 'You cannot change attendance.');
        abort_if($user->id === $by->id, 403, 'Nobody changes their own attendance. Ask for a correction instead.');
        abort_if($user->isSuperAdmin(), 422, 'Attendance is not kept for the super admin.');
        $month = substr(WorkCalendar::today(), 0, 7);
        abort_if(substr($from, 0, 7) < $month && ! $by->isSuperAdmin(), 403, 'This month is over. Only the super admin can change it now.');
        \App\Models\SalaryApproval::ensureOpen(substr($from, 0, 7), substr($to ?? $from, 0, 7));
    }

    /** Sets the salary code of a day; null puts it back to what the app works out */
    public function mark(User $by, User $user, string $date, ?string $code, string $reason): void
    {
        $this->guard($by, $user, $date);
        abort_if($date > WorkCalendar::today(), 422, 'This day has not come yet.');
        abort_if($code !== null && ! in_array($code, self::CODES, true), 422, 'Choose P, H, A, EL, WO or EH.');

        DB::transaction(function () use ($by, $user, $date, $code, $reason): void {
            $old = AttendanceOverride::query()->where('user_id', $user->id)->where('date', $date)->lockForUpdate()->first();
            abort_if($old?->code === $code, 422, $code === null ? 'This day is already worked out by the app.' : "This day is already marked {$code}.");
            if ($code === null) {
                $old->delete();
            } else {
                AttendanceOverride::query()->updateOrCreate(['user_id' => $user->id, 'date' => $date], ['code' => $code, 'reason' => $reason, 'created_by' => $by->id]);
            }
            $this->log($by, $user, $date, 'mark', $old ? "Marked {$old->code}" : 'Worked out by the app', $code ? "Marked {$code}" : 'Worked out by the app', $reason);
        });

        $this->tell($user, $by, $date, $code ? "marked {$code}" : 'marked as the app works it out', $reason);
    }

    /** Puts in the check in / check out times of a day (in place of what was recorded) */
    public function times(User $by, User $user, string $date, string $in, ?string $out, string $reason): void
    {
        $this->guard($by, $user, $date);
        $today = WorkCalendar::today();
        abort_if($date > $today, 422, 'This day has not come yet.');
        $at = fn (string $time) => Carbon::parse("{$date} {$time}", WorkCalendar::ZONE)->utc();
        $checkIn = $at($in);
        $checkOut = filled($out) ? $at($out) : null;
        // A past day without a check out is closed at the office end time (not counted as a forgotten check out)
        if ($checkOut === null && $date < $today) {
            $end = $at(app(WorkCalendar::class)->settings()['office_end'] ?? '19:00');
            $checkOut = $end->gt($checkIn) ? $end : $checkIn->copy()->addMinute();
        }
        if ($checkOut && $checkOut->lte($checkIn)) {
            // A shift that went past midnight
            $checkOut->addDay();
        }
        abort_if($checkIn->isFuture() || $checkOut?->isFuture(), 422, 'This time has not come yet.');

        $before = Attendance::query()->where('user_id', $user->id)->where('date', $date)->orderBy('check_in_at')->get();
        $clock = fn (?Carbon $t) => $t ? $t->copy()->setTimezone(WorkCalendar::ZONE)->format('H:i') : '…';
        $was = $before->isEmpty() ? 'No check in' : $before->map(fn (Attendance $a) => $clock($a->check_in_at).'–'.$clock($a->check_out_at))->implode(', ');

        DB::transaction(function () use ($by, $user, $date, $checkIn, $checkOut, $reason, $was, $clock): void {
            // A correction the user was still waiting on is settled by this
            AttendanceCorrection::query()->where('user_id', $user->id)->where('date', $date)->where('status', 'pending')
                ->update(['status' => 'rejected', 'decided_by' => $by->id, 'decided_at' => now(), 'remark' => 'Times put in by '.$by->name, 'updated_at' => now()]);
            $row = AttendanceCorrection::create([
                'user_id' => $user->id, 'date' => $date, 'check_in_at' => $checkIn, 'check_out_at' => $checkOut,
                'reason' => "{$reason} (put in by {$by->name})", 'status' => 'pending',
            ]);
            $this->book->decideCorrection($row, $by, true, $reason);
            $this->log($by, $user, $date, 'times', $was, $clock($checkIn).'–'.$clock($checkOut), $reason);
        });
    }

    /** Adds a leave for the user, approved at once (no balance check: the admin decides) */
    public function leave(User $by, User $user, int $typeId, string $from, string $to, ?string $half, string $reason): LeaveRequest
    {
        $this->guard($by, $user, $from, $to);
        abort_if($to < $from, 422, 'The last day is before the first.');
        abort_if($half && $from !== $to, 422, 'A half day leave is for one day only.');
        abort_if(substr($from, 0, 4) !== substr($to, 0, 4), 422, 'Add the days in each year separately.');
        $type = LeaveType::query()->where('active', true)->find($typeId);
        abort_if($type === null, 422, 'Choose a leave type.');
        abort_if($type->code === 'HD' && ! $half, 422, 'Choose the first or second half for a half day.');
        abort_if($type->code !== 'HD' && $half, 422, 'Choose Half day for half a day.');
        $days = $this->leaves->days($user->id, $from, $to, $half);
        abort_if($days <= 0, 422, 'All of these days are holidays or weekly offs.');

        $leave = DB::transaction(function () use ($by, $user, $type, $from, $to, $half, $days, $reason): LeaveRequest {
            User::query()->whereKey($user->id)->lockForUpdate()->first();
            $clash = LeaveRequest::query()->where('user_id', $user->id)->whereIn('status', ['pending', 'approved'])
                ->where('from_date', '<=', $to)->where('to_date', '>=', $from)->get()
                ->first(fn (LeaveRequest $r) => ! ($half && $r->half && $r->half !== $half));
            abort_if($clash !== null, 422, "{$user->name} already has a leave from {$clash?->from_date->format('d-m-Y')} to {$clash?->to_date->format('d-m-Y')} ({$clash?->status}).");
            // EL only while the month's 2 last
            app(Payroll::class)->assertElFits($user->id, $type, $from, $to, $half);

            $leave = LeaveRequest::create([
                'user_id' => $user->id, 'leave_type_id' => $type->id, 'from_date' => $from, 'to_date' => $to, 'half' => $half, 'days' => $days,
                'reason' => "{$reason} (added by {$by->name})", 'status' => 'approved', 'decided_by' => $by->id, 'decided_at' => now(), 'remark' => 'Added by '.$by->name,
            ]);
            $this->log($by, $user, $from, 'leave', null, $this->leaves->describe($leave->load('type')), $reason);

            return $leave;
        });

        $this->tell($user, $by, $from, 'leave added: '.$this->leaves->describe($leave), $reason);

        return $leave;
    }

    /** @return array<int, array<string, mixed>> the changes to one user's days in a range, newest first */
    public function history(int $userId, string $from, string $to): array
    {
        return AttendanceEdit::query()->with('creator')->where('user_id', $userId)->whereBetween('date', [$from, $to])->orderByDesc('id')->get()
            ->map(fn (AttendanceEdit $e) => [
                'date' => $e->date->toDateString(), 'kind' => $e->kind, 'before' => $e->before, 'after' => $e->after, 'reason' => $e->reason,
                'by' => $e->creator?->name, 'at' => $e->created_at?->toIso8601String(),
            ])->all();
    }

    private function log(User $by, User $user, string $date, string $kind, ?string $before, ?string $after, string $reason): void
    {
        AttendanceEdit::create([
            'user_id' => $user->id, 'date' => $date, 'kind' => $kind, 'before' => $before ? mb_strimwidth($before, 0, 300, '…') : null,
            'after' => $after ? mb_strimwidth($after, 0, 300, '…') : null, 'reason' => $reason, 'created_by' => $by->id,
        ]);
    }

    private function tell(User $user, User $by, string $date, string $what, string $reason): void
    {
        $this->book->notify($user->id, 'Attendance changed', Carbon::parse($date)->format('d-m-Y')." {$what} by {$by->name}: {$reason}");
    }
}
