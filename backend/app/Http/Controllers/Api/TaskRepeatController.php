<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Task;
use App\Models\TaskRepeat;
use App\Models\User;
use App\Services\TaskRepeater;
use App\Services\WorkCalendar;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/** Repeating tasks: admins only */
class TaskRepeatController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $this->admin($request);

        return response()->json(['data' => TaskRepeat::query()->with(['assignee', 'creator'])->orderByDesc('active')->orderBy('title')->get()
            ->map(fn (TaskRepeat $r) => $this->present($r))->values()]);
    }

    /**
     * Saved, and today's task made at once when the repeat falls on today. For several people each gets a repeat of
     * their own, as the day's task is made at that person's check in and not on their leave.
     */
    public function store(Request $request, TaskRepeater $repeater): JsonResponse
    {
        $admin = $this->admin($request);
        // One person (older screens) or several
        if ($request->filled('assigned_to') && ! is_array($request->input('assigned_to'))) {
            $request->merge(['assigned_to' => [$request->input('assigned_to')]]);
        }
        $v = $this->validated($request, true);
        $people = collect(array_values(array_unique(array_map('intval', $v['assigned_to']))))->map(fn (int $id) => User::query()->findOrFail($id));
        foreach ($people as $user) {
            abort_if($user->is_active === false, 422, $user->name.' is not active.');
            abort_if($user->isAttendanceStaff(), 422, 'Work cannot be given to a user with the job role Staff.');
        }

        $starts = $v['starts_on'] ?? WorkCalendar::today();
        $repeats = DB::transaction(fn () => $people->map(fn (User $user) => TaskRepeat::create(
            ['assigned_to' => $user->id, 'created_by' => $admin->id, 'active' => true, 'starts_on' => $starts] + $v
        )));
        $today = null;
        foreach ($repeats as $repeat) {
            $repeat->load(['assignee', 'creator']);
            $made = $repeater->makeFor($repeat, WorkCalendar::today());
            $today ??= $made?->id;
        }

        return response()->json([
            'data' => ['assigned_to_name' => $people->pluck('name')->implode(', ')] + $this->present($repeats->first()->fresh(['assignee', 'creator'])),
            'made_today' => $today,
        ], 201);
    }

    /** Pause / resume, or change what it is; tasks already made stay as they are */
    public function update(Request $request, TaskRepeat $repeat): JsonResponse
    {
        $this->admin($request);
        if ($request->has('active') && count($request->all()) === 1) {
            $repeat->update(['active' => $request->boolean('active')]);
        } else {
            $v = $this->validated($request);
            $repeat->update($v);
        }

        return response()->json(['data' => $this->present($repeat->fresh(['assignee', 'creator']))]);
    }

    /** Stops it for good; the tasks it made stay */
    public function destroy(Request $request, TaskRepeat $repeat): JsonResponse
    {
        $this->admin($request);
        Task::query()->where('repeat_id', $repeat->id)->update(['repeat_id' => null]);
        $repeat->delete();

        return response()->json(['message' => 'Repeat stopped']);
    }

    private function validated(Request $request, bool $several = false): array
    {
        $v = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'details' => ['nullable', 'string', 'max:5000'],
            'priority' => ['required', Rule::in(Task::PRIORITIES)],
            ...($several
                ? ['assigned_to' => ['required', 'array', 'max:30'], 'assigned_to.*' => ['integer', 'exists:users,id']]
                : ['assigned_to' => ['required', 'integer', 'exists:users,id']]),
            'frequency' => ['required', Rule::in(TaskRepeat::FREQUENCIES)],
            'weekdays' => ['nullable', 'array', 'required_if:frequency,weekly'],
            'weekdays.*' => ['integer', 'between:0,6'],
            'month_day' => ['nullable', 'integer', 'between:1,31', 'required_if:frequency,monthly'],
            'due_time' => ['nullable', 'date_format:H:i'],
            'starts_on' => ['nullable', 'date_format:Y-m-d'],
        ], [
            'title.required' => 'Write what the task is.', 'assigned_to.required' => 'Choose who the task is for.',
            'weekdays.required_if' => 'Choose the days of the week.', 'month_day.required_if' => 'Choose the date of the month.',
        ]);
        $v['details'] = trim((string) ($v['details'] ?? '')) ?: null;
        $v['title'] = trim($v['title']);
        $v['weekdays'] = $v['frequency'] === 'weekly' ? array_values(array_unique(array_map('intval', $v['weekdays'] ?? []))) : null;
        $v['month_day'] = $v['frequency'] === 'monthly' ? (int) $v['month_day'] : null;
        abort_if($v['frequency'] === 'weekly' && ! $v['weekdays'], 422, 'Choose the days of the week.');

        return $v;
    }

    private function present(TaskRepeat $r): array
    {
        return [
            'id' => $r->id, 'title' => $r->title, 'details' => $r->details ?? '', 'priority' => $r->priority,
            'assigned_to' => $r->assigned_to, 'assigned_to_name' => $r->assignee?->name, 'created_by_name' => $r->creator?->name,
            'frequency' => $r->frequency, 'weekdays' => $r->weekdays ?? [], 'month_day' => $r->month_day, 'due_time' => $r->due_time,
            'starts_on' => $r->starts_on?->toDateString(), 'active' => $r->active, 'last_made_on' => $r->last_made_on?->toDateString(),
            'made' => Task::query()->where('repeat_id', $r->id)->count(),
            'done' => Task::query()->where('repeat_id', $r->id)->where('status', 'done')->count(),
        ];
    }

    private function admin(Request $request): User
    {
        $user = $request->user();
        abort_unless($user instanceof User && $user->isFullAdmin(), 403, 'Only an administrator can set repeating tasks.');

        return $user;
    }
}
