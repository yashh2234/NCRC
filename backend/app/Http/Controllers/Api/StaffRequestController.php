<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Notification;
use App\Models\StaffRequest;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Requests: anyone asks the manager (or whoever handles that kind of thing) for an item, a purchase, money, IT
 * help or anything else, with a note and files. The one it goes to approves, rejects or marks it done; both are told.
 */
class StaffRequestController extends Controller
{
    private const MAX_FILES = 10;

    private const OPEN_INLINE = ['pdf' => 'application/pdf', 'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'gif' => 'image/gif', 'webp' => 'image/webp', 'txt' => 'text/plain'];

    private const BLOCKED = ['php', 'phtml', 'phar', 'exe', 'bat', 'cmd', 'sh', 'js', 'html', 'htm', 'svg'];

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $v = $request->validate(['scope' => ['nullable', Rule::in(['mine', 'to_me', 'all'])]]);
        $scope = $v['scope'] ?? 'mine';
        abort_if($scope === 'all' && ! $user->isFullAdmin(), 403, 'Only an admin sees all requests.');

        $rows = StaffRequest::query()->with(['raiser', 'handler'])
            ->when($scope === 'mine', fn ($q) => $q->where('raised_by', $user->id))
            ->when($scope === 'to_me', fn ($q) => $q->where('assigned_to', $user->id))
            ->orderByRaw("CASE WHEN status = 'pending' THEN 0 WHEN status = 'approved' THEN 1 ELSE 2 END")
            ->orderByDesc('id')->limit(500)->get();

        return response()->json([
            'data' => $rows->map(fn (StaffRequest $r) => $this->present($r, $user))->values(),
            'waiting' => StaffRequest::query()->where('assigned_to', $user->id)->where('status', 'pending')->count(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $v = $request->validate([
            'category' => ['required', Rule::in(array_keys(StaffRequest::CATEGORIES))],
            'title' => ['required', 'string', 'max:255'],
            'details' => ['nullable', 'string', 'max:5000'],
            'amount' => ['nullable', 'numeric', 'min:0', 'max:99999999'],
            'needed_by' => ['nullable', 'date'],
            'priority' => ['nullable', Rule::in(['normal', 'urgent'])],
            'assigned_to' => ['required', 'integer', 'exists:users,id'],
            'files' => ['nullable', 'array', 'max:'.self::MAX_FILES],
            'files.*' => ['file', 'max:51200'],
        ], ['title.required' => 'Write what you need.', 'assigned_to.required' => 'Choose who the request goes to.', 'files.*.max' => 'A file can be up to 50 MB.']);
        $to = User::query()->findOrFail($v['assigned_to']);
        abort_if($to->is_active === false, 422, 'This user is not active.');
        abort_if((int) $to->id === (int) $user->id, 422, 'Send the request to someone else.');

        $row = DB::transaction(function () use ($v, $user): StaffRequest {
            return StaffRequest::create([
                'request_no' => StaffRequest::nextNumber(), 'category' => $v['category'], 'title' => trim($v['title']),
                'details' => trim((string) ($v['details'] ?? '')) ?: null, 'amount' => $v['amount'] ?? null, 'needed_by' => $v['needed_by'] ?? null,
                'priority' => $v['priority'] ?? 'normal', 'raised_by' => $user->id, 'assigned_to' => (int) $v['assigned_to'], 'status' => 'pending',
                'history' => [['at' => now()->toIso8601String(), 'by' => $user->name, 'what' => 'Raised the request']],
            ]);
        });
        $this->storeFiles($row, $request->file('files', []), $user);

        $this->notify((int) $row->assigned_to, $row, ($row->priority === 'urgent' ? 'Urgent request' : 'Request').' to approve from '.$user->name,
            $row->title.($row->amount ? ' · ₹'.number_format((float) $row->amount, 2) : ''));

        return response()->json(['data' => $this->present($row->fresh(['raiser', 'handler']), $user)], 201);
    }

    /** The one it is with approves, rejects or marks it done (with a reply); the raiser cancels a pending one */
    public function decide(Request $request, StaffRequest $staffRequest): JsonResponse
    {
        $user = $request->user();
        $r = $staffRequest;
        abort_unless($r->canSee($user), 404);
        $v = $request->validate([
            'status' => ['required', Rule::in(['approved', 'rejected', 'done', 'cancelled', 'pending'])],
            'reply' => ['nullable', 'string', 'max:2000'],
            'assigned_to' => ['nullable', 'integer', 'exists:users,id'],
        ]);
        $reply = trim((string) ($v['reply'] ?? '')) ?: null;
        $status = $v['status'];

        if ($status === 'cancelled') {
            abort_unless((int) $user->id === $r->raised_by || $user->isFullAdmin(), 403, 'Only the one who raised it can cancel it.');
            abort_unless($r->status === 'pending', 422, 'Only a request still waiting can be cancelled.');
        } else {
            abort_unless($r->canDecide($user), 403, 'Only '.($r->handler?->name ?? 'the one it was sent to').' can decide this request.');
            abort_if($status === 'rejected' && $reply === null, 422, 'Write why it is rejected.');
            abort_if($status === 'done' && ! in_array($r->status, ['pending', 'approved'], true), 422, 'This request is already closed.');
        }

        // Passing it on to someone else
        $passedTo = null;
        if ($status === 'pending' && ! empty($v['assigned_to']) && (int) $v['assigned_to'] !== $r->assigned_to) {
            $passedTo = User::query()->findOrFail($v['assigned_to']);
            abort_if($passedTo->is_active === false, 422, 'This user is not active.');
        }

        $what = match (true) {
            $passedTo !== null => 'Passed it on to '.$passedTo->name,
            default => ['approved' => 'Approved', 'rejected' => 'Rejected', 'done' => 'Marked done', 'cancelled' => 'Cancelled', 'pending' => 'Opened again'][$status],
        };
        $r->fill([
            'status' => $status,
            'reply' => $reply ?? $r->reply,
            'decided_by' => in_array($status, ['approved', 'rejected', 'done'], true) ? $user->id : $r->decided_by,
            'decided_at' => in_array($status, ['approved', 'rejected', 'done'], true) ? now() : $r->decided_at,
            'assigned_to' => $passedTo?->id ?? $r->assigned_to,
            'history' => [...($r->history ?? []), ['at' => now()->toIso8601String(), 'by' => $user->name, 'what' => $what, 'note' => $reply]],
        ])->save();

        $title = 'Request '.$r->request_no.': '.strtolower($what).' by '.$user->name;
        if ($passedTo) {
            $this->notify((int) $passedTo->id, $r, 'Request to approve from '.($r->raiser?->name ?? 'someone'), $r->title, $user->id);
        }
        $this->notify($r->raised_by, $r, $title, $r->title.($reply ? ' · '.$reply : ''), $user->id);
        if ($status === 'cancelled') {
            $this->notify($r->assigned_to, $r, $title, $r->title, $user->id);
        }

        return response()->json(['data' => $this->present($r->fresh(['raiser', 'handler']), $user)]);
    }

    public function addFile(Request $request, StaffRequest $staffRequest): JsonResponse
    {
        $user = $request->user();
        abort_unless($staffRequest->canSee($user), 404);
        $request->validate(['file' => ['required', 'file', 'max:51200']], ['file.max' => 'The file is larger than 50 MB.']);
        $this->storeFiles($staffRequest, [$request->file('file')], $user);

        return response()->json(['data' => $this->present($staffRequest->fresh(['raiser', 'handler']), $user)], 201);
    }

    public function file(Request $request, StaffRequest $staffRequest, string $file): BinaryFileResponse
    {
        abort_unless($staffRequest->canSee($request->user()), 404);
        $item = collect($staffRequest->attachments ?? [])->firstWhere('file', $file);
        $path = $item ? $this->dir($staffRequest->id).'/'.basename($file) : null;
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

    /** @param  array<\Illuminate\Http\UploadedFile>  $uploads */
    private function storeFiles(StaffRequest $row, array $uploads, User $user): void
    {
        if (! $uploads) {
            return;
        }
        DB::transaction(function () use ($row, $uploads, $user): void {
            $fresh = StaffRequest::query()->lockForUpdate()->findOrFail($row->id);
            $list = $fresh->attachments ?? [];
            foreach ($uploads as $upload) {
                abort_if(count($list) >= self::MAX_FILES, 422, 'A request can have at most '.self::MAX_FILES.' files.');
                $ext = strtolower((string) preg_replace('/[^A-Za-z0-9]/', '', (string) $upload->getClientOriginalExtension()));
                $ext = $ext !== '' && strlen($ext) <= 10 ? $ext : 'bin';
                abort_if(in_array($ext, self::BLOCKED, true), 422, 'This kind of file cannot be attached.');
                $name = mb_substr(trim(str_replace(['/', '\\', "\r", "\n", '"'], ' ', (string) $upload->getClientOriginalName())) ?: 'file.'.$ext, 0, 200);
                $file = Str::random(32).'.'.$ext;
                $size = (int) $upload->getSize();
                $upload->move($this->dir($fresh->id), $file);
                $list[] = ['file' => $file, 'name' => $name, 'size' => $size, 'by' => $user->id];
            }
            $fresh->update(['attachments' => $list]);
        });
    }

    private function dir(int $id): string
    {
        return storage_path('app/private/requests/'.$id);
    }

    private function notify(int $userId, StaffRequest $r, string $title, string $message, ?int $except = null): void
    {
        if (! $userId || $userId === $except) {
            return;
        }
        Notification::create([
            'user_id' => $userId, 'type' => 'staff_request', 'title' => mb_strimwidth($title, 0, 250, '…'),
            'message' => mb_strimwidth($message, 0, 400, '…'), 'data' => ['request_id' => $r->id], 'created_at' => now(),
        ]);
    }

    private function present(StaffRequest $r, User $user): array
    {
        return [
            'id' => $r->id, 'request_no' => $r->request_no, 'category' => $r->category, 'title' => $r->title, 'details' => $r->details ?? '',
            'amount' => $r->amount !== null ? (float) $r->amount : null, 'needed_by' => $r->needed_by?->toDateString(), 'priority' => $r->priority,
            'status' => $r->status, 'reply' => $r->reply ?? '',
            'raised_by' => $r->raised_by, 'raised_by_name' => $r->raiser?->name, 'assigned_to' => $r->assigned_to, 'assigned_to_name' => $r->handler?->name,
            'decided_at' => $r->decided_at?->toIso8601String(), 'created_at' => $r->created_at?->toIso8601String(),
            'attachments' => array_values(array_map(fn ($a) => ['file' => $a['file'], 'name' => $a['name'], 'size' => (int) ($a['size'] ?? 0)], $r->attachments ?? [])),
            'history' => $r->history ?? [],
            'can_decide' => $r->canDecide($user) && in_array($r->status, ['pending', 'approved'], true),
            'can_cancel' => ((int) $user->id === $r->raised_by || $user->isFullAdmin()) && $r->status === 'pending',
        ];
    }
}
