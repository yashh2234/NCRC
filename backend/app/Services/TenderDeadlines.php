<?php

namespace App\Services;

use App\Models\Notification;
use App\Models\Task;
use App\Models\TaskEvent;
use App\Models\Tender;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Tenders closing in 4 days or less (also on the closing day) that are not submitted yet, every day, holidays too:
 *  - 10:00: a task for the responsible people together, given by the admin; yesterday's open task of the same
 *    tender is closed ("moved to today"); bell + phone to the admins and the responsible people.
 *  - 15:00: the same people are reminded again (no second task).
 * When the tender is set to Submitted, Won, Lost or Not Participated, its open tasks are closed as done.
 * A tender set to Monitoring (only watched) gets none of this, and its open tasks are cancelled.
 */
class TenderDeadlines
{
    /** With these the tender needs no more work */
    public const CLOSED = ['Submitted', 'Won', 'Lost', 'Not Participated'];

    /** Days before closing that it starts */
    public const DAYS = 4;

    private const OPEN_TASK = ['open', 'in_progress', 'checking'];

    /** @return Collection<int, Tender> not submitted and not Monitoring, closing today up to 4 days from today */
    public function due(string $today): Collection
    {
        $last = Carbon::parse($today)->addDays(self::DAYS)->toDateString();

        return Tender::query()->whereBetween('closing_date', [$today, $last])
            ->where(fn ($q) => $q->whereNull('submission_status')->orWhereNotIn('submission_status', self::CLOSED))
            ->where(fn ($q) => $q->whereNull('monitoring')->orWhere('monitoring', '!=', 'Yes'))
            ->orderBy('closing_date')->get();
    }

    /** 10:00: today's task and the morning reminder. @return int tasks made */
    public function morning(?string $today = null): int
    {
        $today ??= WorkCalendar::today();
        $admins = $this->adminIds();
        $giver = $admins[0] ?? null;
        $made = 0;
        foreach ($this->due($today) as $t) {
            if ($this->remind($t, $today, $admins, $giver, true)) {
                $made++;
            }
        }

        return $made;
    }

    /**
     * A tender added or changed after the morning run: when it already closes within 4 days and is not submitted,
     * today's task is made at once (and the people told). Nothing when today's task is already there.
     */
    public function atOnce(Tender $tender): void
    {
        $today = WorkCalendar::today();
        if (! $this->due($today)->contains('id', $tender->id)) {
            return;
        }
        $admins = $this->adminIds();
        $this->remind($tender, $today, $admins, $admins[0] ?? null, false);
    }

    /** Today's task (once a day) and the bell; $always: also tell when the task was already made today */
    private function remind(Tender $t, string $today, array $admins, ?int $giver, bool $always): ?Task
    {
        $doers = $t->responsibleUserIds() ?: $admins;
        $task = $giver && $doers ? $this->taskFor($t, $today, $giver, $doers) : null;
        if (! $task && ! $always) {
            return null;
        }
        [$title, $message] = $this->text($t, $today);
        // The doers are told by the task; the admins (and anyone else responsible) by the reminder
        foreach (array_unique([...$admins, ...$t->responsibleUserIds()]) as $userId) {
            $isDoer = $task && in_array($userId, $doers, true);
            Notification::create([
                'user_id' => $userId, 'type' => $isDoer ? 'task' : 'remind_tender',
                'title' => mb_strimwidth(($isDoer ? 'Tender task: ' : '').$title, 0, 250, '…'),
                'message' => mb_strimwidth($message, 0, 400, '…'),
                'data' => $isDoer ? ['task_id' => $task->id, 'id' => $t->id] : ['id' => $t->id], 'created_at' => now(),
            ]);
        }

        return $task;
    }

    /** 15:00: the admins and the responsible people reminded again. @return int tenders */
    public function afternoon(?string $today = null): int
    {
        $today ??= WorkCalendar::today();
        $admins = $this->adminIds();
        $tenders = $this->due($today);
        foreach ($tenders as $t) {
            [$title, $message] = $this->text($t, $today);
            foreach (array_unique([...$admins, ...$t->responsibleUserIds()]) as $userId) {
                Notification::create([
                    'user_id' => $userId, 'type' => 'remind_tender', 'title' => mb_strimwidth("Still not submitted: {$title}", 0, 250, '…'),
                    'message' => mb_strimwidth($message, 0, 400, '…'), 'data' => ['id' => $t->id], 'created_at' => now(),
                ]);
            }
        }

        return $tenders->count();
    }

