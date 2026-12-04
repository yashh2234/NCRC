<?php

namespace App\Services;

use App\Models\Notification;
use App\Models\Task;
use App\Models\TaskEvent;
use App\Models\TaskRepeat;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Makes the day's copy of each repeating task, in the morning. Not on Sundays, office holidays,
 * the user's optional holiday or a day of full leave; never twice on one day.
 */
class TaskRepeater
{
    public function __construct(private WorkCalendar $calendar, private LeaveBook $leaves) {}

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
        if (! $this->workingDay($user->id, $date)) {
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
