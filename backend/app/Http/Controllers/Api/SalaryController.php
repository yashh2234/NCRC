<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\SalaryAdvance;
use App\Models\SalaryApproval;
use App\Models\SalaryBankDetail;
use App\Models\SalaryCtcChange;
use App\Models\SalaryCtcRequest;
use App\Models\SalaryDeduction;
use App\Models\SalaryStructure;
use App\Models\User;
use App\Services\AdminAlert;
use App\Services\Payroll;
use App\Services\WorkCalendar;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Salary for full admins: the month's sheet worked out from attendance, advances and their monthly cut, bank
 * details. The super admin sets a CTC at once; a CTC set by any other admin waits for the super admin's approval.
 */
class SalaryController extends Controller
{
    public function __construct(private Payroll $payroll) {}

    /** The month's sheet: full admins, and users given "Salary" approval (they only see, approve or send it back) */
    public function month(Request $request): JsonResponse
    {
        $by = $this->approver($request);
        $v = $request->validate(['month' => ['required', 'date_format:Y-m']]);

        $sheet = $this->payroll->month($v['month']);
        $approval = SalaryApproval::query()->with('decider')->where('month', $v['month'])->first();
        // Approved: the sheet as it was approved, whatever changed after
        if ($approval?->status === 'approved' && is_array($approval->sheet)) {
            $sheet['users'] = $approval->sheet;
        }
        $approved = $approval?->status === 'approved';

        return response()->json(['data' => $sheet + [
            // For changing a day from the sheet's attendance grid
            'can_edit' => ! $approved && $by->canEditAttendance() && (substr(WorkCalendar::today(), 0, 7) <= $v['month'] || $by->isSuperAdmin()),
            'is_admin' => $by->isFullAdmin(),
            'can_approve' => $by->canApproveSalary(),
            'approval' => $approval ? [
                'status' => $approval->status, 'note' => $approval->note, 'by' => $approval->decider?->name, 'at' => $approval->decided_at?->toIso8601String(),
            ] : null,
            'me' => $by->id,
            'leave_types' => \App\Models\LeaveType::query()->where('active', true)->orderBy('sort_order')->get(['id', 'name', 'code']),
        ]]);
    }

    /** Everyone's fixed CTC with its history, bank details, and the users who have none yet */
    public function structures(Request $request): JsonResponse
    {
        $this->admin($request);
        $structures = SalaryStructure::query()->with('user')->get()->keyBy('user_id');
        $changes = SalaryCtcChange::query()->with('creator')->orderBy('from_month')->orderBy('id')->get()->groupBy('user_id');
        $banks = SalaryBankDetail::query()->get()->keyBy('user_id');
        $month = substr(WorkCalendar::today(), 0, 7);

        $rows = $structures->filter(fn (SalaryStructure $s) => $s->user !== null)->map(fn (SalaryStructure $s) => $this->present($s, $changes->get($s->user_id), $banks->get($s->user_id), $month));
        $without = User::query()->staff()->where(fn ($q) => $q->whereNull('is_active')->orWhere('is_active', true))->whereNotIn('id', $structures->keys())->get()
            ->filter(fn (User $u) => ! $u->isSuperAdmin() && $u->name !== '')
            ->map(fn (User $u) => ['user_id' => $u->id, 'name' => $u->name, 'bank' => [
                'account_no' => $banks->get($u->id)?->account_no, 'ifsc' => $banks->get($u->id)?->ifsc, 'bank_name' => $banks->get($u->id)?->bank_name,
            ]])->sortBy(fn ($r) => mb_strtolower($r['name']))->values();

        return response()->json(['data' => [
            'rows' => $rows->sortBy(fn ($r) => mb_strtolower($r['name']))->values(),
            'without' => $without,
            'can_change' => true,
            'is_super' => $request->user()->isSuperAdmin(),
            'pending' => SalaryCtcRequest::query()->with('requester')->where('status', 'pending')->get()->map(fn (SalaryCtcRequest $r) => $this->presentRequest($r))->keyBy('user_id'),
        ]]);
    }

