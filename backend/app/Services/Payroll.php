<?php

namespace App\Services;

use App\Models\AttendanceOverride;
use App\Models\LeaveRequest;
use App\Models\LeaveType;
use App\Models\SalaryAdvance;
use App\Models\SalaryBankDetail;
use App\Models\SalaryCtcChange;
use App\Models\SalaryCtcRequest;
use App\Models\SalaryDeduction;
use App\Models\SalaryStructure;
use App\Models\Notification;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;

/**
 * A month's salary from attendance, by the rules of the office salary sheet:
 *   P  present (checked in) or On Duty / Site ........ paid
 *   H  half day leave, or fewer hours than the half day limit .. half paid
 *   EL extra leave: approved leave or an absent day, first 2 a month .. paid (unused ones are lost)
 *   EH extra holiday: the holiday calendar ........... paid
 *   WO weekly off (Sundays) .......................... paid
 *   A  absent beyond the 2, work from home, leave beyond 2, LWP ... not paid
 * Earned = CTC / days in the month x pay days, split Basic / HRA / Variable; the advance cut comes off it.
 */
class Payroll
{
    /** Salary is worked out in the app from this month; earlier months are in the Excel file */
    public const START = '2026-12';

    /** EL a month when the Leave types page has none set */
    public const EL_PER_MONTH = 2;

    private ?float $elPerMonth = null;

    public const PAY = ['P' => 1.0, 'H' => 0.5, 'EL' => 1.0, 'EH' => 1.0, 'WO' => 1.0, 'A' => 0.0];

    public function __construct(private AttendanceBook $book) {}

    /** EL days a month, as set on the Leave types page (EL > Days a month) */
    public function elPerMonth(): float
    {
        return $this->elPerMonth ??= (float) (LeaveType::query()->where('code', 'EL')->value('monthly_days') ?? self::EL_PER_MONTH);
    }

    public function month(string $month): array
    {
        $first = Carbon::parse("{$month}-01", 'UTC');
        $from = $first->toDateString();
        $to = $first->copy()->endOfMonth()->toDateString();
        $daysInMonth = $first->daysInMonth;
        $today = WorkCalendar::today();

        $structures = SalaryStructure::query()->get()->keyBy('user_id');
        $changes = SalaryCtcChange::query()->orderBy('from_month')->orderBy('id')->get()->groupBy('user_id');
        $people = $this->book->people()->keyBy('id');
        // Users with a fixed CTC are paid even when hidden from the attendance lists
        $extra = User::query()->whereIn('id', $structures->keys()->diff($people->keys()))
            ->where(fn ($q) => $q->whereNull('is_active')->orWhere('is_active', true))->get()
            ->filter(fn (User $u) => ! $u->isSuperAdmin());
        $users = $people->values()->concat($extra)->sortBy(fn (User $u) => mb_strtolower($u->name))->values();
        $ids = $users->pluck('id')->all();

        $days = $ids ? $this->book->days($ids, $from, $to) : [];
        $marked = AttendanceOverride::query()->whereIn('user_id', $ids)->whereBetween('date', [$from, $to])->get()
            ->keyBy(fn (AttendanceOverride $o) => $o->user_id.'|'.$o->date->toDateString());
        $banks = SalaryBankDetail::query()->whereIn('user_id', $ids)->get()->keyBy('user_id');
        $cuts = SalaryDeduction::query()->whereIn('user_id', $ids)->where('month', $month)->pluck('amount', 'user_id');
        $given = SalaryAdvance::query()->whereIn('user_id', $ids)->where('date', '<=', $to)->groupBy('user_id')->selectRaw('user_id, sum(amount) as total')->pluck('total', 'user_id');
        $taken = SalaryDeduction::query()->whereIn('user_id', $ids)->where('month', '<=', $month)->groupBy('user_id')->selectRaw('user_id, sum(amount) as total')->pluck('total', 'user_id');

        $rows = [];
        foreach ($users as $user) {
            $codes = [];
            $count = array_fill_keys(array_keys(self::PAY), 0);
            // Extra leave used this month: 1 for each leave / absent day, as they come
            $elUsed = 0.0;
            foreach ($days[$user->id] ?? [] as $date => $day) {
                // Marked by hand: that code, in place of what the app works out
                $hand = $marked->get("{$user->id}|{$date}");
                if ($hand) {
                    $code = $hand->code;
                    $elUsed += $code === 'EL' ? 1 : 0;
                } else {
                    $code = $this->code($day, $today, $elUsed);
                }
                $codes[] = [
                    'date' => $date, 'code' => $code, 'status' => $day['status'], 'note' => $day['off_name'] ?? $day['leave']['name'] ?? null,
                    'in' => $day['in'], 'out' => $day['out'], 'marked' => $hand ? ['reason' => $hand->reason] : null,
                ];
            }
            foreach ($codes as $c) {
                if ($c['code'] !== null) {
                    $count[$c['code']]++;
                }
            }
            $payDays = array_sum(array_map(fn ($code, $n) => self::PAY[$code] * $n, array_keys($count), $count));

            $s = $structures->get($user->id);
            $ctc = $s ? $this->ctcFor($s, $changes->get($user->id), $month) : null;
            $earned = $ctc !== null ? round($ctc / $daysInMonth * $payDays, 2) : null;
            $basic = $earned !== null ? round($earned * $s->basic_pct / 100, 2) : null;
            $hra = $earned !== null ? round($earned * $s->hra_pct / 100, 2) : null;
            $cut = (float) ($cuts[$user->id] ?? 0);
            $bank = $banks->get($user->id);

            $rows[] = [
                'user_id' => $user->id,
                'name' => $user->name,
                // Job role PMC (site staff): shown in a group of their own
                'pmc' => $user->isPmc(),
                'designation' => $s?->designation,
                'days' => $codes,
                'count' => $count,
                'pay_days' => $payDays,
                'ctc' => $ctc,
                'fixed' => $s ? [
                    'basic' => round($ctc * $s->basic_pct / 100, 2), 'hra' => round($ctc * $s->hra_pct / 100, 2), 'variable' => round($ctc * $s->variable_pct / 100, 2),
                    'basic_pct' => $s->basic_pct, 'hra_pct' => $s->hra_pct, 'variable_pct' => $s->variable_pct,
                ] : null,
                'earned' => $earned,
                'basic' => $basic,
                'hra' => $hra,
                'variable' => $earned !== null ? round($earned - $basic - $hra, 2) : null,
                'advance_cut' => $cut,
                'net' => $earned !== null ? round($earned - $cut, 2) : null,
                'advance_left' => round((float) ($given[$user->id] ?? 0) - (float) ($taken[$user->id] ?? 0), 2),
                'bank' => ['account_no' => $bank?->account_no, 'ifsc' => $bank?->ifsc, 'bank_name' => $bank?->bank_name],
            ];
        }

        return [
            'month' => $month,
            'days_in_month' => $daysInMonth,
            'complete' => $to < $today,
            'before_start' => $month < self::START,
            'start' => self::START,
            'el_per_month' => $this->elPerMonth(),
            'users' => $rows,
        ];
    }

