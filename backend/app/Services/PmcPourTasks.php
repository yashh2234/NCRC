<?php

namespace App\Services;

use App\Models\Notification;
use App\Models\PmcPourCard;
use App\Models\Task;
use App\Models\TaskEvent;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Cube test reminders of the pour cards: 7 and 28 days after the pour (pmc:pour-cubes, every morning), a task goes to the
 * site engineer who recorded the pour, to enter the results in Part C. A card gets each task once; it is closed as done
 * when every cube line of the card has that result (saving the card), and cancelled when the card is deleted.
 */
class PmcPourTasks
{
    private const OPEN_TASK = ['open', 'in_progress', 'checking'];

    /** @return int tasks made */
    public function run(?string $today = null): int
    {
        $today = Carbon::parse($today ?? WorkCalendar::today());
        $made = 0;
        $cards = PmcPourCard::query()->with('project')->whereIn('status', ['poured', 'closed'])
            ->whereDate('pour_date', '<=', $today->copy()->subDays(7)->toDateString())
            ->whereDate('pour_date', '>=', $today->copy()->subDays(90)->toDateString())
            ->where(fn ($q) => $q->whereNull('task7_id')->orWhereNull('task28_id'))
            ->orderBy('pour_date')->limit(100)->get();
        foreach ($cards as $card) {
            foreach ([7, 28] as $days) {
                $col = "task{$days}_id";
                if ($card->{$col} || $card->pour_date->copy()->addDays($days)->gt($today) || $card->hasResults($days)) {
                    continue;
                }
                try {
                    if ($this->make($card, $days, $today)) {
                        $made++;
                    }
                } catch (\Throwable $e) {
                    report($e);
                }
            }
        }

        return $made;
    }

    private function make(PmcPourCard $card, int $days, Carbon $today): ?Task
    {
        $project = $card->project;
        $doer = (int) ($card->poured_by ?: $card->submitted_by ?: $card->created_by);
        if (! $project || ! $doer || ! User::query()->whereKey($doer)->exists()) {
            return null;
        }
        $giver = (int) ($project->project_manager_id ?: ($project->checkerIds()[0] ?? 0)) ?: $doer;
        $what = implode(' · ', array_filter([$card->report_no, $card->elementText(), trim((string) ($card->data['location'] ?? '')), $card->gradeText()]));
        $due = Carbon::parse($today->toDateString().' 18:00', WorkCalendar::ZONE)->utc();
        $details = implode("\n", array_filter([
            "Pour card {$what}",
            'Poured on '.$card->pour_date->format('d M Y').' · '.$project->short_name,
            $card->cubeSets() ? "Cube sets cast: {$card->cubeSets()}" : null,
            "Enter the {$days}-day cube results in Part C of the pour card (PMC → Pour cards): this task then closes by itself.",
        ]));

        return DB::transaction(function () use ($card, $days, $doer, $giver, $what, $due, $details): Task {
            $task = Task::create([
                'title' => mb_strimwidth("Cube test {$days}-day: {$what}", 0, 255, '…'),
                'details' => $details, 'priority' => $days === 28 ? 'high' : 'normal', 'due_at' => $due, 'status' => 'open',
                'created_by' => $giver, 'assigned_to' => $doer, 'involved' => array_values(array_unique([$giver, $doer])),
            ]);
            TaskEvent::create([
                'task_id' => $task->id, 'user_id' => $giver, 'type' => 'created', 'body' => "Made by itself: the {$days}-day cube results are due.",
                'data' => ['to' => $doer, 'to_ids' => [$doer], 'to_name' => (string) User::query()->find($doer)?->name], 'created_at' => now(),
            ]);
            $card->update(["task{$days}_id" => $task->id]);
            Notification::create([
                'user_id' => $doer, 'type' => 'task', 'title' => mb_strimwidth("Cube test {$days}-day due: {$card->report_no}", 0, 250, '…'),
                'message' => mb_strimwidth($what.' · enter the results in the pour card', 0, 400, '…'),
                'data' => ['task_id' => $task->id], 'created_at' => now(),
            ]);

            return $task;
        });
    }

    /** After the card is saved or closed: a reminder whose results are all in is done */
    public function closeDone(PmcPourCard $card, ?User $by = null): void
    {
        foreach ([7, 28] as $days) {
            $id = $card->{"task{$days}_id"};
            if ($id && $card->hasResults($days)) {
                $this->setStatus((int) $id, 'done', $by?->id, "{$days}-day cube results entered in the pour card");
            }
        }
    }

    /** The card is deleted: its open reminders are cancelled */
    public function cancel(PmcPourCard $card, ?User $by = null): void
    {
        foreach ([$card->task7_id, $card->task28_id] as $id) {
            if ($id) {
                $this->setStatus((int) $id, 'cancelled', $by?->id, 'The pour card was deleted');
            }
        }
    }

    private function setStatus(int $taskId, string $status, ?int $by, string $note): void
    {
        $task = Task::query()->whereKey($taskId)->whereIn('status', self::OPEN_TASK)->first();
        if (! $task) {
            return;
        }
        DB::transaction(function () use ($task, $status, $by, $note): void {
            $from = $task->status;
            $task->status = $status;
            $task->done_at = $status === 'done' ? now() : null;
            $task->save();
            TaskEvent::create([
                'task_id' => $task->id, 'user_id' => $by ?? $task->created_by, 'type' => 'status', 'body' => $note,
                'data' => ['from' => $from, 'status' => $status], 'created_at' => now(),
            ]);
        });
    }
}
