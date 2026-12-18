<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Notification;
use App\Models\Task;
use App\Models\TaskEvent;
use App\Models\TaskFile;
use App\Models\User;
use App\Services\WorkCalendar;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Tasks: any user gives one to any user, with a remark, files, a priority and a date and time to finish by.
 * Everyone who gave, got or was handed a task keeps seeing it; admins see all.
 */
class TaskController extends Controller
{
    private const FILE_RULES = ['file', 'max:51200', 'mimes:pdf,jpg,jpeg,png,webp,gif,heic,doc,docx,xls,xlsx,csv,ppt,pptx,txt,zip,dwg'];

    private const STATUS_NAMES = ['open' => 'Open', 'in_progress' => 'In progress', 'checking' => 'Waiting check', 'done' => 'Done', 'cancelled' => 'Cancelled'];

    /** scope: mine (given to me) · sent (given by me) · all (everything I see; admins: every task) */
    public function index(Request $request): JsonResponse
    {
        $user = $this->user($request);
        $v = $request->validate(['scope' => ['nullable', Rule::in(['mine', 'sent', 'all'])], 'status' => ['nullable', Rule::in(['open', 'closed', 'any'])]]);
        $scope = $v['scope'] ?? 'mine';
        $status = $v['status'] ?? 'open';

        $tasks = Task::query()->with(['creator', 'assignee', 'checker'])->withCount('files')
            ->when($scope === 'mine', fn ($q) => $q->where(fn ($w) => $w->doneBy((int) $user->id)->orWhere('checker_id', $user->id)))
            ->when($scope === 'sent', fn ($q) => $q->where('created_by', $user->id))
            ->when($scope === 'all' && ! $user->isFullAdmin(), fn ($q) => $q->whereJsonContains('involved', $user->id))
            ->when($status === 'open', fn ($q) => $q->whereIn('status', ['open', 'in_progress', 'checking']))
            ->when($status === 'closed', fn ($q) => $q->whereIn('status', ['done', 'cancelled']))
            ->orderByDesc('updated_at')->limit(500)->get();

        return response()->json(['data' => $tasks->map(fn (Task $t) => $this->present($t, $user))->values()]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $this->user($request);
        // One person (older screens) or several, who then do it together
        if ($request->filled('assigned_to') && ! is_array($request->input('assigned_to'))) {
            $request->merge(['assigned_to' => [$request->input('assigned_to')]]);
        }
        $v = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'details' => ['nullable', 'string', 'max:5000'],
            'priority' => ['required', Rule::in(Task::PRIORITIES)],
            'due_at' => ['nullable', 'date'],
            'assigned_to' => ['required', 'array', 'max:30'],
            'assigned_to.*' => ['integer', 'exists:users,id'],
            'checker_id' => ['nullable', 'integer', 'exists:users,id'],
            'files' => ['nullable', 'array', 'max:10'],
            'files.*' => self::FILE_RULES,
        ], ['title.required' => 'Write what the task is.', 'assigned_to.required' => 'Choose who the task is for.', 'files.*.max' => 'A file can be up to 50 MB.', 'files.*.mimes' => 'This kind of file cannot be attached.']);
        $people = collect(array_values(array_unique(array_map('intval', $v['assigned_to']))))->map(fn (int $id) => $this->activeUser($id));
        $ids = $people->pluck('id')->map(fn ($id) => (int) $id)->all();
        // Not to someone on leave or not checked in yet (a Super admin may)
        $others = array_values(array_diff($ids, [(int) $user->id]));
        if ($others) {
            app(\App\Services\Availability::class)->guard($user, $others, app(\App\Services\Availability::class)->blocked(WorkCalendar::today(), true));
        }

        $task = DB::transaction(function () use ($v, $user, $people, $ids, $request): Task {
            $task = Task::create([
                'title' => trim($v['title']), 'details' => $this->text($v['details'] ?? null), 'priority' => $v['priority'],
                'due_at' => $v['due_at'] ?? null, 'status' => 'open', 'created_by' => $user->id, 'assigned_to' => $ids[0],
                'assignees' => count($ids) > 1 ? $ids : null, 'checker_id' => $v['checker_id'] ?? null,
                'involved' => array_values(array_unique(array_filter([(int) $user->id, ...$ids, (int) ($v['checker_id'] ?? 0)]))),
            ]);
            $event = $this->event($task, $user, 'created', null, ['to' => $ids[0], 'to_ids' => $ids, 'to_name' => $people->pluck('name')->implode(', ')]);
            $this->attach($task, $event, $user, $request->file('files', []));

            return $task;
        });