    /** The fixed CTC that applies in a month: the latest change from that month or before, else the first one */
    public function ctcFor(SalaryStructure $s, ?\Illuminate\Support\Collection $changes, string $month): float
    {
        return (float) ($changes?->filter(fn (SalaryCtcChange $c) => $c->from_month <= $month)->last()?->ctc ?? $s->ctc);
    }

    /**
     * The super admin's CTC is saved at once. Any other admin's goes to the super admin for approval (one waiting
     * request per user: a new one replaces it). Returns the request, or null when it was saved.
     */
    public function proposeCtc(User $user, float $ctc, ?string $fromMonth, User $by, ?string $note = null): ?SalaryCtcRequest
    {
        abort_if($user->isSuperAdmin(), 422, 'The super admin has no salary here.');
        if (! empty($fromMonth)) {
            \App\Models\SalaryApproval::ensureOpen($fromMonth, '9999-12');
        }
        if ($by->isSuperAdmin()) {
            DB::transaction(fn () => $this->setCtc($user, $ctc, $fromMonth ?: null, $by, $note));

            return null;
        }
        $exists = SalaryStructure::query()->where('user_id', $user->id)->exists();
        abort_if($exists && empty($fromMonth), 422, 'Choose the month the new CTC starts from.');
        $request = DB::transaction(function () use ($user, $ctc, $fromMonth, $by, $note, $exists): SalaryCtcRequest {
            $user->newQuery()->whereKey($user->id)->lockForUpdate()->first();
            $row = SalaryCtcRequest::query()->where('user_id', $user->id)->where('status', 'pending')->first()
                ?? new SalaryCtcRequest(['user_id' => $user->id, 'status' => 'pending']);
            $row->fill(['ctc' => $ctc, 'from_month' => $exists ? $fromMonth : null, 'note' => $note, 'requested_by' => $by->id])->save();

            return $row;
        });
        $this->tell(1, 'CTC of '.$user->name.' needs your approval', $request->describe().' · set by '.$by->name.($note ? ' · '.$note : ''), $request);

        return $request;
    }

