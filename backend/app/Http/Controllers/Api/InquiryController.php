<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Inquiry;
use App\Models\InquiryActivity;
use App\Models\Notification;
use App\Models\Task;
use App\Models\TaskEvent;
use App\Models\User;
use App\Services\WorkCalendar;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * Enquiries: client leads that are called, followed up and handed over between users.
 * Every status change / handover is written to inquiry_activities as the call log.
 */
class InquiryController extends Controller
{
    public function index(): JsonResponse
    {
        $inquiries = Inquiry::with(['assignedUser', 'createdByUser'])
            ->orderByDesc('id')
            ->get()
            ->map(fn (Inquiry $inquiry): array => $this->present($inquiry));

        return response()->json(['data' => $inquiries]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $this->validateInquiry($request, true);
        $this->guardPeople($this->people($validated));

        $inquiry = Inquiry::create([
            ...$this->toColumns($validated),
            'inquiry_no' => Inquiry::generateInquiryNo(),
            'status' => $validated['status'] ?? 'new',
            'inquiry_type' => 'phone',
            'priority' => 'normal',
            'received_date' => now()->toDateString(),
            'created_by' => auth()->id(),
        ]);

        $this->log($inquiry, [
            'status' => $inquiry->status,
            ...$this->handoverLog($inquiry),
            'next_follow_up' => $inquiry->next_follow_up,
            'remark' => 'Enquiry created',
        ]);
        $this->notifyHandover($inquiry, $inquiry->assignedIds());

        return response()->json(['data' => $this->present($inquiry->load(['assignedUser', 'createdByUser']))], 201);
    }

    public function show(Inquiry $inquiry): JsonResponse
    {
        $inquiry->load(['assignedUser', 'createdByUser', 'activities.user', 'activities.assignedUser']);

        return response()->json(['data' => $this->present($inquiry, true)]);
    }

    public function update(Request $request, Inquiry $inquiry): JsonResponse
    {
        $validated = $this->validateInquiry($request);
        $beforeStatus = $inquiry->status;
        $beforePeople = $inquiry->assignedIds();
        $this->guardPeople(array_diff($this->people($validated), $beforePeople));

        $inquiry->update($this->toColumns($validated) + (isset($validated['status']) ? ['status' => $validated['status']] : []));

        $statusChanged = $beforeStatus !== $inquiry->status;
        $added = array_values(array_diff($inquiry->assignedIds(), $beforePeople));
        $handedOver = $this->samePeople($beforePeople, $inquiry->assignedIds()) === false;
        if ($statusChanged || $handedOver) {
            $this->log($inquiry, [
                'status' => $statusChanged ? $inquiry->status : null,
                ...($handedOver ? $this->handoverLog($inquiry) : []),
                'remark' => 'Details edited',
            ]);
        }
        $this->notifyHandover($inquiry, $added);
        if ($statusChanged && $inquiry->status === 'won') {
            $this->convertedTask($inquiry);
        }

        return response()->json(['data' => $this->present($inquiry->load(['assignedUser', 'createdByUser']))]);
    }

    /** Log a call: new status, remark, next follow-up date and optional handover in one step. */
    public function logActivity(Request $request, Inquiry $inquiry): JsonResponse
    {
        $validated = $request->validate([
            'status' => ['required', Rule::in(Inquiry::STATUSES)],
            'remark' => 'nullable|string|max:2000',
            'next_follow_up' => 'nullable|date',
            'assigned_to' => 'nullable|integer|exists:users,id',
            'assigned_ids' => 'nullable|array|max:30',
            'assigned_ids.*' => 'integer|exists:users,id',
        ]);

        $beforePeople = $inquiry->assignedIds();
        $beforeStatus = $inquiry->status;
        $people = array_key_exists('assigned_ids', $validated) || array_key_exists('assigned_to', $validated) ? $this->people($validated) : $beforePeople;
        $handedOver = ! $this->samePeople($beforePeople, $people);
        $this->guardPeople(array_diff($people, $beforePeople));

        $inquiry->update([
            'status' => $validated['status'],
            'next_follow_up' => $validated['next_follow_up'] ?? null,
            'contacted_at' => $validated['status'] === 'new' ? $inquiry->contacted_at : now(),
            ...($handedOver ? ['assigned_ids' => $people ?: null, 'assigned_to' => $people[0] ?? null] : []),
        ]);

        $this->log($inquiry, [
            'status' => $validated['status'],
            ...($handedOver ? $this->handoverLog($inquiry) : []),
            'next_follow_up' => $validated['next_follow_up'] ?? null,
            'remark' => $validated['remark'] ?? null,
        ]);
        $this->notifyHandover($inquiry, array_values(array_diff($people, $beforePeople)));
        if ($beforeStatus !== 'won' && $validated['status'] === 'won') {
            $this->convertedTask($inquiry);
        }

        return $this->show($inquiry->fresh());
    }

    /**
     * Converted: a task "Start work" for the people it is handed over to (else the one marking it), due the next day at 6 pm.
     * Made once per enquiry; marking it Converted again does not make another.
     */
    private function convertedTask(Inquiry $inquiry): void
    {
        $by = auth()->user();
        if (! $by instanceof User || Task::query()->where('inquiry_id', $inquiry->id)->exists()) {
            return;
        }
        $doers = User::query()->whereIn('id', $inquiry->assignedIds())->get()
            ->filter(fn (User $u) => $u->is_active !== false && ! $u->isAttendanceStaff())
            ->sortBy(fn (User $u) => array_search((int) $u->id, $inquiry->assignedIds(), true))
            ->pluck('id')->map(fn ($id) => (int) $id)->values()->all();
        $doers = $doers ?: [(int) $by->id];

        $details = implode("\n", array_filter([
            "Enquiry {$inquiry->inquiry_no} converted by {$by->name}.",
            'Client: '.$inquiry->client_name.($inquiry->mobile_no ? " ({$inquiry->mobile_no})" : '').($inquiry->email ? " · {$inquiry->email}" : ''),
            $inquiry->work_categories ? 'Work: '.implode(', ', $inquiry->work_categories) : null,
            $inquiry->source_location ? 'Location: '.$inquiry->source_location : null,
            $inquiry->budget ? 'Rate / budget: '.$inquiry->budget : null,
            $inquiry->notes ? 'Notes: '.$inquiry->notes : null,
            'Next: make the quotation / work order and start the work.',
        ]));
        $due = now(WorkCalendar::ZONE)->addDay()->setTime(18, 0)->utc();

        $task = DB::transaction(function () use ($inquiry, $by, $doers, $details, $due): Task {
            $task = Task::create([
                'title' => mb_strimwidth("Start work: {$inquiry->client_name} ({$inquiry->inquiry_no})", 0, 255, '…'),
                'details' => mb_substr($details, 0, 5000), 'priority' => 'high', 'due_at' => $due, 'status' => 'open',
                'created_by' => $by->id, 'assigned_to' => $doers[0], 'assignees' => $doers, 'inquiry_id' => $inquiry->id,
                'involved' => array_values(array_unique([(int) $by->id, ...$doers])),
            ]);
            TaskEvent::create(['task_id' => $task->id, 'user_id' => $by->id, 'type' => 'created', 'body' => null,
                'data' => ['to' => $doers[0], 'to_name' => $this->namesOf($doers)], 'created_at' => now()]);

            return $task;
        });

        foreach ($doers as $id) {
            if ($id !== (int) $by->id) {
                Notification::create([
                    'user_id' => $id, 'type' => 'task', 'title' => mb_strimwidth('New task from '.$by->name.' · enquiry converted', 0, 250, '…'),
                    'message' => mb_strimwidth($task->title.' · by '.$due->copy()->setTimezone(WorkCalendar::ZONE)->format('d-m-Y h:i a'), 0, 400, '…'),
                    'data' => ['task_id' => $task->id], 'created_at' => now(),
                ]);
            }
        }
    }

    public function destroy(Inquiry $inquiry): JsonResponse
    {
        InquiryActivity::where('inquiry_id', $inquiry->id)->delete();
        $inquiry->delete();

        return response()->json(['message' => 'Enquiry deleted']);
    }

    /** The source is compulsory, except on an old enquiry made before it was asked for */
    private function validateInquiry(Request $request, bool $sourceRequired = false): array
    {
        return $request->validate([
            'client_name' => 'required|string|max:222',
            'mobile_no' => 'nullable|string|max:50',
            'email' => 'nullable|email|max:190',
            'source' => [$sourceRequired ? 'required' : 'nullable', Rule::in(Inquiry::SOURCES)],
            'source_detail' => 'nullable|string|max:200',
            'location' => 'nullable|string|max:222',
            'budget' => 'nullable|string|max:100',
            'company' => 'nullable|in:llp,pvt',
            'gst' => 'nullable|in:excluded,included',
            'work_categories' => 'nullable|array',
            'work_categories.*' => 'string|max:100',
            'notes' => 'nullable|string',
            'assigned_to' => 'nullable|integer|exists:users,id',
            'assigned_ids' => 'nullable|array|max:30',
            'assigned_ids.*' => 'integer|exists:users,id',
            'status' => ['nullable', Rule::in(Inquiry::STATUSES)],
            'next_follow_up' => 'nullable|date',
        ], ['source.required' => 'Choose the source of the enquiry.']);
    }

    /** Map request fields to table columns (location is stored in source_location). */
    private function toColumns(array $validated): array
    {
        return [
            'client_name' => trim($validated['client_name']),
            'mobile_no' => $validated['mobile_no'] ?? null,
            'email' => $validated['email'] ?? null,
            'source' => $validated['source'] ?? null,
            'source_detail' => $validated['source_detail'] ?? null,
            'source_location' => $validated['location'] ?? null,
            'budget' => $validated['budget'] ?? null,
            'company' => $validated['company'] ?? 'llp',
            'gst' => $validated['gst'] ?? 'excluded',
            'work_categories' => array_values(array_unique($validated['work_categories'] ?? [])),
            'notes' => $validated['notes'] ?? null,
            'assigned_ids' => $this->people($validated) ?: null,
            'assigned_to' => $this->people($validated)[0] ?? null,
            'next_follow_up' => $validated['next_follow_up'] ?? null,
        ];
    }

    /** The people it is handed over to: assigned_ids, or the single assigned_to of older screens */
    private function people(array $validated): array
    {
        $ids = $validated['assigned_ids'] ?? (isset($validated['assigned_to']) ? [$validated['assigned_to']] : []);

        return array_values(array_unique(array_map('intval', array_filter($ids))));
    }

    /** Not handed over to someone on leave today (a Super admin may) */
    private function guardPeople(array $ids): void
    {
        $ids = array_diff($ids, [(int) auth()->id()]);
        if ($ids) {
            $availability = app(\App\Services\Availability::class);
            $availability->guard(auth()->user(), $ids, $availability->blocked(\App\Services\WorkCalendar::today(), false));
        }
    }

    private function samePeople(array $a, array $b): bool
    {
        sort($a);
        sort($b);

        return $a === $b;
    }

    /** For the call log: the first person (as before) and the names of all of them */
    private function handoverLog(Inquiry $inquiry): array
    {
        $ids = $inquiry->assignedIds();
        $names = User::query()->whereIn('id', $ids)->get()->sortBy(fn (User $u) => array_search((int) $u->id, $ids, true))->map(fn (User $u) => $u->name)->filter()->implode(', ');

        return ['assigned_to' => $ids[0] ?? null, 'assigned_names' => $names ?: null];
    }

    private function log(Inquiry $inquiry, array $values): void
    {
        InquiryActivity::create([
            'inquiry_id' => $inquiry->id,
            'user_id' => auth()->id(),
            ...$values,
            'created_at' => now(),
        ]);
    }

    /** Tells each person newly given the enquiry (not the one doing it) */
    private function notifyHandover(Inquiry $inquiry, array $userIds): void
    {
        $from = auth()->user()?->name ?: 'A user';
        $others = count($inquiry->assignedIds()) > 1 ? ' (with '.(count($inquiry->assignedIds()) - 1).' more)' : '';
        foreach (array_unique(array_map('intval', $userIds)) as $userId) {
            if (! $userId || $userId === (int) auth()->id()) {
                continue;
            }
            Notification::create([
                'user_id' => $userId,
                'type' => 'inquiry_handover',
                'title' => "Enquiry {$inquiry->inquiry_no} handed over to you{$others}",
                'message' => "{$from} handed over the enquiry from {$inquiry->client_name}"
                    .($inquiry->mobile_no ? " ({$inquiry->mobile_no})" : '').'.',
                'data' => ['inquiry_id' => $inquiry->id],
                'created_at' => now(),
            ]);
        }
    }

    private function present(Inquiry $inquiry, bool $withActivities = false): array
    {
        $data = [
            'id' => $inquiry->id,
            'inquiry_no' => $inquiry->inquiry_no,
            'client_name' => $inquiry->client_name,
            'mobile_no' => $inquiry->mobile_no ?? '',
            'email' => $inquiry->email ?? '',
            'source' => $inquiry->source ?? '',
            'source_detail' => $inquiry->source_detail ?? '',
            'location' => $inquiry->source_location ?? '',
            'budget' => $inquiry->budget ?? '',
            'company' => $inquiry->company === 'pvt' ? 'pvt' : 'llp',
            'gst' => $inquiry->gst === 'included' ? 'included' : 'excluded',
            'work_categories' => $inquiry->work_categories ?? [],
            'notes' => $inquiry->notes ?? '',
            'status' => in_array($inquiry->status, Inquiry::STATUSES, true) ? $inquiry->status : 'new',
            'next_follow_up' => $inquiry->next_follow_up?->toDateString(),
            'received_date' => $inquiry->received_date?->toDateString(),
            'assigned_to' => $inquiry->assigned_to,
            'assigned_ids' => $inquiry->assignedIds(),
            'assigned_to_name' => $this->namesOf($inquiry->assignedIds()) ?: $this->userName($inquiry->assignedUser),
            'created_by_name' => $this->userName($inquiry->createdByUser),
            'created_at' => $inquiry->created_at?->toIso8601String(),
            'updated_at' => $inquiry->updated_at?->toIso8601String(),
        ];

        if ($withActivities) {
            $data['activities'] = $inquiry->activities->map(fn (InquiryActivity $activity): array => [
                'id' => $activity->id,
                'status' => $activity->status,
                'remark' => $activity->remark,
                'next_follow_up' => $activity->next_follow_up?->toDateString(),
                'assigned_to_name' => $activity->assigned_names ?: $this->userName($activity->assignedUser),
                'user_name' => $this->userName($activity->user),
                'created_at' => $activity->created_at?->toIso8601String(),
            ])->values();
        }

        return $data;
    }

    /** "Rohit, Pawan" for the ids, in their order; names looked up once per request */
    private function namesOf(array $ids): ?string
    {
        static $names = null;
        $names ??= User::query()->get()->mapWithKeys(fn (User $u) => [(int) $u->id => $u->name])->all();
        $list = array_filter(array_map(fn ($id) => $names[(int) $id] ?? null, $ids));

        return $list ? implode(', ', $list) : null;
    }

    private function userName(?User $user): ?string
    {
        return $user ? ($user->name ?: null) : null;
    }
}