    /** One user's salary, for the user form */
    public function forUser(Request $request, User $user): JsonResponse
    {
        $this->admin($request);
        $s = SalaryStructure::query()->where('user_id', $user->id)->first();
        $changes = SalaryCtcChange::query()->with('creator')->where('user_id', $user->id)->orderBy('from_month')->orderBy('id')->get();
        $bank = SalaryBankDetail::query()->where('user_id', $user->id)->first();

        return response()->json(['data' => [
            'salary' => $s ? $this->present($s->setRelation('user', $user), $changes, $bank, substr(WorkCalendar::today(), 0, 7)) : null,
            'bank' => ['account_no' => $bank?->account_no, 'ifsc' => $bank?->ifsc, 'bank_name' => $bank?->bank_name],
            'can_change' => true,
            'is_super' => $request->user()->isSuperAdmin(),
            'pending' => ($p = SalaryCtcRequest::query()->with('requester')->where('user_id', $user->id)->where('status', 'pending')->first()) ? $this->presentRequest($p) : null,
        ]]);
    }

    /**
     * Sets a CTC: the first one of a user, or a new one from a month on. The super admin's is saved at once; any
     * other admin's waits for the super admin's approval. Nothing saved before is changed.
     */
    public function setCtc(Request $request, User $user): JsonResponse
    {
        $by = $this->admin($request);
        $v = $request->validate([
            'ctc' => ['required', 'numeric', 'min:1', 'max:10000000'],
            'from_month' => ['nullable', 'date_format:Y-m'],
            'note' => ['nullable', 'string', 'max:300'],
        ]);
        $sent = $this->payroll->proposeCtc($user, round((float) $v['ctc'], 2), $v['from_month'] ?? null, $by, $v['note'] ?? null);

        return response()->json(['message' => $sent ? 'Sent to the super admin for approval.' : 'Saved.', 'pending' => (bool) $sent]);
    }

    /** CTCs waiting for the super admin, and the ones decided in the last 30 days */
    public function ctcRequests(Request $request): JsonResponse
    {
        $by = $this->admin($request);
        $rows = SalaryCtcRequest::query()->with(['user', 'requester', 'decider'])
            ->where(fn ($q) => $q->where('status', 'pending')->orWhere('decided_at', '>=', now()->subDays(30)))
            ->orderByRaw("status = 'pending' desc")->orderByDesc('updated_at')->get();

        return response()->json(['data' => [
            'rows' => $rows->map(fn (SalaryCtcRequest $r) => $this->presentRequest($r))->values(),
            'can_decide' => $by->isSuperAdmin(),
        ]]);
    }

    public function decideCtc(Request $request, SalaryCtcRequest $ctcRequest): JsonResponse
    {
        $by = $this->admin($request);
        $v = $request->validate(['approve' => ['required', 'boolean'], 'remark' => ['nullable', 'string', 'max:500']]);
        $this->payroll->decideCtc($ctcRequest, (bool) $v['approve'], isset($v['remark']) ? trim($v['remark']) : null, $by);

        return response()->json(['message' => $v['approve'] ? 'Approved.' : 'Rejected.']);
    }

    private function presentRequest(SalaryCtcRequest $r): array
    {
        return [
            'id' => $r->id, 'user_id' => $r->user_id, 'name' => $r->user?->name, 'ctc' => $r->ctc, 'from_month' => $r->from_month, 'note' => $r->note,
            'status' => $r->status, 'by' => $r->requester?->name, 'at' => $r->updated_at?->toIso8601String(),
            'decided_by' => $r->decider?->name, 'decided_at' => $r->decided_at?->toIso8601String(), 'remark' => $r->remark,
        ];
    }

