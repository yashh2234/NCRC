<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Attendance;
use App\Models\Notification;
use App\Models\User;
use App\Models\WfhRequest;
use App\Services\AdminAlert;
use App\Services\AttendanceBook;
use App\Services\WorkCalendar;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Urgent work from home: asked at check in when the user is away from the office. The user is not checked in;
 * once a full admin approves, the software opens for the rest of that day. The day shows "WFH" and counts as
 * neither present nor absent.
 */
class WfhController extends Controller
{
    public function __construct(private AttendanceBook $book) {}

    public function ask(Request $request): JsonResponse
    {
        $user = $this->user($request);
        abort_if($user->isAttendanceStaff(), 403, 'Staff check in at the office only.');
        abort_if($user->isPmc(), 403, 'You can check in from any place.');
        $v = $request->validate([
            'reason' => ['required', 'string', 'max:1000'],
            'lat' => ['nullable', 'numeric', 'between:-90,90'],
            'lng' => ['nullable', 'numeric', 'between:-180,180'],
            'accuracy' => ['nullable', 'numeric', 'min:0', 'max:10000000'],
        ], ['reason.required' => 'Write what urgent work you need to do from home.']);
        abort_unless($this->book->people()->contains('id', $user->id), 422, 'Attendance is not kept for you.');
        $today = WorkCalendar::today();

        $row = DB::transaction(function () use ($user, $today, $v): WfhRequest {
            User::query()->whereKey($user->id)->lockForUpdate()->first();
            abort_if(Attendance::query()->where('user_id', $user->id)->whereNull('check_out_at')->exists(), 422, 'You are checked in already.');
            $open = WfhRequest::query()->where('user_id', $user->id)->where('date', $today)->whereIn('status', ['pending', 'approved'])->first();
            abort_if($open !== null, 422, $open?->status === 'approved' ? 'Work from home is approved for today already.' : 'Your request is already waiting for approval.');
            abort_if(WfhRequest::query()->where('user_id', $user->id)->where('date', $today)->where('status', 'rejected')->exists(), 422,
                'Work from home was not approved for today. Check in from the office or a site.');

            return WfhRequest::create([
                'user_id' => $user->id, 'date' => $today, 'reason' => trim($v['reason']),
                'lat' => $v['lat'] ?? null, 'lng' => $v['lng'] ?? null,
                'accuracy' => isset($v['accuracy']) ? (int) round((float) $v['accuracy']) : null, 'status' => 'pending',
            ]);
        });

        AdminAlert::send('team_wfh', "{$user->name} asks to work from home", trim($v['reason']), ['user_id' => $user->id, 'wfh_id' => $row->id], $user->id);

        return response()->json(['data' => $row->toApi()], 201);
    }

    /** The user takes back a request still waiting, e.g. to check in from the office after all */
    public function cancel(Request $request, WfhRequest $wfh): JsonResponse
    {
        $user = $this->user($request);
        abort_unless($wfh->user_id === $user->id, 403);
        abort_unless($wfh->status === 'pending', 422, 'This request was already decided.');
        $wfh->update(['status' => 'cancelled']);

        return response()->json(['data' => $wfh->toApi()]);
    }

    /** Full admins: the requests of a day (default today), waiting ones first */
    public function index(Request $request): JsonResponse
    {
        $this->admin($request);
        $request->validate(['date' => ['nullable', 'date_format:Y-m-d']]);
        $date = $request->query('date') ?: WorkCalendar::today();
        $rows = WfhRequest::query()->with(['user', 'decider'])->where('date', $date)->where('status', '!=', 'cancelled')
            ->orderByRaw("status = 'pending' desc")->orderByDesc('id')->get();

        return response()->json(['data' => $rows->map(fn (WfhRequest $r) => $r->toApi())->values()]);
    }

    public function decide(Request $request, WfhRequest $wfh): JsonResponse
    {
        $admin = $this->admin($request);
        $v = $request->validate(['approve' => ['required', 'boolean'], 'remark' => ['nullable', 'string', 'max:500']]);
        $approve = (bool) $v['approve'];
        $remark = trim((string) ($v['remark'] ?? '')) ?: null;
        abort_if(! $approve && $remark === null, 422, 'Write why it is not approved.');

        $done = WfhRequest::query()->whereKey($wfh->id)->where('status', 'pending')->update([
            'status' => $approve ? 'approved' : 'rejected', 'decided_by' => $admin->id, 'decided_at' => now(), 'remark' => $remark, 'updated_at' => now(),
        ]);
        abort_unless($done, 422, 'This request was already decided or cancelled.');
        $wfh->refresh();

        Notification::create([
            'user_id' => $wfh->user_id, 'type' => 'attendance',
            'title' => $approve ? 'Work from home approved' : 'Work from home not approved',
            'message' => mb_strimwidth($approve
                ? "{$admin->name} approved it. You can work for the rest of today.".($remark ? " · {$remark}" : '')
                : "{$admin->name}: {$remark}. Check in from the office or a site.", 0, 400, '…'),
            'data' => ['wfh_id' => $wfh->id], 'created_at' => now(),
        ]);

        return response()->json(['data' => $wfh->load(['user', 'decider'])->toApi()]);
    }

    private function admin(Request $request): User
    {
        $user = $this->user($request);
        abort_unless($user->isFullAdmin(), 403, 'Only a full administrator can decide work from home.');

        return $user;
    }

    private function user(Request $request): User
    {
        $user = $request->user();
        abort_unless($user instanceof User, 401);

        return $user;
    }
}
