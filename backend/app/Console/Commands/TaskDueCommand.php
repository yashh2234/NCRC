<?php

namespace App\Console\Commands;

use App\Models\Notification;
use App\Models\Task;
use App\Services\AttendanceBook;
use App\Services\WorkCalendar;
use Illuminate\Console\Command;

/**
 * Every few minutes: the doer hears "due in 1 hour"; once the time has passed and the task is still open,
 * the doer, the one who gave it and the admins hear it is overdue. Each notice goes out once per task.
 */
class TaskDueCommand extends Command
{
    protected $signature = 'tasks:due';

    protected $description = 'Warn before a task is due, and tell everyone when it is overdue';

    public function handle(): int
    {
        $now = now();
        $open = fn () => Task::query()->with(['assignee', 'creator'])->whereIn('status', ['open', 'in_progress'])->whereNotNull('due_at');

        // One hour before: only the one doing it (not if it was given with less than an hour to go and is already late)
        foreach ($open()->whereNull('due_warned_at')->where('due_at', '>', $now)->where('due_at', '<=', $now->copy()->addHour())->get() as $task) {
            if ($this->take($task, 'due_warned_at')) {
                $this->send([$task->assigned_to], $task, 'Task due in 1 hour', $task->title.' · by '.$this->time($task));
            }
        }

        // Overdue: the doer, the giver and every admin, once
        $admins = AttendanceBook::admins()->pluck('id')->all();
        foreach ($open()->whereNull('overdue_sent_at')->where('due_at', '<=', $now)->where('due_at', '>', $now->copy()->subHours(12))->get() as $task) {
            if (! $this->take($task, 'overdue_sent_at')) {
                continue;
            }
            $doer = $task->assignee?->name ?? 'Someone';
            $this->send([$task->assigned_to], $task, 'Task overdue', $task->title.' · was due '.$this->time($task));
            $this->send([$task->created_by, ...$admins], $task, "Overdue: {$doer}", $task->title.' · was due '.$this->time($task), $task->assigned_to);
        }

        return self::SUCCESS;
    }

    /** Marks the notice as sent first, so two runs at once send it only once */
    private function take(Task $task, string $column): bool
    {
        return Task::query()->whereKey($task->id)->whereNull($column)->update([$column => now()]) === 1;
    }

    private function time(Task $task): string
    {
        $due = $task->due_at->copy()->setTimezone(WorkCalendar::ZONE);

        return $due->isSameDay(now(WorkCalendar::ZONE)) ? $due->format('h:i a') : $due->format('d-m-Y h:i a');
    }

    /** @param int[] $userIds */
    private function send(array $userIds, Task $task, string $title, string $message, ?int $except = null): void
    {
        foreach (array_unique(array_filter(array_map('intval', $userIds))) as $id) {
            if ($id === $except) {
                continue;
            }
            Notification::create([
                'user_id' => $id, 'type' => 'task', 'title' => mb_strimwidth($title, 0, 250, '…'),
                'message' => mb_strimwidth($message, 0, 400, '…'), 'data' => ['task_id' => $task->id], 'created_at' => now(),
            ]);
        }
    }
}
