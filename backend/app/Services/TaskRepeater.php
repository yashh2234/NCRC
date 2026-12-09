<?php

namespace App\Services;

use App\Models\Attendance;
use App\Models\Notification;
use App\Models\Task;
use App\Models\TaskEvent;
use App\Models\TaskRepeat;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Makes the day's copy of each repeating task. Not on Sundays, office holidays, the user's optional holiday or a day
 * of full leave; never twice on one day. Someone whose attendance is kept gets it only once checked in at the office
 * (a check in without location: once approved), so nothing on a work-from-home day or while at a site; it is made at
 * that check in. Users without attendance (super admin, hidden) get it in the morning run.
 */
class TaskRepeater
{
    public function __construct(private WorkCalendar $calendar, private LeaveBook $leaves, private AttendanceBook $book) {}

    /** @var array<int, true>|null ids of the users whose attendance is kept */
    private ?array $kept = null;

    /** At a check in at the office (or an approved one without location): today's copies for this user */
    public function forUser(User $user, ?string $date = null): int
    {
        $date ??= WorkCalendar::today();
        $made = 0;
        foreach (TaskRepeat::query()->with(['assignee', 'creator'])->where('active', true)->where('assigned_to', $user->id)->get() as $repeat) {
            if ($this->makeFor($repeat, $date)) {
                $made++;
            }
        }

        return $made;
    }

    /** @return int how many tasks were made */
    public function run(?string $date = null): int
    {
        $date ??= WorkCalendar::today();
        $made = 0;
        foreach (TaskRepeat::query()->with(['assignee', 'creator'])->where('active', true)->get() as $repeat) {
            if ($this->makeFor($repeat, $date)) {
                $made++;
            }
        }

        return $made;
    }

    /** The task of this repeat for this date, when it falls on it and nothing keeps the user away */
    public function makeFor(TaskRepeat $repeat, string $date): ?Task
    {
        if (! $repeat->active || $repeat->last_made_on?->toDateString() === $date || ! $repeat->fallsOn($date)) {
            return null;
        }
        $user = $repeat->assignee;
        if (! $user || $user->is_active === false || $user->isAttendanceStaff()) {
            return null;
        }
        if (! $this->workingDay($user->id, $date) || ! $this->inOffice($user->id, $date)) {
            return null;
        }

        $task = DB::transaction(function () use ($repeat, $user, $date): Task {
            // Taken first, so a second run at the same time makes nothing
            $taken = TaskRepeat::query()->whereKey($repeat->id)
                ->where(fn ($q) => $q->whereNull('last_made_on')->orWhere('last_made_on', '!=', $date))
                ->update(['last_made_on' => $date]);
            if (! $taken) {
                return new Task;
            }
            $due = $repeat->due_time ? Carbon::parse("{$date} {$repeat->due_time}", WorkCalendar::ZONE)->utc() : null;
            $task = Task::create([
                'title' => $repeat->title, 'details' => $repeat->details, 'priority' => $repeat->priority, 'due_at' => $due,
                'status' => 'open', 'created_by' => $repeat->created_by, 'assigned_to' => $user->id, 'repeat_id' => $repeat->id,
                'involved' => array_values(array_unique([$repeat->created_by, $user->id])),
            ]);
            TaskEvent::create([
                'task_id' => $task->id, 'user_id' => $repeat->created_by, 'type' => 'created', 'body' => null,
                'data' => ['to' => $user->id, 'to_name' => $user->name, 'repeat' => $repeat->frequency], 'created_at' => now(),
            ]);

            return $task;
        });
        if (! $task->exists) {
            return null;
        }

        $by = $task->due_at ? ' · by '.$task->due_at->copy()->setTimezone(WorkCalendar::ZONE)->format('h:i a') : '';
        Notification::create([
            'user_id' => $user->id, 'type' => 'task',
            'title' => mb_strimwidth(($task->priority === 'urgent' ? 'Urgent task' : 'Today\'s task').' from '.($repeat->creator?->name ?? 'Admin'), 0, 250, '…'),
            'message' => mb_strimwidth($task->title.$by, 0, 400, '…'), 'data' => ['task_id' => $task->id], 'created_at' => now(),
        ]);

        return $task;
    }

    /** Attendance not kept, or checked in at the office that day (not a site visit; without location: approved) */
    private function inOffice(int $userId, string $date): bool
    {
        $this->kept ??= array_fill_keys($this->book->people()->pluck('id')->map(fn ($id) => (int) $id)->all(), true);
        if (! isset($this->kept[$userId])) {
            return true;
        }

        return Attendance::query()->where('user_id', $userId)->where('date', $date)
            ->where(fn ($q) => $q->whereNull('approval')->orWhere(fn ($q) => $q->where('approval', 'approved')->whereNull('in_lat')))
            ->exists();
    }

    /** Not a weekly off, office holiday, the user's optional holiday, or full-day leave (on-duty counts as working) */
    private function workingDay(int $userId, string $date): bool
    {
        if ($this->calendar->isWeeklyOff($date) || $this->calendar->holidays($date, $date)) {
            return false;
        }
        if (isset($this->calendar->optionalPicks($date, $date)[$userId][$date])) {
            return false;
        }
        $leave = $this->leaves->approvedByDay($date, $date)[$userId][$date] ?? null;

        return ! ($leave && ! $leave['half'] && ! $leave['counts_present']);
    }
}
