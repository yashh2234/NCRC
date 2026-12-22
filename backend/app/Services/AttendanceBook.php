<?php

namespace App\Services;

use App\Models\Attendance;
use App\Models\AttendanceOverride;
use App\Models\AttendanceCorrection;
use App\Models\Notification;
use App\Models\PmcProject;
use App\Models\User;
use App\Models\WfhRequest;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/** Check in / check out and what each day of a user counts as. */
class AttendanceBook
{
    public function __construct(private WorkCalendar $calendar, private LeaveBook $leaves) {}

    /** @param array{lat?: ?float, lng?: ?float, accuracy?: ?int, note?: ?string} $place */
    public function punch(User $user, string $action, array $place, ?string $ip): Attendance
    {
        abort_if($user->isSuperAdmin(), 403, 'Attendance is kept for users only.');
        $this->closeForgotten($user->id);

        return DB::transaction(function () use ($user, $action, $place, $ip): Attendance {
            // Two clicks (or two tabs) at the same moment
            User::query()->whereKey($user->id)->lockForUpdate()->first();
            $open = Attendance::query()->where('user_id', $user->id)->whereNull('check_out_at')->latest('id')->first();
            $side = $action === 'in' ? 'in' : 'out';
            $values = [
                "{$side}_lat" => $place['lat'] ?? null, "{$side}_lng" => $place['lng'] ?? null, "{$side}_accuracy" => $place['accuracy'] ?? null,
                "{$side}_ip" => $ip, "{$side}_note" => $place['note'] ?? null,
            ];

            if ($action === 'in') {
                abort_if($open !== null, 422, 'You are already checked in.');

                return Attendance::create(['user_id' => $user->id, 'date' => WorkCalendar::today(), 'check_in_at' => now()] + $values);
            }
            abort_if($open === null, 422, 'You are not checked in.');
            $open->update(['check_out_at' => now()] + $values);

            return $open;
        });
    }

    /** A check out that was forgotten ends at the office closing time of that day (or at the check in, if that was later). */
    public function closeForgotten(?int $userId = null): int
    {
        $open = Attendance::query()->whereNull('check_out_at')->where('date', '<', WorkCalendar::today())
            ->when($userId, fn ($q) => $q->where('user_id', $userId))->get();
        $officeEnd = $this->calendar->settings()['office_end'] ?? '19:00';
        foreach ($open as $row) {
            $end = Carbon::parse($row->date->toDateString().' '.$officeEnd, WorkCalendar::ZONE);
            $row->update(['check_out_at' => $end->gt($row->check_in_at) ? $end : $row->check_in_at, 'auto_closed' => true]);
        }

        return $open->count();
    }

    /** @return Collection<int, User> the users whose attendance is kept */
    public function people(): Collection
    {
        $hidden = array_map('intval', $this->calendar->settings()['hidden_users']);

        return User::query()->staff()->where(fn ($q) => $q->whereNull('is_active')->orWhere('is_active', true))
            ->when($hidden, fn ($q) => $q->whereNotIn('id', $hidden))
            ->orderBy('firstname')->orderBy('lastname')->get()
            ->filter(fn (User $u) => $u->name !== '' && ! $u->isSuperAdmin())->values();
    }

