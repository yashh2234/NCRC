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
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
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

        return $this->show($inquiry->fresh());
    }

    public function destroy(Inquiry $inquiry): JsonResponse
    {
        InquiryActivity::where('inquiry_id', $inquiry->id)->delete();
        $inquiry->delete();
        File::deleteDirectory($this->filesDir($inquiry->id));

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

    private const MAX_FILES = 20;

    private const OPEN_INLINE = ['pdf' => 'application/pdf', 'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'gif' => 'image/gif', 'webp' => 'image/webp', 'txt' => 'text/plain'];

    /** Adds one file to the enquiry (the page sends several one after another) */
    public function addFile(Request $request, Inquiry $inquiry): JsonResponse
    {
        $request->validate(['file' => ['required', 'file', 'max:51200']], [
            'file.max' => 'The file is larger than 50 MB.',
            'file.uploaded' => 'The file could not be uploaded. It may be larger than the server allows.',
        ]);
        $upload = $request->file('file');
        $ext = strtolower((string) preg_replace('/[^A-Za-z0-9]/', '', (string) $upload->getClientOriginalExtension()));
        $ext = $ext !== '' && strlen($ext) <= 10 ? $ext : 'bin';
        abort_if(in_array($ext, ['php', 'phtml', 'phar', 'exe', 'bat', 'cmd', 'sh', 'js', 'html', 'htm', 'svg'], true), 422, 'This kind of file cannot be attached.');
        $name = mb_substr(trim(str_replace(['/', '\\', "\r", "\n", '"'], ' ', (string) $upload->getClientOriginalName())) ?: 'file.'.$ext, 0, 200);
        $file = Str::random(32).'.'.$ext;

        $inquiry = DB::transaction(function () use ($inquiry, $upload, $file, $name): Inquiry {
            $row = Inquiry::query()->lockForUpdate()->findOrFail($inquiry->id);
            $list = $row->attachments ?? [];
            abort_if(count($list) >= self::MAX_FILES, 422, 'An enquiry can have at most '.self::MAX_FILES.' files.');
            $size = (int) $upload->getSize();
            $upload->move($this->filesDir($row->id), $file);
            $row->update(['attachments' => [...$list, ['file' => $file, 'name' => $name, 'size' => $size, 'by' => auth()->id(), 'at' => now()->toIso8601String()]]]);

            return $row;
        });

        return response()->json(['data' => $this->present($inquiry->load(['assignedUser', 'createdByUser']))], 201);
    }

    /** One file: PDFs, pictures and text open in the browser, everything else downloads */
    public function file(Inquiry $inquiry, string $file): BinaryFileResponse
    {
        $item = collect($inquiry->attachments ?? [])->firstWhere('file', $file);
        $path = $item ? $this->filesDir($inquiry->id).'/'.basename($file) : null;
        abort_unless($path !== null && is_file($path), 404, 'The file is not on the server.');
        $ext = strtolower(pathinfo($file, PATHINFO_EXTENSION));
        $type = self::OPEN_INLINE[$ext] ?? null;

        return response()->file($path, [
            'Content-Type' => $type ?? 'application/octet-stream',
            'Content-Disposition' => ($type ? 'inline' : 'attachment').'; filename="'.(Str::ascii($item['name']) ?: 'file.'.$ext).'"',
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, max-age=3600',
        ]);
    }

    public function removeFile(Inquiry $inquiry, string $file): JsonResponse
    {
        $inquiry = DB::transaction(function () use ($inquiry, $file): Inquiry {
            $row = Inquiry::query()->lockForUpdate()->findOrFail($inquiry->id);
            $row->update(['attachments' => array_values(array_filter($row->attachments ?? [], fn ($a) => $a['file'] !== $file))]);

            return $row;
        });
        File::delete($this->filesDir($inquiry->id).'/'.basename($file));

        return response()->json(['data' => $this->present($inquiry->load(['assignedUser', 'createdByUser']))]);
    }

    private function filesDir(int $id): string
    {
        return storage_path('app/private/inquiries/'.$id);
    }

    private function present(Inquiry $inquiry, bool $withActivities = false): array
    {
        $data = [
            'id' => $inquiry->id,
            'attachments' => array_values(array_map(fn ($a) => ['file' => $a['file'], 'name' => $a['name'], 'size' => (int) ($a['size'] ?? 0)], $inquiry->attachments ?? [])),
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
