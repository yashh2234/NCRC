<?php

namespace App\Services;

use App\Models\AttendanceOverride;
use App\Models\SalaryAdvance;
use App\Models\SalaryBankDetail;
use App\Models\SalaryCtcChange;
use App\Models\SalaryDeduction;
use App\Models\SalaryStructure;
use App\Models\User;
use Illuminate\Support\Carbon;

/**
 * A month's salary from attendance, by the rules of the office salary sheet:
 *   P  present (checked in) or On Duty / Site ........ paid
 *   H  half day leave ................................ half paid
 *   EL extra leave: approved leave, first 2 a month .. paid (unused ones are lost)
 *   EH extra holiday: the holiday calendar ........... paid
 *   WO weekly off (Sundays) .......................... paid
 *   A  absent, work from home, leave beyond 2, LWP ... not paid
 * Earned = CTC / days in the month x pay days, split Basic / HRA / Variable; the advance cut comes off it.
 */
class Payroll
{
    /** Salary is worked out in the app from this month; earlier months are in the Excel file */
    public const START = '2026-12';

    public const EL_PER_MONTH = 2;

    public const PAY = ['P' => 1.0, 'H' => 0.5, 'EL' => 1.0, 'EH' => 1.0, 'WO' => 1.0, 'A' => 0.0];

    public function __construct(private AttendanceBook $book) {}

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
            $elUsed = 0;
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
                if ($code !== null) {
                    $count[$code]++;
                }
            }
            $payDays = array_sum(array_map(fn ($code, $n) => self::PAY[$code] * $n, array_keys($count), $count));

            $s = $structures->get($user->id);
            $ctc = $s ? $this->ctcFor($s, $changes->get($user->id), $month) : null;
            $earned = $ctc !== null ? (int) round($ctc / $daysInMonth * $payDays) : null;
            $basic = $earned !== null ? (int) round($earned * $s->basic_pct / 100) : null;
            $hra = $earned !== null ? (int) round($earned * $s->hra_pct / 100) : null;
            $cut = (float) ($cuts[$user->id] ?? 0);
            $bank = $banks->get($user->id);

            $rows[] = [
                'user_id' => $user->id,
                'name' => $user->name,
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
                'variable' => $earned !== null ? $earned - $basic - $hra : null,
                'advance_cut' => $cut,
                'net' => $earned !== null ? (int) round($earned - $cut) : null,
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
            'el_per_month' => self::EL_PER_MONTH,
            'users' => $rows,
        ];
    }

    /** The fixed CTC that applies in a month: the latest change from that month or before, else the first one */
    public function ctcFor(SalaryStructure $s, ?\Illuminate\Support\Collection $changes, string $month): float
    {
        return (float) ($changes?->filter(fn (SalaryCtcChange $c) => $c->from_month <= $month)->last()?->ctc ?? $s->ctc);
    }

    /**
     * The first CTC of a user is locked for good; after that only a new CTC from a month on can be added (super
     * admin, checked by the caller). Nothing already saved is changed, so the months before keep their salary.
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

    /** The sheet's code of one day; null while the day is still to come */
    private function code(array $day, string $today, int &$elUsed): ?string
    {
        // Approved leave and holidays ahead are known, but nothing counts before the day comes
        if ($day['date'] > $today || in_array($day['status'], ['future', 'not_in'], true)) {
            return null;
        }
        $leave = $day['leave'];
        $halfLeave = $leave && $leave['half'] && ! $leave['counts_present'];
        if ($day['status'] === 'leave') {
            if (($leave['code'] ?? '') === 'LWP' || $elUsed >= self::EL_PER_MONTH) {
                return 'A';
            }
            $elUsed++;

            return 'EL';
        }

        return match ($day['status']) {
            'present' => $halfLeave ? 'H' : 'P',
            'on_duty' => 'P',
            'half_leave' => 'H',
            'holiday' => 'EH',
            'weekly_off' => 'WO',
            // absent, work from home, and days before the user was added
            default => 'A',
        };
    }
}