        if ($others) {
            $with = count($ids) > 1 ? ' (with '.(count($ids) - 1).' more)' : '';
            $due = $task->due_at ? ' · by '.$task->due_at->copy()->setTimezone(WorkCalendar::ZONE)->format('d-m-Y h:i a') : '';
            $this->notify($others, $task, ($task->priority === 'urgent' ? 'Urgent task' : 'New task').' from '.$user->name.$with, $task->title.$due);
        }

        return response()->json(['data' => $this->full($task, $user)], 201);
    }

    public function show(Request $request, Task $task): JsonResponse
    {
        $user = $this->user($request);
        abort_unless($task->canSee($user), 403, 'This task is not yours to see.');

        return response()->json(['data' => $this->full($task, $user)]);
    }

    /** The one who gave it (or an admin) changes the title, remark, priority or date */
    public function update(Request $request, Task $task): JsonResponse
    {
        $user = $this->user($request);
        abort_unless($task->canManage($user), 403, 'Only the one who gave the task can change it.');
        $v = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'details' => ['nullable', 'string', 'max:5000'],
            'priority' => ['required', Rule::in(Task::PRIORITIES)],
            'due_at' => ['nullable', 'date'],
            'checker_id' => ['nullable', 'integer', 'exists:users,id'],
        ]);
        $oldChecker = $task->checker_id;
        if ($request->has('checker_id')) {
            $checker = $v['checker_id'] ?? null;
            $task->checker_id = $checker;
            if ($checker) {
                $task->involved = array_values(array_unique([...array_map('intval', $task->involved ?? []), (int) $checker]));
            }
            // Nobody to check any more: what was waiting for the check is done
            if (! $checker && $task->status === 'checking') {
                $task->status = 'done';
                $task->done_at ??= now();
            }
        }
        $before = ['title' => $task->title, 'priority' => $task->priority, 'due_at' => $task->due_at?->toIso8601String(), 'details' => $task->details];
        $task->update(['title' => trim($v['title']), 'details' => $this->text($v['details'] ?? null), 'priority' => $v['priority'], 'due_at' => $v['due_at'] ?? null]);
        if ($task->wasChanged('due_at')) {
            $task->forceFill(['due_warned_at' => null, 'overdue_sent_at' => null])->save();
        }
        $after = ['title' => $task->title, 'priority' => $task->priority, 'due_at' => $task->due_at?->toIso8601String(), 'details' => $task->details];
        $changed = array_keys(array_diff_assoc(array_map('strval', $after), array_map('strval', $before)));
        if ((int) $oldChecker !== (int) $task->checker_id) {
            $changed[] = 'checker';
            if ($task->checker_id && (int) $task->checker_id !== (int) $user->id) {
                $this->notify([(int) $task->checker_id], $task, $task->status === 'checking' ? 'Task waiting for your check' : 'You will check a task from '.$user->name, $task->title, $user->id);
            }
        }
        if ($changed) {
            $this->event($task, $user, 'edited', null, ['changed' => $changed, 'priority' => $task->priority, 'due_at' => $after['due_at']]);
            $this->notify($task->doerIds(), $task, 'Task changed by '.$user->name, $task->title, $user->id);
        }

        return response()->json(['data' => $this->full($task, $user)]);
    }

    /**
     * An update on the timeline: a note, files, a new status, and/or handing it over to someone else.
     * Whoever sees the task writes notes; the one doing it, the one who gave it and admins change the status or hand it over.
     */
    public function act(Request $request, Task $task): JsonResponse
    {
        $user = $this->user($request);
        abort_unless($task->canSee($user), 403, 'This task is not yours to see.');
        // One person (older screens) or several
        if ($request->filled('handover_to') && ! is_array($request->input('handover_to'))) {
            $request->merge(['handover_to' => [$request->input('handover_to')]]);
        }
        $v = $request->validate([
            'body' => ['nullable', 'string', 'max:5000'],
            'status' => ['nullable', Rule::in(Task::STATUSES)],
            'handover_to' => ['nullable', 'array', 'max:30'],
            'handover_to.*' => ['integer', 'exists:users,id'],
            'files' => ['nullable', 'array', 'max:10'],
            'files.*' => self::FILE_RULES,
        ], ['files.*.max' => 'A file can be up to 50 MB.', 'files.*.mimes' => 'This kind of file cannot be attached.']);
        $body = $this->text($v['body'] ?? null);
        $files = $request->file('files', []);
        $status = $v['status'] ?? null;
        // The people it goes to (in the order chosen); the same people as now is no handover
        $handover = collect(array_values(array_unique(array_map('intval', $v['handover_to'] ?? []))))->map(fn (int $id) => $this->activeUser($id));
        $sorted = fn (array $ids) => collect($ids)->sort()->values()->all();
        $handover = $handover->isNotEmpty() && $sorted($handover->pluck('id')->map(fn ($id) => (int) $id)->all()) !== $sorted($task->doerIds()) ? $handover : null;
        $status = $status === $task->status ? null : $status;
        abort_if($body === null && ! $files && ! $status && ! $handover, 422, 'Write an update, attach a file, change the status or hand it over.');
        $mayRun = $user->isFullAdmin() || $task->isDoer($user) || $user->id === $task->created_by;
        // The checker accepts what waits for the check, or sends it back
        $checking = $task->status === 'checking' && $task->isChecker($user) && in_array($status, ['done', 'open', 'in_progress'], true) && ! $handover;
        abort_if(($status || $handover) && ! $mayRun && ! $checking, 403, 'Only the one doing it, the one who gave it or an admin can change this.');
        abort_if($status === 'open' && $task->status === 'checking' && $body === null, 422, 'Write what is to be corrected when sending it back.');
        $sentBack = $task->status === 'checking' && in_array($status, ['open', 'in_progress'], true);
        $accepted = $task->status === 'checking' && $status === 'done';
        abort_if($accepted && ! $task->isChecker($user) && ! $user->isFullAdmin(), 403, 'Only '.($task->checker?->name ?? 'the checker').' can accept this task as done.');
        // Marked done by someone who is not the checker: it waits for the check first
        if ($status === 'done' && $task->checker_id && ! $task->isChecker($user) && $task->status !== 'checking') {
            $status = 'checking';
        }
        if ($handover) {
            // Nobody new who is on leave or not checked in yet (a Super admin may)
            $new = array_diff($handover->pluck('id')->map(fn ($id) => (int) $id)->all(), $task->doerIds(), [(int) $user->id]);
            app(\App\Services\Availability::class)->guard($user, $new, app(\App\Services\Availability::class)->blocked(WorkCalendar::today(), true));
        }
        abort_if($status === 'cancelled' && ! $task->canManage($user), 403, 'Only the one who gave the task can cancel it.');

        $previous = $task->doerIds();
        $newIds = $handover ? $handover->pluck('id')->map(fn ($id) => (int) $id)->all() : [];
        $added = array_values(array_diff($newIds, $previous));
        $removed = $handover ? array_values(array_diff($previous, $newIds)) : [];
        // Some of the people stay: others were added or taken off, the task itself goes on
        $stays = $handover !== null && array_intersect($previous, $newIds) !== [];
        DB::transaction(function () use ($task, $user, $body, $files, $status, $handover, $newIds, $added, $removed, $stays): void {
            $data = [];
            if ($status) {
                $data += ['from' => $task->status, 'status' => $status];
                $task->status = $status;
                $task->done_at = $status === 'done' ? now() : ($status === 'checking' ? $task->done_at : null);
                $task->checked_at = $status === 'done' && $task->checker_id ? now() : null;
            }
            if ($handover) {
                $ids = $newIds;
                if ($stays) {
                    $data += ['added_names' => $this->names($added), 'removed_names' => $this->names($removed)];
                }
                $data += ['from_user' => $task->assigned_to, 'from_name' => $this->names($task->doerIds()), 'to' => $ids[0], 'to_ids' => $ids, 'to_name' => $handover->pluck('name')->implode(', ')];
                $task->assigned_to = $ids[0];
                $task->assignees = $ids;
                $task->involved = array_values(array_unique([...array_map('intval', $task->involved ?? []), ...$ids]));
                // A task handed over to other people starts again for them
                if (! $stays && ! $status && $task->status === 'in_progress') {
                    $task->status = 'open';
                }
            }
            $task->touch();
            $task->save();
            $type = $handover ? 'handover' : ($status ? 'status' : 'update');
            $event = $this->event($task, $user, $type, $body, $data ?: null);
            $this->attach($task, $event, $user, $files);
        });

        // Who is told: the one who gave it, the one doing it now, and the one it was taken from
        $title = match (true) {
            $stays && $added && $removed => $user->name.' changed the people on a task',
            $stays && $added => $user->name.' added '.$this->names($added).' to a task',
            $stays => $user->name.' removed '.$this->names($removed).' from a task',
            $handover !== null => $user->name.' handed over a task to '.$handover->map(fn (User $u) => $u->id === $user->id ? 'themselves' : $u->name)->implode(', '),
            $accepted => 'Task checked and done · '.$user->name,
            $sentBack => 'Task sent back by '.$user->name,
            $status === 'checking' => 'Task done, waiting for check · '.$user->name,
            $status === 'done' => 'Task done by '.$user->name,
            $status !== null => 'Task '.strtolower(self::STATUS_NAMES[$status]).' · '.$user->name,
            default => 'Update on task from '.$user->name,
        };
        $text = $task->title.($body ? ' · '.$body : '').($files ? ' · '.count($files).' file(s)' : '');
        $others = array_diff([$task->created_by, ...$previous, ...($task->checker_id && ($status === 'checking' || $sentBack || $accepted) ? [(int) $task->checker_id] : [])], $added, $removed);
        if ($status === 'checking' && $task->checker_id && (int) $task->checker_id !== (int) $user->id) {
            $others = array_diff($others, [(int) $task->checker_id]);
            $this->notify([(int) $task->checker_id], $task, 'Task waiting for your check · '.$user->name, $text, $user->id);
        }
        if ($removed) {
            $this->notify($removed, $task, 'You were taken off a task by '.$user->name, $text, $user->id);
        }
        $this->notify($others, $task, $title, $text, $user->id);
        if ($added) {
            // Each new person gets it as a task of their own
            $due = $task->due_at ? ' · by '.$task->due_at->copy()->setTimezone(WorkCalendar::ZONE)->format('d-m-Y h:i a') : '';
            $with = count($newIds) > 1 ? ' (with '.(count($newIds) - 1).' more)' : '';
            $this->notify($added, $task, 'Task handed over to you by '.$user->name.$with, $task->title.$due.($body ? ' · '.$body : ''), $user->id);
        }

        return response()->json(['data' => $this->full($task->fresh(), $user)]);
    }

    public function destroy(Request $request, Task $task): JsonResponse
    {
        $user = $this->user($request);
        abort_unless($task->canManage($user), 403, 'Only the one who gave the task can delete it.');
        $paths = $task->files()->pluck('path')->all();
        $task->delete();
        Storage::disk('local')->delete($paths);

        return response()->json(['message' => 'Task deleted']);
    }

    public function file(Request $request, TaskFile $file): StreamedResponse
    {
        $task = Task::query()->findOrFail($file->task_id);
        abort_unless($task->canSee($this->user($request)), 403);
        abort_unless(Storage::disk('local')->exists($file->path), 404, 'The file is missing.');

        return Storage::disk('local')->download($file->path, $file->name, ['Content-Type' => $file->mime ?: 'application/octet-stream']);
    }

    // ─── Helpers ─────────────────────────────────────────────────────────

    private function present(Task $t, User $user): array
    {
        return [
            'id' => $t->id,
            'title' => $t->title,
            'details' => $t->details ?? '',
            'priority' => $t->priority,
            'due_at' => $t->due_at?->toIso8601String(),
            'status' => $t->status,
            'created_by' => $t->created_by,
            'created_by_name' => $t->creator?->name,
            'assigned_to' => $t->assigned_to,
            // Everyone doing it, and all their names
            'assignees' => $t->doerIds(),
            'assigned_to_name' => count($t->doerIds()) > 1 ? $this->names($t->doerIds()) : $t->assignee?->name,
            'repeat_id' => $t->repeat_id,
            'files_count' => (int) ($t->files_count ?? $t->files()->count()),
            'created_at' => $t->created_at?->toIso8601String(),
            'updated_at' => $t->updated_at?->toIso8601String(),
            'done_at' => $t->done_at?->toIso8601String(),
            'checker_id' => $t->checker_id,
            'checker_name' => $t->checker?->name,
            'checked_at' => $t->checked_at?->toIso8601String(),
            'can_check' => $t->status === 'checking' && $t->isChecker($user),
            'can_manage' => $t->canManage($user),
            'can_run' => $user->isFullAdmin() || $t->isDoer($user) || $user->id === $t->created_by,
        ];
    }

    private function full(Task $task, User $user): array
    {
        $task->load(['creator', 'assignee', 'checker', 'events.user', 'files']);
        $files = $task->files->groupBy('event_id');

        return $this->present($task, $user) + [
            'events' => $task->events->map(fn (TaskEvent $e) => [
                'id' => $e->id, 'type' => $e->type, 'body' => $e->body, 'data' => $e->data, 'user_name' => $e->user?->name,
                'created_at' => $e->created_at?->toIso8601String(),
                'files' => ($files[$e->id] ?? collect())->map(fn (TaskFile $f) => $this->fileRow($f))->values(),
            ])->values(),
            'files' => $task->files->map(fn (TaskFile $f) => $this->fileRow($f))->values(),
        ];
    }

    /** "Rohit, Pawan" for the ids, in their order */
    private function names(array $ids): string
    {
        static $all = null;
        $all ??= User::query()->get()->mapWithKeys(fn (User $u) => [(int) $u->id => $u->name])->all();

        return implode(', ', array_filter(array_map(fn ($id) => $all[(int) $id] ?? null, $ids)));
    }

    private function fileRow(TaskFile $f): array
    {
        return ['id' => $f->id, 'name' => $f->name, 'size' => $f->size, 'mime' => $f->mime];
    }

    private function event(Task $task, User $user, string $type, ?string $body, ?array $data): TaskEvent
    {
        return TaskEvent::create(['task_id' => $task->id, 'user_id' => $user->id, 'type' => $type, 'body' => $body, 'data' => $data, 'created_at' => now()]);
    }

    /** @param UploadedFile[] $files */
    private function attach(Task $task, TaskEvent $event, User $user, array $files): void
    {
        foreach ($files as $file) {
            $path = $file->store('tasks/'.$task->id, 'local');
            TaskFile::create([
                'task_id' => $task->id, 'event_id' => $event->id, 'name' => mb_substr($file->getClientOriginalName(), 0, 255), 'path' => $path,
                'mime' => $file->getMimeType(), 'size' => $file->getSize(), 'uploaded_by' => $user->id, 'created_at' => now(),
            ]);
        }
    }

    /** @param int[] $userIds */
    private function notify(array $userIds, Task $task, string $title, string $message, ?int $except = null): void
    {
        foreach (array_unique(array_map('intval', $userIds)) as $id) {
            if ($id && $id !== $except) {
                Notification::create([
                    'user_id' => $id, 'type' => 'task', 'title' => mb_strimwidth($title, 0, 250, '…'),
                    'message' => mb_strimwidth($message, 0, 400, '…'), 'data' => ['task_id' => $task->id], 'created_at' => now(),
                ]);
            }
        }
    }

    private function activeUser(int $id): User
    {
        $user = User::query()->findOrFail($id);
        abort_if($user->is_active === false, 422, 'This user is not active.');
        abort_if($user->isAttendanceStaff(), 422, 'Work cannot be given to a user with the job role Staff.');

        return $user;
    }

    private function text(?string $value): ?string
    {
        $value = trim((string) $value);

        return $value === '' ? null : $value;
    }

    private function user(Request $request): User
    {
        $user = $request->user();
        abort_unless($user instanceof User, 401);

        return $user;
    }
}
