<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\HrLetter;
use App\Models\SalaryApproval;
use App\Models\SalaryStructure;
use App\Models\User;
use App\Services\Payroll;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * HR letters: experience certificate, internship offer letter and completion certificate,
 * resignations on record and the relieving letter, and salary slips from the month's salary sheet.
 * Each letter is kept with its own number (NCS/EXP/2026/0001), so it can be printed again.
 */
class HrLetterController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $by = $this->allowed($request);
        $letters = HrLetter::query()->with('creator')
            ->when($request->filled('type'), fn ($q) => $q->where('type', $request->query('type')))
            ->orderByDesc('issued_on')->orderByDesc('id')->get();

        $designations = SalaryStructure::query()->pluck('designation', 'user_id');
        // The monthly salary (this month's CTC) and its split, for the appointment letter: only for salary approvers
        $canSalary = $by->canApproveSalary();
        $salaries = [];
        if ($canSalary) {
            $payroll = app(Payroll::class);
            $changes = \App\Models\SalaryCtcChange::query()->orderBy('from_month')->orderBy('id')->get()->groupBy('user_id');
            foreach (SalaryStructure::query()->get() as $s) {
                $salaries[$s->user_id] = [
                    'monthly' => $payroll->ctcFor($s, $changes->get($s->user_id), now()->format('Y-m')),
                    'basic_pct' => $s->basic_pct, 'hra_pct' => $s->hra_pct, 'variable_pct' => $s->variable_pct,
                ];
            }
        }
        $firstDay = DB::table('attendances')->selectRaw('user_id, MIN(date) AS first')->groupBy('user_id')->pluck('first', 'user_id');
        $people = User::query()->staff()->with(['designationRef', 'departmentRef'])->get()
            ->map(fn (User $u) => [
                'id' => $u->id,
                'name' => $u->name,
                'gender' => $u->gender,
                'is_active' => $u->is_active !== false,
                'designation' => $designations[$u->id] ?? $u->designationRef?->name,
                'department' => $u->departmentRef?->name,
                // A hint for the joining date: the first attendance, else when the login was made
                'first_day' => $firstDay[$u->id] ?? optional($u->created_at)->format('Y-m-d'),
                'salary' => $salaries[$u->id] ?? null,
            ])->sortBy('name')->values();

        $company = Company::query()->first();

        return response()->json([
            'data' => $letters->map(fn (HrLetter $l) => $this->present($l)),
            'people' => $people,
            'company' => [
                'name' => $company?->company_name ?: 'Namotech Consultancy Services LLP',
                'address' => $company?->address,
                'phone' => $company?->phone,
            ],
            'can_salary' => $canSalary,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $by = $this->allowed($request);
        $v = $this->validated($request);
        $letter = DB::transaction(function () use ($v, $by) {
            $v['ref_no'] = HrLetter::nextNumber($v['type'], $v['issued_on']);

            return HrLetter::query()->create($v + ['created_by' => $by->id]);
        });

        return response()->json(['data' => $this->present($letter->load('creator'))], 201);
    }

    public function update(Request $request, HrLetter $letter): JsonResponse
    {
        $this->allowed($request);
        $v = $this->validated($request);
        abort_if($v['type'] !== $letter->type, 422, 'The kind of letter cannot be changed.');
        $letter->update($v);

        return response()->json(['data' => $this->present($letter->fresh('creator'))]);
    }

    public function destroy(Request $request, HrLetter $letter): JsonResponse
    {
        $this->allowed($request);
        $letter->delete();

        return response()->json(['message' => 'Deleted']);
    }

    /** Salary slips of a month: the approved sheet when the month is approved, else the sheet as it is now */
    public function salarySlips(Request $request, Payroll $payroll): JsonResponse
    {
        $by = $this->allowed($request);
        abort_unless($by->canApproveSalary(), 403, 'Only a full administrator or a salary approver can print salary slips.');
        $v = $request->validate(['month' => ['required', 'date_format:Y-m']]);

        $sheet = $payroll->month($v['month']);
        $approval = SalaryApproval::query()->where('month', $v['month'])->first();
        $approved = $approval?->status === 'approved' && is_array($approval->sheet);
        $users = $approved ? $approval->sheet : $sheet['users'];

        $info = User::query()->with(['designationRef', 'departmentRef'])->whereIn('id', collect($users)->pluck('user_id'))->get()->keyBy('id');

        return response()->json([
            'month' => $v['month'],
            'days_in_month' => $sheet['days_in_month'],
            'before_start' => $sheet['before_start'],
            'approved' => $approved,
            'complete' => $sheet['complete'],
            'data' => collect($users)->filter(fn ($u) => ($u['ctc'] ?? null) !== null)->map(fn ($u) => $sheet['before_start'] && ! $approved
                // Before salary was worked out in the software: a full month from the fixed CTC, changed by hand before printing
                ? array_merge($u, [
                    'pay_days' => $sheet['days_in_month'],
                    'basic' => $u['fixed']['basic'] ?? null, 'hra' => $u['fixed']['hra'] ?? null,
                    'variable' => isset($u['fixed']) ? round($u['ctc'] - $u['fixed']['basic'] - $u['fixed']['hra'], 2) : null,
                    'earned' => $u['ctc'], 'advance_cut' => 0, 'net' => $u['ctc'], 'count' => [],
                ])
                : $u)->map(fn ($u) => [
                'user_id' => $u['user_id'],
                'name' => $u['name'],
                'designation' => $u['designation'] ?? $info[$u['user_id']]?->designationRef?->name,
                'department' => $info[$u['user_id']]?->departmentRef?->name,
                'count' => $u['count'] ?? [],
                'pay_days' => $u['pay_days'] ?? null,
                'ctc' => $u['ctc'],
                'basic' => $u['basic'], 'hra' => $u['hra'], 'variable' => $u['variable'],
                'earned' => $u['earned'],
                'advance_cut' => $u['advance_cut'] ?? 0,
                'net' => $u['net'],
                'bank' => $u['bank'] ?? null,
                'fixed' => $u['fixed'] ?? null,
            ])->values(),
        ]);
    }

    private function validated(Request $request): array
    {
        $v = $request->validate([
            'type' => ['required', Rule::in(array_keys(HrLetter::TYPES))],
            'user_id' => ['nullable', 'integer', 'exists:users,id'],
            'person_name' => ['required', 'string', 'max:150'],
            'issued_on' => ['required', 'date'],
            'status' => ['nullable', Rule::in(['pending', 'accepted', 'withdrawn'])],
            'fields' => ['nullable', 'array'],
            'fields.*' => ['nullable', 'string', 'max:5000'],
        ], ['person_name.required' => 'Enter the name of the person.']);
        $v['fields'] = array_map(fn ($x) => $x === null ? null : trim($x), $v['fields'] ?? []);
        if ($v['type'] !== 'resignation') $v['status'] = null;
        else $v['status'] ??= 'pending';

        return $v;
    }

    private function present(HrLetter $l): array
    {
        return [
            'id' => $l->id,
            'type' => $l->type,
            'ref_no' => $l->ref_no,
            'user_id' => $l->user_id,
            'person_name' => $l->person_name,
            'issued_on' => optional($l->issued_on)->format('Y-m-d'),
            'fields' => $l->fields ?? [],
            'status' => $l->status,
            'created_by' => $l->creator?->name,
            'created_at' => optional($l->created_at)->toIso8601String(),
        ];
    }

    private function allowed(Request $request): User
    {
        $user = $request->user();
        abort_unless($user instanceof User && ($user->isFullAdmin() || in_array('hr_letters', $user->effectiveModules(), true)), 403, 'You do not have access to HR Letters.');

        return $user;
    }
}
