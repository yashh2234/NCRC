<?php

namespace App\Console\Commands;

use App\Models\Meeting;
use App\Services\MeetingInvites;
use App\Services\WorkCalendar;
use Illuminate\Console\Command;
use Illuminate\Support\Carbon;

/** Meeting reminders to their people: from 17:00 the day before, and 15 minutes before a meeting with a time (each once) */
class MeetingRemindersCommand extends Command
{
    protected $signature = 'meetings:remind';

    protected $description = 'Remind people of tomorrow\'s meetings and of meetings starting in 15 minutes';

    private const DAY_BEFORE_AT = '17:00';

    private const SOON_MINUTES = 15;

    public function handle(): int
    {
        $now = Carbon::now(WorkCalendar::ZONE);

        // Starting in the next 15 minutes
        Meeting::query()->with(['attendees', 'creator'])->whereNull('cancelled_at')->where('all_day', false)->whereNull('soon_sent_at')
            ->where('starts_at', '>', now())->where('starts_at', '<=', now()->addMinutes(self::SOON_MINUTES))->get()
            ->each(function (Meeting $m): void {
                if (Meeting::query()->whereKey($m->id)->whereNull('soon_sent_at')->update(['soon_sent_at' => now()])) {
                    $mins = max(1, (int) ceil(now()->diffInMinutes($m->starts_at)));
                    MeetingInvites::notify($m, $m->peopleIds(), null, "In {$mins} min: {$m->title}",
                        MeetingInvites::line($m).($m->meet_link ? ' · Join: '.$m->meet_link : ''));
                }
            });

        // Tomorrow's, from 17:00 (Indian time)
        if ($now->format('H:i') >= self::DAY_BEFORE_AT) {
            $from = $now->copy()->addDay()->startOfDay()->utc();
            $to = $now->copy()->addDays(2)->startOfDay()->utc();
            Meeting::query()->with(['attendees', 'creator'])->whereNull('cancelled_at')->whereNull('day_before_sent_at')
                ->where('starts_at', '>=', $from)->where('starts_at', '<', $to)->get()
                ->each(function (Meeting $m): void {
                    if (Meeting::query()->whereKey($m->id)->whereNull('day_before_sent_at')->update(['day_before_sent_at' => now()])) {
                        MeetingInvites::notify($m, $m->peopleIds(), null, ($m->kind === 'visit' ? 'Visit tomorrow: ' : 'Tomorrow: ').$m->title);
                    }
                });
        }

        return self::SUCCESS;
    }
}
