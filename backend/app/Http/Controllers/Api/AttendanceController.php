<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Attendance;
use App\Models\AttendanceOverride;
use App\Models\AttendanceCorrection;
use App\Models\HrSetting;
use App\Models\PmcProject;
use App\Models\User;
use App\Models\WfhRequest;
use App\Services\AdminAlert;
use App\Services\AttendanceBook;
use App\Services\WorkCalendar;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/** A user's own attendance: check in / out, month, correction requests. */
class AttendanceController extends Controller
{
    public function __construct(private AttendanceBook $book) {}

    public function status(Request $request): JsonResponse
    {
        $user = $request->user();
        $this->book->closeForgotten($user->id);
        $today = WorkCalendar::today();
        $rows = Attendance::query()->where('user_id', $user->id)->where('date', $today)->orderBy('check_in_at')->get();
        $last = Attendance::query()->where('user_id', $user->id)->where('date', '<', $today)->latest('date')->latest('id')->first();

        return response()->json(['data' => [
            'date' => $today,
            'checked_in' => $rows->contains(fn (Attendance $a) => $a->check_out_at === null && $a->approval !== 'rejected'),
            // Checked in without location: waiting for an approver (pending), or the last one turned down (rejected, with why)
            'approval' => $rows->last()?->approval,
            'approval_remark' => $rows->last()?->approval_remark,
            // That check in was a site visit (with location): it waits for approval only for pay, pages stay open
            'approval_site' => $rows->last()?->in_lat !== null,
            'seconds' => $this->book->worked($rows),
            'spells' => $rows->map(fn (Attendance $a) => $this->book->present($a)),
            // The last day ended without a check out: the user can ask for a correction
            'forgot_on' => $last?->auto_closed && ! $last->no_timing && ! $user->isPmc() ? $last->date->toDateString() : null,
            'kept' => $this->book->people()->contains('id', $user->id),
            // The app shows the check in popup and does not let it be closed
            'must_check_in' => $this->book->mustCheckIn($user),
            // An admin marked today by hand: shown in the app above the check in / out buttons
            'marked' => ($mark = AttendanceOverride::query()->where('user_id', $user->id)->where('date', $today)->first())
                ? ['code' => $mark->code, 'reason' => $mark->reason, 'by' => User::query()->whereKey($mark->created_by)->value('name')] : null,
            // Urgent work from home asked today (the latest), and whether the app must ask "site or WFH" away from the office
            'wfh' => WfhRequest::query()->with('decider')->where('user_id', $user->id)->where('date', $today)->where('status', '!=', 'cancelled')->latest('id')->first()?->toApi(),
            // Job role PMC: checked only once one of their projects has a site location (then the office or a site)
            'office' => $user->isPmc() && ($sites = $this->sitesForApp($user)) === [] ? null : $this->officeForApp(),
            // Sites of the PMC projects the user is assigned to: checking in there counts as being at the office
            'sites' => $sites ?? $this->sitesForApp($user),
            // Job role Staff: location only (no photo, note, site visit or work from home), checking in at the office
            'gps_only' => $user->isAttendanceStaff() || $user->isPmc(),
            // Job role PMC: the same from any place, and no times or hours are shown
            'no_timing' => $user->isPmc(),
            // Office end on a working day without leave: a check out before it asks "check out early?" with a reason.
            // Job role Staff and PMC: only check in and check out, no question
            'office_end' => $user->isPmc() || $user->isAttendanceStaff() ? null : $this->officeEndToday($user->id, $today),
            // No check out on an earlier day: its time is typed before checking in
            'missed_out' => ! $user->isPmc() && ($missed = $this->book->missedCheckOut($user->id)) ? [
                'id' => $missed->id, 'date' => $missed->date->toDateString(), 'check_in_at' => $missed->check_in_at->toIso8601String(),
            ] : null,
        ]]);
    }