    private function present(SalaryStructure $s, ?\Illuminate\Support\Collection $changes, ?SalaryBankDetail $bank, string $month): array
    {
        $current = $this->payroll->ctcFor($s, $changes, $month);
        $history = collect([['ctc' => $s->ctc, 'from_month' => null, 'note' => null, 'by' => null, 'at' => $s->created_at?->toIso8601String()]])
            ->concat(($changes ?? collect())->map(fn (SalaryCtcChange $c) => [
                'ctc' => $c->ctc, 'from_month' => $c->from_month, 'note' => $c->note, 'by' => $c->creator?->name, 'at' => $c->created_at?->toIso8601String(),
            ]));

        return [
            'user_id' => $s->user_id, 'name' => $s->user?->name, 'designation' => $s->designation, 'ctc' => $current,
            'basic_pct' => $s->basic_pct, 'hra_pct' => $s->hra_pct, 'variable_pct' => $s->variable_pct, 'set_at' => $s->created_at?->toIso8601String(),
            'upcoming' => ($changes ?? collect())->filter(fn (SalaryCtcChange $c) => $c->from_month > $month)->map(fn (SalaryCtcChange $c) => ['ctc' => $c->ctc, 'from_month' => $c->from_month])->values(),
            'history' => $history->values(),
            'bank' => ['account_no' => $bank?->account_no, 'ifsc' => $bank?->ifsc, 'bank_name' => $bank?->bank_name],
        ];
    }

    public function saveBank(Request $request, User $user): JsonResponse
    {
        $this->admin($request);
        $v = $request->validate([
            'account_no' => ['nullable', 'string', 'max:40', 'regex:/^[0-9A-Za-z]*$/'],
            'ifsc' => ['nullable', 'string', 'max:20', 'regex:/^[0-9A-Za-z]*$/'],
            'bank_name' => ['nullable', 'string', 'max:100'],
        ], ['account_no.regex' => 'Account number: letters and digits only.', 'ifsc.regex' => 'IFSC: letters and digits only.']);
        $row = SalaryBankDetail::query()->updateOrCreate(['user_id' => $user->id], [
            'account_no' => $v['account_no'] ?? null, 'ifsc' => isset($v['ifsc']) ? strtoupper($v['ifsc']) : null, 'bank_name' => $v['bank_name'] ?? null,
        ]);

        return response()->json(['data' => $row]);
    }

    /** Advances given and the monthly cuts, newest first */
    public function advances(Request $request): JsonResponse
    {
        $this->admin($request);
        $names = User::query()->get()->mapWithKeys(fn (User $u) => [$u->id => $u->name]);
        $given = SalaryAdvance::query()->with('creator')->orderByDesc('date')->orderByDesc('id')->get();
        $cuts = SalaryDeduction::query()->orderByDesc('month')->get();

        return response()->json(['data' => [
            'given' => $given->map(fn (SalaryAdvance $a) => [
                'id' => $a->id, 'user_id' => $a->user_id, 'name' => $names[$a->user_id] ?? '?', 'date' => $a->date->toDateString(),
                'amount' => $a->amount, 'note' => $a->note, 'by' => $a->creator?->name,
            ])->values(),
            'cuts' => $cuts->map(fn (SalaryDeduction $d) => ['user_id' => $d->user_id, 'name' => $names[$d->user_id] ?? '?', 'month' => $d->month, 'amount' => $d->amount])->values(),
        ]]);
    }

    public function addAdvance(Request $request): JsonResponse
    {
        $by = $this->admin($request);
        $v = $request->validate([
            'user_id' => ['required', 'integer', 'exists:users,id'],
            'date' => ['required', 'date_format:Y-m-d'],
            'amount' => ['required', 'numeric', 'min:1', 'max:10000000'],
            'note' => ['nullable', 'string', 'max:300'],
        ]);
        $row = SalaryAdvance::create($v + ['created_by' => $by->id]);

        return response()->json(['data' => $row], 201);
    }

    public function removeAdvance(Request $request, SalaryAdvance $advance): JsonResponse
    {
        $this->admin($request);
        DB::transaction(function () use ($advance): void {
            User::query()->whereKey($advance->user_id)->lockForUpdate()->first();
            $left = (float) SalaryAdvance::query()->where('user_id', $advance->user_id)->sum('amount') - $advance->amount
                - (float) SalaryDeduction::query()->where('user_id', $advance->user_id)->sum('amount');
            abort_if($left < -0.001, 422, 'More than this is already taken back from salary. Change those monthly cuts first.');
            $advance->delete();
        });

        return response()->json(['message' => 'Removed.']);
    }

