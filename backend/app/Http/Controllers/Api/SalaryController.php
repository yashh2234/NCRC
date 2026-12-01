<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\SalaryAdvance;
use App\Models\SalaryBankDetail;
use App\Models\SalaryDeduction;
use App\Models\SalaryStructure;
use App\Models\User;
use App\Services\Payroll;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Salary for full admins: the month's sheet worked out from attendance, advances and their monthly cut, bank
 * details. The fixed CTC is read only here; there is no way to change it from the app.
 */
class SalaryController extends Controller
{
    public function __construct(private Payroll $payroll) {}

    public function month(Request $request): JsonResponse
    {
        $this->admin($request);
        $v = $request->validate(['month' => ['required', 'date_format:Y-m']]);

        return response()->json(['data' => $this->payroll->month($v['month'])]);
    }

    /** Everyone's fixed CTC (read only) and bank details */
    public function structures(Request $request): JsonResponse
    {
        $this->admin($request);
        $structures = SalaryStructure::query()->with('user')->get();
        $banks = SalaryBankDetail::query()->get()->keyBy('user_id');

        return response()->json(['data' => $structures->filter(fn (SalaryStructure $s) => $s->user !== null)->map(fn (SalaryStructure $s) => [
            'user_id' => $s->user_id, 'name' => $s->user->name, 'designation' => $s->designation, 'ctc' => $s->ctc,
            'basic_pct' => $s->basic_pct, 'hra_pct' => $s->hra_pct, 'variable_pct' => $s->variable_pct, 'locked_at' => $s->created_at?->toIso8601String(),
            'bank' => ['account_no' => $banks->get($s->user_id)?->account_no, 'ifsc' => $banks->get($s->user_id)?->ifsc, 'bank_name' => $banks->get($s->user_id)?->bank_name],
        ])->sortBy(fn ($r) => mb_strtolower($r['name']))->values()]);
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

    private function admin(Request $request): User
    {
        $user = $request->user();
        abort_unless($user instanceof User && $user->isFullAdmin(), 403, 'Only a full administrator can see salaries.');

        return $user;
    }
}