    public function punch(Request $request): JsonResponse
    {
        $values = $request->validate([
            'action' => ['required', 'in:in,out'],
            'lat' => ['nullable', 'numeric', 'between:-90,90'],
            'lng' => ['nullable', 'numeric', 'between:-180,180'],
            'accuracy' => ['nullable', 'numeric', 'min:0', 'max:10000000'],
            'note' => ['nullable', 'string', 'max:250'],
            // Away from the office or without location: "site" (a site / client visit, with the place in the note)
            'mode' => ['nullable', 'in:office,site'],
            // From the phone app: a photo taken with the front camera, as a data URL
            'selfie' => ['nullable', 'string', 'max:3000000'],
            // The time the user left on a day they forgot to check out, typed before checking in
            'missed_out' => ['nullable', 'date_format:H:i'],
        ]);
        $user = $request->user();
        // Work from home approved for today: the day stays WFH (not present), so no check in
        abort_if($values['action'] === 'in' && WfhRequest::query()->where('user_id', $user->id)->where('date', WorkCalendar::today())->where('status', 'approved')->exists(), 422,
            'Work from home is approved for you today, so you do not check in. The day counts as WFH, not present.');
        // Job role Staff: location only, no photo, note or site visit; checking in only at the office
        if ($user->isAttendanceStaff()) {
            // A note only as the reason for checking out early
            if ($values['action'] === 'in') {
                unset($values['note']);
            }
            unset($values['selfie'], $values['mode']);
            // Checking out works without location (GPS off or not found): only the check in must be at the office
            abort_unless($values['action'] === 'out' || isset($values['lat'], $values['lng']), 422, 'Turn on the location and try again.');
            abort_if($values['action'] === 'in' && $this->book->atOffice((float) $values['lat'], (float) $values['lng'], isset($values['accuracy']) ? (int) round((float) $values['accuracy']) : null) === false,
                422, 'You are not at the office. Check in when you reach the office.');
        }
        // Job role PMC: the location is always needed; away from the office and from every site of theirs (once one
        // has a location) the check in waits for approval
        if ($user->isPmc()) {
            unset($values['selfie'], $values['mode'], $values['note']);
            abort_unless($values['action'] === 'out' || isset($values['lat'], $values['lng']), 422, 'Turn on the location and try again.');
        }
        $typed = $values['action'] === 'in' && ! $user->isPmc() ? $this->typeMissedOut($user, $values['missed_out'] ?? null) : null;
        // Check in / out is by location only: a photo sent by an older app is not kept
        $selfie = null;
        $located = isset($values['lat'], $values['lng']);
        abort_if($values['action'] === 'in' && ! $located && blank($values['note'] ?? null), 422, 'Allow the location, or write where you are working today.');
        // Away from the office (or no location) a check in is a site visit; working from home is asked for instead.
        // At the site of a PMC project the user is assigned to counts as at the office.
        $accuracy = isset($values['accuracy']) ? (int) round((float) $values['accuracy']) : null;
        $atSite = $located && $this->book->atSite($user->id, (float) $values['lat'], (float) $values['lng'], $accuracy) !== null;
        $away = $user->isPmc()
            ? $located && ! $atSite && $this->sitesForApp($user) !== [] && $this->book->atOffice((float) $values['lat'], (float) $values['lng'], $accuracy) !== true
            : ! $atSite && ($located ? $this->book->atOffice((float) $values['lat'], (float) $values['lng'], $accuracy) === false : $this->book->hasOffice());
        if ($user->isPmc() && $away && $values['action'] === 'in') {
            $values['note'] = 'Not at the office or a project site';
        }
        abort_if($values['action'] === 'in' && $away && ! $user->isPmc() && (($values['mode'] ?? null) !== 'site' || blank($values['note'] ?? null)), 422,
            'You are away from the office. Choose "At site / client visit" and write the place, or ask to work from home.');

        $row = $this->book->punch($request->user(), $values['action'], [
            'lat' => $located ? (float) $values['lat'] : null,
            'lng' => $located ? (float) $values['lng'] : null,
            'accuracy' => $located && isset($values['accuracy']) ? (int) round((float) $values['accuracy']) : null,
            'note' => $values['note'] ?? null,
        ], $request->ip());
        if ($selfie !== null) {
            $side = $values['action'] === 'in' ? 'in' : 'out';
            $path = 'attendance-selfies/'.$row->date->format('Y-m').'/'.$row->id.'-'.$side.'-'.Str::random(8).'.jpg';
            Storage::disk('local')->put($path, $selfie);
            $row->forceFill(["{$side}_selfie" => $path])->save();
        }

        $side = $values['action'] === 'in' ? 'in' : 'out';
        $time = ($side === 'in' ? $row->check_in_at : $row->check_out_at)->setTimezone(WorkCalendar::ZONE)->format('H:i');
        // No location (GPS off or not working), or a site / client visit away from the office: the check in waits for
        // an approver, and the day counts (and is paid) only once approved
        if ($side === 'in' && (! $located || $away)) {
            $row->forceFill(['approval' => 'pending'])->save();
            $this->book->askApproval($row, $user, $located);
        } elseif ($side === 'in') {
            // At the office (job role PMC: anywhere): today's repeating tasks are given now
            $this->giveRepeatingTasks($user);
        }
        AdminAlert::send('team_'.$side, "{$user->name} checked {$side} {$time}", $this->book->placeText($row, $side), ['user_id' => $user->id], $user->id);
        if ($side === 'in' && ($late = $this->book->lateBy($row))) {
            $start = HrSetting::values()['office_start'];
            AdminAlert::send('team_late', "{$user->name} is late: in at {$time}",
                ($late >= 60 ? intdiv($late, 60).' h '.($late % 60).' min' : "{$late} min").' after '.$start, ['user_id' => $user->id], $user->id);
        }
        if ($side === 'out' && ($early = $this->book->earlyBy($row))) {
            $end = HrSetting::values()['office_end'];
            $reason = trim((string) ($values['note'] ?? ''));
            AdminAlert::send('team_early', "{$user->name} left early: out at {$time}",
                ($early >= 60 ? intdiv($early, 60).' h '.($early % 60).' min' : "{$early} min").' before '.$end.($reason !== '' ? " · Reason: {$reason}" : ''), ['user_id' => $user->id], $user->id);
        }
        if ($typed) {
            AdminAlert::send('team_missed', "{$user->name} typed a missed check out",
                "{$typed->date->format('d-m-Y')}: left at {$typed->check_out_at->setTimezone(WorkCalendar::ZONE)->format('H:i')} (entered later)", ['user_id' => $user->id], $user->id);
        }

        return response()->json(['data' => $this->book->present($row)]);
    }