    /** The advance taken back from one month's salary; 0 removes it */
    public function setCut(Request $request): JsonResponse
    {
        $this->admin($request);
        $v = $request->validate([
            'user_id' => ['required', 'integer', 'exists:users,id'],
            'month' => ['required', 'date_format:Y-m'],
            'amount' => ['required', 'numeric', 'min:0', 'max:10000000'],
        ]);
        $by = $request->user();
        SalaryApproval::ensureOpen($v['month']);

        DB::transaction(function () use ($v, $by): void {
            User::query()->whereKey($v['user_id'])->lockForUpdate()->first();
            $amount = round((float) $v['amount'], 2);
            if ($amount <= 0) {
                SalaryDeduction::query()->where('user_id', $v['user_id'])->where('month', $v['month'])->delete();

                return;
            }
            $given = (float) SalaryAdvance::query()->where('user_id', $v['user_id'])->sum('amount');
            $other = (float) SalaryDeduction::query()->where('user_id', $v['user_id'])->where('month', '!=', $v['month'])->sum('amount');
            abort_if($amount > $given - $other + 0.001, 422, 'This is more than the advance still to be taken back (₹'.number_format(max(0, $given - $other), 2).').');
            $month = $this->payroll->month($v['month']);
            $earned = collect($month['users'])->firstWhere('user_id', (int) $v['user_id'])['earned'] ?? null;
            abort_if($month['complete'] && $earned !== null && $amount > $earned, 422, "This is more than the month's salary (₹{$earned}).");
            SalaryDeduction::query()->updateOrCreate(['user_id' => $v['user_id'], 'month' => $v['month']], ['amount' => $amount, 'created_by' => $by->id]);
        });

        return response()->json(['message' => 'Saved.']);
    }

    /** Approves a month that is over: the sheet is kept as it is now and nothing in that month can be changed */
    public function approve(Request $request): JsonResponse
    {
        $by = $this->approver($request);
        $v = $request->validate(['month' => ['required', 'date_format:Y-m']]);
        $sheet = $this->payroll->month($v['month']);
        abort_if($sheet['before_start'], 422, 'This month is in the Excel file, not worked out here.');
        abort_unless($sheet['complete'], 422, 'The month is not over yet. It can be approved from the 1st of next month.');

        DB::transaction(function () use ($v, $by, $sheet): void {
            $row = SalaryApproval::query()->where('month', $v['month'])->lockForUpdate()->first();
            abort_if($row?->status === 'approved', 422, 'This month is already approved.');
            SalaryApproval::query()->updateOrCreate(['month' => $v['month']], [
                'status' => 'approved', 'sheet' => $sheet['users'], 'note' => null, 'decided_by' => $by->id, 'decided_at' => now(),
            ]);
        });
        $total = collect($sheet['users'])->sum(fn ($u) => (float) ($u['net'] ?? 0));
        AdminAlert::send('salary', 'Salary of '.$this->monthName($v['month']).' approved by '.$by->name, 'Net pay ₹'.number_format($total, 2), ['month' => $v['month']], $by->id);

        return response()->json(['message' => 'Approved.']);
    }

    /** Sends a month back for change (also an approved one, which unlocks it); the full admins are told why */
    public function sendBack(Request $request): JsonResponse
    {
        $by = $this->approver($request);
        $v = $request->validate([
            'month' => ['required', 'date_format:Y-m'],
            'note' => ['required', 'string', 'max:500'],
        ], ['note.required' => 'Write what should be changed.']);

        SalaryApproval::query()->updateOrCreate(['month' => $v['month']], [
            'status' => 'changes', 'sheet' => null, 'note' => trim($v['note']), 'decided_by' => $by->id, 'decided_at' => now(),
        ]);
        AdminAlert::send('salary', 'Salary of '.$this->monthName($v['month']).' sent back for change by '.$by->name, trim($v['note']), ['month' => $v['month']], $by->id);

        return response()->json(['message' => 'Sent back for change.']);
    }

    private function monthName(string $month): string
    {
        return \Illuminate\Support\Carbon::parse($month.'-01')->format('F Y');
    }

    private function approver(Request $request): User
    {
        $user = $request->user();
        abort_unless($user instanceof User && $user->canApproveSalary(), 403, 'Only a full administrator or a salary approver can see the salary sheet.');

        return $user;
    }

    private function admin(Request $request): User
    {
        $user = $request->user();
        abort_unless($user instanceof User && $user->isFullAdmin(), 403, 'Only a full administrator can see salaries.');

        return $user;
    }
}