    /**
     * Every day of the range for each user.
     *
     * @param  int[]  $userIds
     * @return array<int, array<string, array>> user id => date => day
     */
    public function days(array $userIds, string $from, string $to): array
    {
        $today = WorkCalendar::today();
        // When attendance began to be kept: a correction of an earlier day does not move that back
        $kept = Attendance::query()->min('created_at');
        $started = min(array_filter([
            substr((string) Attendance::query()->whereNull('correction_id')->min('date'), 0, 10),
            $kept ? Carbon::parse($kept)->setTimezone(WorkCalendar::ZONE)->toDateString() : '',
        ]) ?: ['9999-12-31']);
        $since = User::query()->whereIn('id', $userIds)->pluck('created_at', 'id');

        $spells = Attendance::query()->whereIn('user_id', $userIds)->whereBetween('date', [$from, $to])->orderBy('check_in_at')->get()
            ->groupBy(fn (Attendance $a) => $a->user_id.'|'.$a->date->toDateString());
        $holidays = $this->calendar->holidays($from, $to);
        $picks = $this->calendar->optionalPicks($from, $to);
        $leaves = $this->leaves->approvedByDay($from, $to);
        $officeStart = $this->calendar->settings()['office_start'] ?? '10:00';
        // Fewer worked hours than this on a working day = half day (0 = off)
        $halfDaySeconds = (int) round((float) ($this->calendar->settings()['half_day_hours'] ?? 0) * 3600);
        // Urgent work from home approved by an admin: no check in that day
        $homes = WfhRequest::query()->with('decider')->whereIn('user_id', $userIds)->whereBetween('date', [$from, $to])->where('status', 'approved')->get()
            ->keyBy(fn (WfhRequest $w) => $w->user_id.'|'.$w->date->toDateString());

        $result = [];
        foreach ($userIds as $id) {
            $joined = isset($since[$id]) ? Carbon::parse($since[$id])->setTimezone(WorkCalendar::ZONE)->toDateString() : null;
            foreach (WorkCalendar::dates($from, $to) as $date) {
                // A check in turned down does not count; one without location waits for approval
                $rows = $spells->get("{$id}|{$date}", collect())->reject(fn (Attendance $a) => $a->approval === 'rejected')->values();
                $waiting = $rows->isNotEmpty() && $rows->every(fn (Attendance $a) => $a->approval === 'pending');
                $leave = $leaves[$id][$date] ?? null;
                $closed = $holidays[$date] ?? $picks[$id][$date] ?? null;
                $off = $closed !== null ? 'holiday' : ($this->calendar->isWeeklyOff($date) ? 'weekly_off' : null);

                $status = match (true) {
                    $rows->isNotEmpty() && $leave && ! $leave['half'] && ! $leave['counts_present'] => 'leave',
                    $waiting => 'waiting',
                    $rows->isNotEmpty() => 'present',
                    $off !== null => $off,
                    $leave !== null && $leave['counts_present'] && ! $leave['half'] => 'on_duty',
                    $leave !== null && ! $leave['half'] => 'leave',
                    $leave !== null => $date < $today ? 'half_leave' : ($date === $today ? 'not_in' : 'half_leave'),
                    $date > $today => 'future',
                    // Before attendance was kept, or before this user was added, nobody was absent
                    $date < $started || ($joined && $date < $joined) => 'none',
                    $date === $today => 'not_in',
                    default => 'absent',
                };

                $home = $rows->isEmpty() ? $homes->get("{$id}|{$date}") : null;
                // Neither present nor absent; a leave or a holiday stays as it is, with the WFH noted
                if ($home && in_array($status, ['not_in', 'absent'], true)) {
                    $status = 'wfh';
                }

                $worked = $this->worked($rows);
                // Half day by hours: a finished working day (past, or every spell checked out) without leave on it
                $finished = $date < $today || ($rows->isNotEmpty() && $rows->every(fn (Attendance $a) => $a->check_out_at !== null));
                // Checked in as job role PMC: a full day whatever the time
                $noTiming = $rows->contains('no_timing', true);
                $short = ! $noTiming && $status === 'present' && $off === null && $leave === null && $halfDaySeconds > 0 && $finished && $worked < $halfDaySeconds;
                $firstIn = $rows->first()?->check_in_at;
                $late = null;
                if ($firstIn && ! $noTiming && $off === null && $officeStart) {
                    $minutes = (int) floor(Carbon::parse($date.' '.$officeStart, WorkCalendar::ZONE)->diffInMinutes($firstIn, false));
                    $late = $minutes > 0 ? $minutes : null;
                }

                $result[$id][$date] = [
                    'date' => $date,
                    'status' => $status,
                    'off' => $off,
                    'off_name' => $closed ?? ($off ? 'Weekly off' : null),
                    'leave' => $leave,
                    'in' => $rows->first()?->check_in_at->toIso8601String(),
                    'out' => $rows->isNotEmpty() && $rows->every(fn (Attendance $a) => $a->check_out_at !== null) ? $rows->max('check_out_at')->toIso8601String() : null,
                    'seconds' => $worked,
                    'short' => $short,
                    'late' => $late,
                    'no_timing' => $noTiming,
                    'auto_closed' => $rows->contains(fn (Attendance $r) => $r->auto_closed && ! $r->out_entered),
                    'out_entered' => $rows->contains('out_entered', true),
                    'corrected' => $rows->contains(fn (Attendance $a) => $a->correction_id !== null),
                    'no_location' => $rows->contains(fn (Attendance $a) => $a->in_lat === null && $a->correction_id === null),
                    'wfh' => $home ? ['by' => $home->decider?->name, 'reason' => $home->reason] : null,
                    // Checked in at a site / client visit and not checked out yet (a site check in has a location and an approval)
                    'on_site' => ($last = $rows->last()) !== null && $last->check_out_at === null && $last->in_lat !== null && $last->approval !== null,
                ];
            }
        }

        return $result;
    }

