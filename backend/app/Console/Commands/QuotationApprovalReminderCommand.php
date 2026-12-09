<?php

namespace App\Console\Commands;

use App\Models\Quotation;
use App\Services\QuotationApproval;
use App\Services\WorkCalendar;
use Illuminate\Console\Command;
use Illuminate\Support\Carbon;

/**
 * A quotation waiting for approval: every approver is reminded after 2 office hours with no approve or send-back,
 * then again every 2 office hours until someone acts. Office hours = HR settings' office start to end on working
 * days (no weekly off, no holiday), so the clock stops at night and on days off.
 */
class QuotationApprovalReminderCommand extends Command
{
    protected $signature = 'quotations:remind';

    protected $description = 'Remind approvers of quotations waiting 2 office hours or more';

    /** Office minutes between reminders */
    private const EVERY = 120;

    private string $start;

    private string $end;

    /** @var array<string, string> holidays from the oldest waiting quotation to today */
    private array $holidays = [];

    public function handle(WorkCalendar $calendar, QuotationApproval $approval): int
    {
        $settings = $calendar->settings();
        $this->start = (string) ($settings['office_start'] ?? '10:00');
        $this->end = (string) ($settings['office_end'] ?? '19:00');

        // Only during office hours: outside them no clock runs, so no reminder can fall due
        $now = now(WorkCalendar::ZONE);
        if ($now->format('H:i') < $this->start || $now->format('H:i') > $this->end || ! $this->workingDay($calendar, $now->toDateString())) {
            return self::SUCCESS;
        }

        $waiting = Quotation::query()->with('approvalRequester')->where('approval', 'pending')->whereNotNull('approval_requested_at')
            ->orderBy('approval_requested_at')->limit(50)->get();
        if ($waiting->isEmpty()) {
            return self::SUCCESS;
        }
        $this->holidays = $calendar->holidays($waiting->first()->approval_requested_at->copy()->setTimezone(WorkCalendar::ZONE)->toDateString(), $now->toDateString());

        $approvers = null;
        foreach ($waiting as $q) {
            $since = $q->approval_reminded_at ?? $q->approval_requested_at;
            if ($this->officeMinutes($calendar, $since, $now) < self::EVERY) {
                continue;
            }
            // Mark first, so two runs at once remind only once
            $taken = Quotation::query()->whereKey($q->id)->where('approval', 'pending')
                ->where(fn ($w) => $q->approval_reminded_at ? $w->where('approval_reminded_at', $q->approval_reminded_at) : $w->whereNull('approval_reminded_at'))
                ->update(['approval_reminded_at' => now()]);
            if ($taken !== 1) {
                continue;
            }
            $hours = intdiv($this->officeMinutes($calendar, $q->approval_requested_at, $now), 60);
            $by = $q->approvalRequester?->name;
            foreach ($approvers ??= $approval->approvers() as $user) {
                if ((int) $user->id === (int) $q->approval_requested_by) {
                    continue;
                }
                $approval->notify((int) $user->id, $q, 'Quotation waiting for approval '.$hours.' office hour'.($hours === 1 ? '' : 's'),
                    'Approve or send it back'.($by ? " · by {$by}" : ''));
            }
        }

        return self::SUCCESS;
    }

    private function workingDay(WorkCalendar $calendar, string $date): bool
    {
        return ! $calendar->isWeeklyOff($date) && ! $calendar->holidays($date, $date);
    }

    /** Minutes of office time between two moments */
    private function officeMinutes(WorkCalendar $calendar, Carbon $from, Carbon $to): int
    {
        $from = $from->copy()->setTimezone(WorkCalendar::ZONE);
        $to = $to->copy()->setTimezone(WorkCalendar::ZONE);
        $minutes = 0;
        for ($day = $from->copy()->startOfDay(); $day <= $to; $day->addDay()) {
            $date = $day->toDateString();
            if ($calendar->isWeeklyOff($date) || isset($this->holidays[$date])) {
                continue;
            }
            $open = Carbon::parse("{$date} {$this->start}", WorkCalendar::ZONE);
            $close = Carbon::parse("{$date} {$this->end}", WorkCalendar::ZONE);
            $a = $from->greaterThan($open) ? $from : $open;
            $b = $to->lessThan($close) ? $to : $close;
            if ($b > $a) {
                $minutes += (int) floor($a->diffInSeconds($b) / 60);
            }
        }

        return $minutes;
    }
}