    /** @return list<array{name: string, lat: float, lng: float, radius: int}> */
    private function sitesForApp(User $user): array
    {
        return PmcProject::sites($user->id)->map(fn (PmcProject $p) => [
            'name' => (string) $p->short_name, 'lat' => (float) $p->site_lat, 'lng' => (float) $p->site_lng, 'radius' => (int) $p->site_radius,
        ])->values()->all();
    }

    /** The office location, so the app knows when to ask "site visit or work from home"; null when not set */
    private function officeForApp(): ?array
    {
        $s = HrSetting::values();

        return isset($s['office_lat'], $s['office_lng']) && $s['office_lat'] !== null
            ? ['lat' => (float) $s['office_lat'], 'lng' => (float) $s['office_lng'], 'radius' => (int) ($s['office_radius'] ?? 100)] : null;
    }

    /** Before checking in: the check out time of the last day that had none, typed by the user */
    private function typeMissedOut(User $user, ?string $time): ?Attendance
    {
        $this->book->closeForgotten($user->id);
        $missed = $this->book->missedCheckOut($user->id);
        if (! $missed) {
            return null;
        }
        abort_if(blank($time), 422, 'You did not check out on '.$missed->date->format('d-m-Y').'. Enter the time you left that day.');
        $out = Carbon::parse($missed->date->toDateString().' '.$time, WorkCalendar::ZONE);
        $in = $missed->check_in_at->copy()->setTimezone(WorkCalendar::ZONE);
        abort_unless($out->gt($in), 422, 'The time you left must be after you checked in that day ('.$in->format('H:i').').');
        $missed->update(['check_out_at' => $out, 'out_entered' => true]);

        return $missed;
    }

    /** The punch photo: for the user and for administrators only */
    public function selfie(Request $request, Attendance $attendance, string $side)
    {
        abort_unless(in_array($side, ['in', 'out'], true), 404);
        $user = $request->user();
        abort_unless((int) $attendance->user_id === (int) $user->id || $user->isFullAdmin(), 403);
        $path = $attendance->{"{$side}_selfie"};
        abort_unless($path && Storage::disk('local')->exists($path), 404);

        return response(Storage::disk('local')->get($path), 200, ['Content-Type' => 'image/jpeg', 'Cache-Control' => 'private, max-age=86400']);
    }

    private function selfieImage(string $dataUrl): string
    {
        abort_unless(preg_match('#^data:image/(jpeg|png|webp);base64,#', $dataUrl, $m), 422, 'The photo could not be read. Take it again.');
        $bytes = base64_decode(substr($dataUrl, strlen($m[0])), true);
        abort_unless($bytes !== false && strlen($bytes) <= 2 * 1024 * 1024 && @getimagesizefromstring($bytes) !== false, 422, 'The photo could not be read. Take it again.');

        return $bytes;
    }

    public function month(Request $request): JsonResponse
    {
        [$from, $to] = self::monthRange($request);
        $user = $request->user();
        $this->book->closeForgotten($user->id);
        $spells = Attendance::query()->where('user_id', $user->id)->whereBetween('date', [$from, $to])->orderBy('check_in_at')->get();

        return response()->json(['data' => [
            'days' => array_values($this->book->days([$user->id], $from, $to)[$user->id] ?? []),
            'spells' => $spells->map(fn (Attendance $a) => $this->book->present($a)),
            'corrections' => AttendanceCorrection::query()->with('decider')->where('user_id', $user->id)->whereBetween('date', [$from, $to])->latest('id')->get()
                ->map(fn (AttendanceCorrection $c) => self::presentCorrection($c)),
        ]]);
    }