    /** Work after this time (Indian time) of the day does not count: the worked hours stop at 7 pm */
    public const DAY_ENDS_AT = '19:00';

    /** Seconds between check in and check out, up to 7 pm of that day; a spell still open counts till now. None for job role PMC */
    public function worked(Collection $spells): int
    {
        return (int) $spells->reject(fn (Attendance $a) => $a->no_timing)->sum(function (Attendance $a): int {
            $end = ($a->check_out_at ?? now())->getTimestamp();
            $cap = Carbon::parse($a->date->toDateString().' '.self::DAY_ENDS_AT, WorkCalendar::ZONE)->getTimestamp();

            return max(0, min($end, $cap) - $a->check_in_at->getTimestamp());
        });
    }

    public function present(Attendance $a): array
    {
        return [
            'id' => $a->id,
            'date' => $a->date->toDateString(),
            'check_in_at' => $a->check_in_at->toIso8601String(),
            'check_out_at' => $a->check_out_at?->toIso8601String(),
            'in' => $this->place($a, 'in'),
            'out' => $a->check_out_at ? $this->place($a, 'out') : null,
            'auto_closed' => $a->auto_closed && ! $a->out_entered,
            'out_entered' => (bool) $a->out_entered,
            'corrected' => $a->correction_id !== null,
            // Without location: waiting for approval, approved or turned down (null: a normal check in)
            'approval' => $a->approval,
            'approval_remark' => $a->approval_remark,
        ];
    }

    private function place(Attendance $a, string $side): array
    {
        $lat = $a->{"{$side}_lat"};
        $lng = $a->{"{$side}_lng"};
        $s = $this->calendar->settings();
        $meters = $lat !== null && $lng !== null && $s['office_lat'] !== null && $s['office_lng'] !== null
            ? $this->distance((float) $s['office_lat'], (float) $s['office_lng'], $lat, $lng) : null;

        // The phone's own error counts in the user's favour, up to the office radius once more
        $atOffice = $meters === null ? null : $meters <= (int) $s['office_radius'] + min((int) $a->{"{$side}_accuracy"}, (int) $s['office_radius']);

        return [
            'lat' => $lat, 'lng' => $lng, 'accuracy' => $a->{"{$side}_accuracy"}, 'note' => $a->{"{$side}_note"}, 'ip' => $a->{"{$side}_ip"},
            'selfie' => (bool) $a->{"{$side}_selfie"},
            'meters' => $meters,
            'at_office' => $atOffice,
            // Away from the office, at the site of a PMC project the user is assigned to: its short name
            'site' => ! $atOffice && $lat !== null && $lng !== null ? $this->atSite((int) $a->user_id, (float) $lat, (float) $lng, $a->{"{$side}_accuracy"})?->short_name : null,
        ];
    }

    /** The active PMC project, of those the user is assigned to, whose site this place is in (the phone's error counts as at the office) */
    public function atSite(int $userId, float $lat, float $lng, ?int $accuracy): ?PmcProject
    {
        return PmcProject::sites($userId)->first(fn (PmcProject $p) => $this->distance((float) $p->site_lat, (float) $p->site_lng, $lat, $lng)
            <= (int) $p->site_radius + min((int) $accuracy, (int) $p->site_radius));
    }

    /** Whether a place is at the office (the phone's error counts in the user's favour); null without an office location */
    public function atOffice(float $lat, float $lng, ?int $accuracy): ?bool
    {
        $s = $this->calendar->settings();
        if ($s['office_lat'] === null || $s['office_lng'] === null) {
            return null;
        }

        return $this->distance((float) $s['office_lat'], (float) $s['office_lng'], $lat, $lng) <= (int) $s['office_radius'] + min((int) $accuracy, (int) $s['office_radius']);
    }

    public function hasOffice(): bool
    {
        $s = $this->calendar->settings();

        return $s['office_lat'] !== null && $s['office_lng'] !== null;
    }