    /** The tender is submitted (or finished): its open tasks are done; set to Monitoring: they are cancelled */
    public function closeTasks(Tender $tender, ?User $by = null): void
    {
        $finished = in_array((string) $tender->submission_status, self::CLOSED, true);
        $watched = $tender->monitoring === 'Yes';
        if (! $finished && ! $watched) {
            return;
        }
        $tasks = Task::query()->where('tender_id', $tender->id)->whereIn('status', self::OPEN_TASK)->get();
        foreach ($tasks as $task) {
            $finished
                ? $this->setStatus($task, 'done', $by?->id ?? $task->created_by, "Tender marked {$tender->submission_status}")
                : $this->setStatus($task, 'cancelled', $by?->id ?? $task->created_by, 'Tender set to Monitoring: no reminders or tasks');
        }
    }

    /** Today's task of this tender: made once a day; yesterday's still open is closed first */
    private function taskFor(Tender $t, string $today, int $giver, array $doers): ?Task
    {
        $dayStart = Carbon::parse($today, WorkCalendar::ZONE)->startOfDay()->utc();
        if (Task::query()->where('tender_id', $t->id)->where('created_at', '>=', $dayStart)->exists()) {
            return null;
        }
        foreach (Task::query()->where('tender_id', $t->id)->whereIn('status', self::OPEN_TASK)->get() as $old) {
            $this->setStatus($old, 'cancelled', $giver, 'Moved to today\'s task');
        }

        $closing = substr((string) $t->closing_date, 0, 10);
        $left = (int) round(Carbon::parse($today)->diffInDays(Carbon::parse($closing)));
        // Due at the closing time on the last day, otherwise at 18:00
        $time = $left === 0 && $t->closing_time ? substr((string) $t->closing_time, 0, 5) : '18:00';
        $due = Carbon::parse("{$today} {$time}", WorkCalendar::ZONE)->utc();
        $name = $t->tender_id ?: $t->sr_no;
        $details = implode("\n", array_filter([
            $t->title, $t->department ? "Department: {$t->department}" : null,
            'Closes: '.date('d/m/Y', strtotime($closing)).($t->closing_time ? ' at '.substr((string) $t->closing_time, 0, 5) : ''),
            'Status: '.($t->submission_status ?: 'Not Started'), $t->portal ? "Portal: {$t->portal}" : null,
            'Set the tender to Submitted when it is done: this task then closes by itself.',
        ]));

        return DB::transaction(function () use ($t, $giver, $doers, $due, $name, $left, $details): Task {
            $task = Task::create([
                'title' => mb_strimwidth("Tender {$name}: submit".($left === 0 ? ' today' : " ({$left} day".($left > 1 ? 's' : '').' left)').($t->title ? " · {$t->title}" : ''), 0, 255, '…'),
                'details' => $details, 'priority' => $left <= 1 ? 'urgent' : 'high', 'due_at' => $due, 'status' => 'open',
                'created_by' => $giver, 'assigned_to' => $doers[0], 'assignees' => count($doers) > 1 ? $doers : null,
                'tender_id' => $t->id, 'involved' => array_values(array_unique([$giver, ...$doers])),
            ]);
            $names = User::query()->whereIn('id', $doers)->get()->pluck('name')->filter()->implode(', ');
            TaskEvent::create([
                'task_id' => $task->id, 'user_id' => $giver, 'type' => 'created', 'body' => 'Made by itself: the tender closes soon.',
                'data' => ['to' => $doers[0], 'to_ids' => $doers, 'to_name' => $names], 'created_at' => now(),
            ]);

            return $task;
        });
    }

    private function setStatus(Task $task, string $status, int $by, string $note): void
    {
        DB::transaction(function () use ($task, $status, $by, $note): void {
            $from = $task->status;
            $task->status = $status;
            $task->done_at = $status === 'done' ? now() : null;
            $task->save();
            TaskEvent::create([
                'task_id' => $task->id, 'user_id' => $by, 'type' => 'status', 'body' => $note,
                'data' => ['from' => $from, 'status' => $status], 'created_at' => now(),
            ]);
        });
    }

    /** @return array{0: string, 1: string} */
    private function text(Tender $t, string $today): array
    {
        $closing = substr((string) $t->closing_date, 0, 10);
        $left = (int) round(Carbon::parse($today)->diffInDays(Carbon::parse($closing)));
        $when = $left === 0 ? 'closes today' : "closes in {$left} day".($left > 1 ? 's' : '');
        $time = $t->closing_time ? ' at '.substr((string) $t->closing_time, 0, 5) : '';

        return [
            'Tender '.($t->tender_id ?: $t->sr_no)." {$when}{$time}",
            implode(' · ', array_filter([$t->title, $t->department, $t->submission_status ? "status: {$t->submission_status}" : 'not submitted yet'])),
        ];
    }

    /** @return int[] */
    private function adminIds(): array
    {
        return AttendanceBook::admins()->sortBy('id')->pluck('id')->map(fn ($id) => (int) $id)->values()->all();
    }
}