    /** The super admin approves (the CTC is saved as asked) or rejects a waiting CTC; whoever asked is told */
    public function decideCtc(SalaryCtcRequest $request, bool $approve, ?string $remark, User $by): void
    {
        abort_unless($by->isSuperAdmin(), 403, 'Only the super admin approves a CTC.');
        DB::transaction(function () use ($request, $approve, $remark, $by): void {
            $row = SalaryCtcRequest::query()->whereKey($request->id)->lockForUpdate()->first();
            abort_if($row === null || $row->status !== 'pending', 422, 'This CTC is already decided.');
            if ($approve) {
                $user = User::query()->findOrFail($row->user_id);
                // Asked as the first CTC, but one was saved since: it starts this month
                $from = $row->from_month ?? (SalaryStructure::query()->where('user_id', $user->id)->exists() ? substr(WorkCalendar::today(), 0, 7) : null);
                if ($from !== null) {
                    \App\Models\SalaryApproval::ensureOpen($from, '9999-12');
                }
                $this->setCtc($user, (float) $row->ctc, $from, User::query()->find($row->requested_by) ?? $by, $row->note);
            }
            $row->update(['status' => $approve ? 'approved' : 'rejected', 'decided_by' => $by->id, 'decided_at' => now(), 'remark' => $remark ?: null]);
            $request->setRawAttributes($row->getAttributes(), true);
        });
        $name = User::query()->find($request->user_id)?->name ?? 'a user';
        if ($request->requested_by) {
            $this->tell($request->requested_by, 'CTC of '.$name.($approve ? ' approved' : ' rejected'), $request->describe().($remark ? ' · '.$remark : ''), $request);
        }
    }

    private function tell(int $userId, string $title, string $message, SalaryCtcRequest $request): void
    {
        try {
            Notification::create([
                'user_id' => $userId, 'type' => 'salary_ctc', 'title' => mb_strimwidth($title, 0, 250, '…'),
                'message' => mb_strimwidth($message, 0, 400, '…'), 'data' => ['ctc_request_id' => $request->id, 'user_id' => $request->user_id], 'created_at' => now(),
            ]);
        } catch (\Throwable $e) {
            Log::warning('CTC notification not made', ['error' => $e->getMessage()]);
        }
    }

    /**
     * Saves a CTC: the first one of a user, or a new one from a month on. Nothing already saved is changed, so the
     * months before keep their salary. Who may do it is checked by the caller.
     */
    public function setCtc(User $user, float $ctc, ?string $fromMonth, User $by, ?string $note = null): void
    {
        $user->newQuery()->whereKey($user->id)->lockForUpdate()->first();
        if (! SalaryStructure::query()->where('user_id', $user->id)->exists()) {
            SalaryStructure::create(['user_id' => $user->id, 'ctc' => $ctc]);

            return;
        }
        abort_if($fromMonth === null, 422, 'Choose the month the new CTC starts from.');
        SalaryCtcChange::create(['user_id' => $user->id, 'ctc' => $ctc, 'from_month' => $fromMonth, 'note' => $note, 'created_by' => $by->id]);
    }

    /**
     * The paid leave (extra leave) of this month for one user, as the salary counts it: used by leave / absent days
     * so far and by approved full-day leave still ahead.
     *
     * @return array{month: string, per_month: float, used: float, left: float}
     */
    public function paidLeaveThisMonth(int $userId): array
    {
        return $this->paidLeaveIn($userId, substr(WorkCalendar::today(), 0, 7));
    }

    /**
     * The EL of one month (YYYY-MM) as the salary counts it; `withPending` also counts EL applied for and not yet
     * decided, so that two applications cannot both take the last one.
     *
     * @return array{month: string, per_month: float, used: float, left: float}
     */
    public function paidLeaveIn(int $userId, string $month, bool $withPending = false): array
    {
        $today = WorkCalendar::today();
        $first = Carbon::parse($month.'-01', 'UTC');
        $from = $first->toDateString();
        $to = $first->copy()->endOfMonth()->toDateString();
        $marked = AttendanceOverride::query()->where('user_id', $userId)->whereBetween('date', [$from, $to])->get()
            ->keyBy(fn (AttendanceOverride $o) => $o->date->toDateString());

        $used = 0.0;
        foreach ($this->book->days([$userId], $from, $to)[$userId] ?? [] as $date => $day) {
            if ($hand = $marked->get($date)) {
                $used += $hand->code === 'EL' ? 1 : 0;
            } elseif ($date <= $today) {
                $this->code($day, $today, $used);
            } elseif ($day['status'] === 'leave' && ! in_array($day['leave']['code'] ?? '', LeaveType::UNPAID, true) && $used + 1 <= $this->elPerMonth()) {
                $used++;
            }
        }

        if ($withPending) {
            $leaves = app(LeaveBook::class);
            LeaveRequest::query()->with('type')->where('user_id', $userId)->where('status', 'pending')
                ->where('from_date', '<=', $to)->where('to_date', '>=', $from)->get()
                ->filter(fn (LeaveRequest $r) => $r->type?->code === 'EL')
                ->each(function (LeaveRequest $r) use ($leaves, $userId, $from, $to, &$used): void {
                    $used += $leaves->days($userId, max($from, $r->from_date->toDateString()), min($to, $r->to_date->toDateString()), $r->half);
                });
        }

        return ['month' => $month, 'per_month' => $this->elPerMonth(), 'used' => $used, 'left' => max(0.0, $this->elPerMonth() - $used)];
    }