    private function distance(float $lat1, float $lng1, float $lat2, float $lng2): int
    {
        $h = sin(deg2rad($lat2 - $lat1) / 2) ** 2 + cos(deg2rad($lat1)) * cos(deg2rad($lat2)) * sin(deg2rad($lng2 - $lng1) / 2) ** 2;

        return (int) round(2 * 6371000 * asin(min(1, sqrt($h))));
    }

    /** Puts an approved correction in place of what was recorded for that day. */
    public function decideCorrection(AttendanceCorrection $row, User $by, bool $approve, ?string $remark): void
    {
        DB::transaction(function () use ($row, $by, $approve, $remark): void {
            $done = AttendanceCorrection::query()->whereKey($row->id)->where('status', 'pending')->update([
                'status' => $approve ? 'approved' : 'rejected', 'decided_by' => $by->id, 'decided_at' => now(), 'remark' => $remark, 'updated_at' => now(),
            ]);
            abort_unless($done, 422, 'This request was already decided.');
            if (! $approve) {
                return;
            }
            $old = Attendance::query()->where('user_id', $row->user_id)->where('date', $row->date->toDateString())->get();
            $row->refresh()->update(['before' => $old->map(fn (Attendance $a) => $a->getAttributes())->all()]);
            Attendance::query()->whereIn('id', $old->pluck('id'))->delete();
            $first = $old->sortBy('check_in_at')->first();
            Attendance::create([
                'user_id' => $row->user_id, 'date' => $row->date->toDateString(),
                'check_in_at' => $row->check_in_at, 'check_out_at' => $row->check_out_at, 'correction_id' => $row->id,
                // As it was checked in; a day without a check in goes by the job role
                'no_timing' => $first?->no_timing,
                'in_note' => mb_strimwidth($row->reason, 0, 250, '…'),
                // Where the user was is still what was recorded
                'in_lat' => $first?->in_lat, 'in_lng' => $first?->in_lng, 'in_accuracy' => $first?->in_accuracy, 'in_ip' => $first?->in_ip,
            ]);
        });

        if ($row->user_id !== $by->id) {
            $this->notify($row->user_id, $approve ? 'Attendance corrected' : 'Attendance correction not approved',
                $row->date->format('d-m-Y')." · {$by->name}".($remark ? ": {$remark}" : ''));
        }
    }

    /**
     * `$timed`: only the people with office hours (without job role PMC)
     *
     * @return array{present: string[], on_leave: string[], on_duty: string[], not_in: string[]}|null null on a closed day
     */
    public function daySummary(string $date, bool $timed = false): ?array
    {
        $people = $this->people()->reject(fn (User $u) => $timed && $u->isPmc())->values();
        $days = $this->days($people->pluck('id')->all(), $date, $date);
        $groups = ['present' => [], 'on_leave' => [], 'on_duty' => [], 'not_in' => []];
        $open = false;
        foreach ($people as $user) {
            $day = $days[$user->id][$date];
            $open = $open || $day['off'] === null;
            $group = match ($day['status']) {
                'present' => 'present',
                'leave' => 'on_leave',
                'on_duty' => 'on_duty',
                'not_in', 'absent', 'half_leave', 'waiting' => 'not_in',
                default => null,
            };
            if ($group) {
                $groups[$group][] = $user->name;
            }
        }

        return $open ? $groups : null;
    }

    /**
     * The last day before today that ended without a check out and whose time the user has not typed yet
     * (only the last week: older ones go by a correction).
     */
    public function missedCheckOut(int $userId): ?Attendance
    {
        $today = WorkCalendar::today();
        $last = Attendance::query()->where('user_id', $userId)->where('date', '<', $today)->latest('date')->latest('id')->first();
        if (! $last || $last->no_timing || ! $last->auto_closed || $last->out_entered || $last->correction_id !== null) {
            return null;
        }

        return $last->date->toDateString() >= Carbon::parse($today)->subDays(7)->toDateString() ? $last : null;
    }

    /** Today is a working day for the user and they have not checked in: the app asks them to */
    public function mustCheckIn(User $user): bool
    {
        $today = WorkCalendar::today();
        if ($user->isSuperAdmin() || ! $this->people()->contains('id', $user->id)
            || Attendance::query()->where('user_id', $user->id)->where('date', $today)->where(fn ($q) => $q->whereNull('approval')->orWhere('approval', '!=', 'rejected'))->exists()
            || WfhRequest::query()->where('user_id', $user->id)->where('date', $today)->where('status', 'approved')->exists()
            // An admin marked today (P, H, A, EL, WO or EH): the app does not force the check in
            || AttendanceOverride::query()->where('user_id', $user->id)->where('date', $today)->exists()) {
            return false;
        }
        $day = $this->days([$user->id], $today, $today)[$user->id][$today] ?? null;

        return $day !== null && $day['off'] === null && in_array($day['status'], ['not_in', 'absent', 'half_leave'], true);
    }

