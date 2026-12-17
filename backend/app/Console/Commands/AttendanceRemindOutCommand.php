<?php

namespace App\Console\Commands;

use App\Models\Attendance;
use App\Models\HrSetting;
use App\Models\Notification;
use App\Models\User;
use App\Services\WorkCalendar;
use Carbon\Carbon;
use Illuminate\Console\Command;

/**
 * From the office end time: people still checked in get one reminder to check out (in the app and on the phone).
 * Job role PMC is left out (no office hours). A day still open at night is closed by attendance:close as before.
 */
class AttendanceRemindOutCommand extends Command
{
    protected $signature = 'attendance:remind-out';

    protected $description = 'Remind people who are still checked in at the office end time to check out';

    public function handle(): int
    {
        $today = WorkCalendar::today();
        $end = Carbon::parse($today.' '.(HrSetting::values()['office_end'] ?? '19:00'), WorkCalendar::ZONE);
        if (now(WorkCalendar::ZONE)->lt($end)) {
            return self::SUCCESS;
        }
        $open = Attendance::query()->where('date', $today)->whereNull('check_out_at')
            ->where('no_timing', false)->where(fn ($q) => $q->whereNull('approval')->orWhere('approval', '!=', 'rejected'))
            ->pluck('user_id')->unique();
        if ($open->isEmpty()) {
            return self::SUCCESS;
        }
        // Once a day: those already reminded today are skipped
        $done = Notification::query()->where('type', 'attendance')->where('title', 'Check out reminder')
            ->where('created_at', '>=', Carbon::parse($today, WorkCalendar::ZONE)->utc())->whereIn('user_id', $open)->pluck('user_id');
        $sent = 0;
        foreach (User::query()->whereIn('id', $open->diff($done))->get() as $user) {
            if ($user->is_active === false || $user->isPmc()) {
                continue;
            }
            Notification::create([
                'user_id' => $user->id, 'type' => 'attendance', 'title' => 'Check out reminder',
                'message' => 'Office time is over and you are still checked in. Tap to check out.',
                'data' => ['punch' => true], 'created_at' => now(),
            ]);
            $sent++;
        }
        $this->info("Reminded: {$sent}");

        return self::SUCCESS;
    }
}