    /** Asks for other check in / check out times of a day. */
    public function requestCorrection(Request $request): JsonResponse
    {
        $values = $request->validate([
            'date' => ['required', 'date_format:Y-m-d'],
            'check_in' => ['required', 'date_format:H:i'],
            'check_out' => ['nullable', 'date_format:H:i'],
            'reason' => ['required', 'string', 'max:480'],
        ]);
        $user = $request->user();
        abort_if($user->isSuperAdmin(), 403, 'Attendance is kept for users only.');
        $today = WorkCalendar::today();
        abort_if($values['date'] > $today, 422, 'This day has not come yet.');
        abort_if($values['date'] < Carbon::parse($today)->subDays(45)->toDateString(), 422, 'A correction can be asked for up to 45 days back.');

        $at = fn (string $time) => Carbon::parse("{$values['date']} {$time}", WorkCalendar::ZONE)->utc();
        $in = $at($values['check_in']);
        $out = filled($values['check_out'] ?? null) ? $at($values['check_out']) : null;
        abort_if($out === null && $values['date'] < $today, 422, 'Enter the check out time too.');
        // A shift that went past midnight
        if ($out && $out->lte($in)) {
            $out->addDay();
        }
        abort_if($in->isFuture() || $out?->isFuture(), 422, 'This time has not come yet.');
        abort_if(AttendanceCorrection::query()->where('user_id', $user->id)->where('date', $values['date'])->where('status', 'pending')->exists(),
            422, 'A correction for this day is already waiting.');

        $row = AttendanceCorrection::create([
            'user_id' => $user->id, 'date' => $values['date'], 'check_in_at' => $in, 'check_out_at' => $out, 'reason' => $values['reason'], 'status' => 'pending',
        ]);
        foreach (AttendanceBook::admins() as $admin) {
            if ($admin->id !== $user->id) {
                $this->book->notify($admin->id, 'Attendance correction to check', "{$user->name} · {$row->date->format('d-m-Y')} · {$values['reason']}");
            }
        }

        return response()->json(['data' => self::presentCorrection($row)], 201);
    }

    public function withdrawCorrection(Request $request, AttendanceCorrection $correction): JsonResponse
    {
        abort_unless($correction->user_id === $request->user()->id, 403);
        $done = AttendanceCorrection::query()->whereKey($correction->id)->where('status', 'pending')->update(['status' => 'cancelled', 'updated_at' => now()]);
        abort_unless($done, 422, 'This request was already decided.');

        return response()->json(['message' => 'Request withdrawn']);
    }

    /** @return array{0: string, 1: string} first and last date of ?month=YYYY-MM */
    public static function monthRange(Request $request): array
    {
        $request->validate(['month' => ['nullable', 'date_format:Y-m']]);
        $first = Carbon::parse(($request->query('month') ?: now(WorkCalendar::ZONE)->format('Y-m')).'-01', 'UTC');

        return [$first->toDateString(), $first->copy()->endOfMonth()->toDateString()];
    }

    public static function presentCorrection(AttendanceCorrection $c): array
    {
        return [
            'id' => $c->id, 'user_id' => $c->user_id, 'user_name' => $c->relationLoaded('user') ? $c->user?->name : null,
            'date' => $c->date->toDateString(),
            'check_in_at' => $c->check_in_at->toIso8601String(), 'check_out_at' => $c->check_out_at?->toIso8601String(),
            'reason' => $c->reason, 'status' => $c->status, 'remark' => $c->remark,
            'decided_by' => $c->relationLoaded('decider') ? $c->decider?->name : null,
            'created_at' => $c->created_at?->toIso8601String(),
        ];
    }

    /** The office end time ("HH:mm") when today is a working day without leave for the user, else null */
    private function officeEndToday(int $userId, string $today): ?string
    {
        $day = $this->book->days([$userId], $today, $today)[$userId][$today] ?? null;
        if (! $day || $day['off'] !== null || $day['leave'] !== null) {
            return null;
        }

        return HrSetting::values()['office_end'] ?? '19:00';
    }

    /** Today's copies of the user's repeating tasks; a problem there must not stop the check in */
    private function giveRepeatingTasks(User $user): void
    {
        try {
            app(\App\Services\TaskRepeater::class)->forUser($user);
        } catch (\Throwable $e) {
            report($e);
        }
    }
}