    /** Minutes after the office start time of the first check in of a working day; null when not late */
    public function lateBy(Attendance $row): ?int
    {
        if ($row->no_timing) {
            return null;
        }
        $date = $row->date->toDateString();
        $first = Attendance::query()->where('user_id', $row->user_id)->where('date', $date)->orderBy('check_in_at')->value('id');
        $day = $this->days([$row->user_id], $date, $date)[$row->user_id][$date] ?? null;
        if ((int) $first !== (int) $row->id || ! $day || $day['off'] !== null) {
            return null;
        }
        $start = Carbon::parse($date.' '.($this->calendar->settings()['office_start'] ?? '10:00'), WorkCalendar::ZONE);
        $minutes = (int) floor($start->diffInMinutes($row->check_in_at, false));

        return $minutes > 0 ? $minutes : null;
    }

    /** Minutes before the office end time of a check out on a working day; null when not early */
    public function earlyBy(Attendance $row): ?int
    {
        if (! $row->check_out_at || $row->no_timing) {
            return null;
        }
        $date = $row->date->toDateString();
        $day = $this->days([$row->user_id], $date, $date)[$row->user_id][$date] ?? null;
        // A day off or a day with leave (a half day): leaving early is expected
        if (! $day || $day['off'] !== null || $day['leave'] !== null) {
            return null;
        }
        $end = Carbon::parse($date.' '.($this->calendar->settings()['office_end'] ?? '19:00'), WorkCalendar::ZONE);
        $minutes = (int) floor($row->check_out_at->diffInMinutes($end, false));

        return $minutes > 0 ? $minutes : null;
    }

    /** "at the office", "2.4 km from the office", or the note written instead of the location */
    public function placeText(Attendance $a, string $side): string
    {
        $p = $this->place($a, $side);
        if ($p['site']) {
            return 'at the site of '.$p['site'];
        }
        if ($p['meters'] !== null) {
            return $p['at_office'] ? 'at the office'
                : ($p['meters'] >= 1000 ? round($p['meters'] / 1000, 1).' km' : round($p['meters']).' m').' from the office';
        }
        if (filled($p['note'])) {
            return 'note: '.$p['note'];
        }

        return $p['lat'] !== null ? 'location sent' : 'no location';
    }

    public function notify(int $userId, string $title, string $message): void
    {
        Notification::create([
            'user_id' => $userId, 'type' => 'attendance', 'title' => $title, 'message' => mb_strimwidth($message, 0, 400, '…'), 'created_at' => now(),
        ]);
    }

    /** @return Collection<int, User> */
    /** Who decides a check in without location: full admins and anyone allowed to edit attendance (not the person) */
    public static function checkinApprovers(): Collection
    {
        return User::query()->get()->filter(fn (User $u) => $u->is_active !== false && $u->canEditAttendance())->values();
    }

    /** A check in without location: tell the approvers (in the app and on the phone) */
    /** `$site`: checked in away from the office as a site / client visit (with location) */
    public function askApproval(Attendance $row, User $user, bool $site = false): void
    {
        $time = $row->check_in_at->setTimezone(WorkCalendar::ZONE)->format('H:i');
        foreach (self::checkinApprovers() as $to) {
            if ($to->id === $user->id) {
                continue;
            }
            Notification::create([
                'user_id' => $to->id, 'type' => 'attendance',
                'title' => $site ? "{$user->name} checked in at a site" : "{$user->name} checked in without location",
                'message' => mb_strimwidth("At {$time}: ".($row->in_note ?: 'no note').'. Approve or turn down in Team attendance.', 0, 400, '…'),
                'data' => ['attendance_id' => $row->id, 'user_id' => $user->id, 'checkin_approval' => true], 'created_at' => now(),
            ]);
        }
    }

    public static function admins(): Collection
    {
        return User::query()->get()->filter(fn (User $u) => $u->is_active !== false && $u->isFullAdmin())->values();
    }
}