    /** EL is only for the month's 2 paid days: a leave asking for more is refused (choose Unpaid leave). */
    public function assertElFits(int $userId, LeaveType $type, string $from, string $to, ?string $half): void
    {
        if ($type->code !== 'EL') {
            return;
        }
        $leaves = app(LeaveBook::class);
        for ($m = Carbon::parse(substr($from, 0, 7).'-01', 'UTC'); $m->toDateString() <= $to; $m->addMonth()) {
            $start = max($from, $m->toDateString());
            $end = min($to, $m->copy()->endOfMonth()->toDateString());
            $need = $leaves->days($userId, $start, $end, $half);
            $left = $this->paidLeaveIn($userId, $m->format('Y-m'), true)['left'];
            if ($need > $left) {
                throw ValidationException::withMessages(['leave' => ($left > 0 ? 'Only '.rtrim(rtrim(number_format($left, 1), '0'), '.').' EL left' : 'No EL left')
                    .' in '.$m->format('M Y').' ('.rtrim(rtrim(number_format($this->elPerMonth(), 1), '0'), '.').' a month). Choose Unpaid leave for these days.']);
            }
        }
    }

    /** My profile: this month so far, counted as the salary sheet counts it (P, H, A, EL, EH, WO) */
    public function myMonth(int $userId): array
    {
        $today = WorkCalendar::today();
        $first = Carbon::parse(substr($today, 0, 7).'-01', 'UTC');
        $from = $first->toDateString();
        $to = $first->copy()->endOfMonth()->toDateString();
        $marked = AttendanceOverride::query()->where('user_id', $userId)->whereBetween('date', [$from, $to])->get()
            ->keyBy(fn (AttendanceOverride $o) => $o->date->toDateString());

        $count = ['P' => 0, 'H' => 0, 'A' => 0, 'EL' => 0, 'EH' => 0, 'WO' => 0];
        $used = 0.0;
        foreach ($this->book->days([$userId], $from, $to)[$userId] ?? [] as $date => $day) {
            if ($date > $today) {
                break;
            }
            $code = ($hand = $marked->get($date)) ? $hand->code : $this->code($day, $today, $used);
            if ($code !== null && isset($count[$code])) {
                $count[$code]++;
            }
        }
        $leave = $this->paidLeaveThisMonth($userId);

        return [
            'month' => substr($today, 0, 7),
            'present' => $count['P'],
            'half_days' => $count['H'],
            'absent' => $count['A'],
            'paid_leave_used' => $count['EL'],
            'offs' => $count['WO'] + $count['EH'],
            'paid_days' => $count['P'] + $count['H'] / 2 + $count['EL'] + $count['EH'] + $count['WO'],
            'paid_leave_left' => $leave['left'],
            'paid_leave_per_month' => $leave['per_month'],
        ];
    }

    /** The sheet's code of one day; null while the day is still to come */
    private function code(array $day, string $today, float &$elUsed): ?string
    {
        // Approved leave and holidays ahead are known, but nothing counts before the day comes
        if ($day['date'] > $today || in_array($day['status'], ['future', 'not_in', 'waiting'], true)) {
            return null;
        }
        $leave = $day['leave'];
        $halfLeave = $leave && $leave['half'] && ! $leave['counts_present'];
        if ($day['status'] === 'leave') {
            if (in_array($leave['code'] ?? '', LeaveType::UNPAID, true) || $elUsed + 1 > $this->elPerMonth()) {
                return 'A';
            }
            $elUsed++;

            return 'EL';
        }

        // An absent day takes one of the month's 2 extra leaves while any is left (in date order, shared with approved leave)
        if ($day['status'] === 'absent' && $elUsed + 1 <= $this->elPerMonth()) {
            $elUsed++;

            return 'EL';
        }

        $code = match ($day['status']) {
            // Half day leave, or fewer worked hours than the half day limit (Team Attendance > Settings)
            'present' => $halfLeave || ! empty($day['short']) ? 'H' : 'P',
            'on_duty' => 'P',
            'half_leave' => 'H',
            'holiday' => 'EH',
            'weekly_off' => 'WO',
            // work from home, and days before the user was added
            default => 'A',
        };
        // A half day is always half paid: extra leave is only for full leave / absent days
        return $code;
    }
}
