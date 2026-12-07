<?php

namespace App\Http\Controllers\Api;

use App\Services\AdminActivity;
use App\Services\AdminAlert;
use App\Services\Timeline;
use App\Http\Controllers\Controller;
use App\Models\DailyExpense;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Daily Expenses is the office cash book: every entry has the cash in hand before it
 * (opening balance) and after it (closing = opening + income − expense), in date order.
 */
class ExpenseController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = $this->filtered($request);

        $expenses = (clone $query)
            ->orderByDesc('date')
            ->orderByDesc('iExpensesId')
            ->get()
            ->map(fn (DailyExpense $e): array => $this->row($e));

        $sums = (clone $query)->selectRaw('SUM(CAST(NULLIF(total_income, \'\') AS DECIMAL(14,2))) AS income, SUM(CAST(NULLIF(total_expenses, \'\') AS DECIMAL(14,2))) AS expense')->first();
        $last = DailyExpense::query()->orderByDesc('date')->orderByDesc('iExpensesId')->first();

        $summary = [
            'total_income' => (float) ($sums->income ?? 0),
            'total_expenses' => (float) ($sums->expense ?? 0),
            // Cash in hand now: closing balance of the latest entry
            'cash_in_hand' => $last ? (float) ($last->closing_balance ?: 0) : 0.0,
        ];

        $categories = DailyExpense::query()->whereNotNull('expenses_category')->where('expenses_category', '!=', '')
            ->distinct()->orderBy('expenses_category')->pluck('expenses_category');

        return response()->json(['data' => $expenses, 'summary' => $summary, 'categories' => $categories]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $this->validated($request);

        $id = DB::transaction(function () use ($validated): int {
            $nextId = ((int) DB::table('daily_expenses')->lockForUpdate()->max('iExpensesId')) + 1;

            // `id` is the table's own auto number; iExpensesId is the entry number the app uses
            DB::table('daily_expenses')->insert([
                'iExpensesId' => $nextId,
                'date' => $validated['date'],
                'opening_balance' => '0',
                'total_income' => (string) ($validated['total_income'] ?? 0),
                'total_expenses' => (string) ($validated['total_expenses'] ?? 0),
                'closing_balance' => '0',
                'expenses_category' => $validated['category'],
                'expenses_remark' => $validated['remark'] ?? '',
                'payment_mode' => $validated['payment_mode'] ?? '',
                'remark' => '',
                'person_name' => $validated['person_name'] ?? '',
                'created_date' => now(),
            ]);
            $this->rebalanceFrom($validated['date']);

            return $nextId;
        });

        Timeline::log('DailyExpense', $id, 'created', 'Created · '.$validated['category']);
        AdminAlert::send('activity_expenses', 'New expense · '.$validated['category'],
            AdminActivity::line([(float) ($validated['total_expenses'] ?? 0) ? '₹'.number_format((float) $validated['total_expenses']) : null, $validated['person_name'] ?? null, 'by '.AdminAlert::who()]));

        return response()->json(['message' => 'Expense recorded', 'id' => $id], 201);
    }

    public function monthlySummary(): JsonResponse
    {
        $expenses = DB::table('daily_expenses')
            ->select(
                'expenses_category',
                DB::raw('SUM(CAST(NULLIF(total_expenses, \'\') AS DECIMAL(14,2))) as total')
            )
            ->whereMonth('date', now()->month)
            ->whereYear('date', now()->year)
            ->where('total_expenses', '>', '0')
            ->groupBy('expenses_category')
            ->orderByDesc('total')
            ->get();

        return response()->json(['data' => $expenses]);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $expense = DailyExpense::where('iExpensesId', $id)->firstOrFail();
        $validated = $this->validated($request);
        $oldDate = optional($expense->date)->format('Y-m-d');

        DB::transaction(function () use ($expense, $validated, $oldDate): void {
            DB::table('daily_expenses')->where('iExpensesId', $expense->iExpensesId)->update([
                'date' => $validated['date'],
                'expenses_category' => $validated['category'],
                'total_income' => (string) ($validated['total_income'] ?? 0),
                'total_expenses' => (string) ($validated['total_expenses'] ?? 0),
                'payment_mode' => $validated['payment_mode'] ?? '',
                'expenses_remark' => $validated['remark'] ?? '',
                'person_name' => $validated['person_name'] ?? '',
            ]);
            $this->rebalanceFrom(min(array_filter([$oldDate, $validated['date']])));
        });
        Timeline::log('DailyExpense', $expense->iExpensesId, 'updated', 'Updated · '.$validated['category']);

        return response()->json(['message' => 'Expense updated']);
    }

    public function destroy(int $id): JsonResponse
    {
        $expense = DailyExpense::where('iExpensesId', $id)->firstOrFail();
        $date = optional($expense->date)->format('Y-m-d');

        DB::transaction(function () use ($expense, $date): void {
            DB::table('daily_expenses')->where('iExpensesId', $expense->iExpensesId)->delete();
            if ($date) $this->rebalanceFrom($date);
        });
        Timeline::log('DailyExpense', $id, 'deleted', 'Deleted · '.$expense->expenses_category);

        return response()->json(['message' => 'Expense deleted']);
    }

    public function export(Request $request): JsonResponse
    {
        $expenses = $this->filtered($request)
            ->orderByDesc('date')
            ->orderByDesc('iExpensesId')
            ->get()
            ->map(fn (DailyExpense $e): array => $this->row($e));

        return response()->json(['data' => $expenses]);
    }

    private function filtered(Request $request)
    {
        $startDate = $request->query('start_date');
        $endDate = $request->query('end_date');
        $category = $request->query('category');
        $type = $request->query('type');
        // Search: the particulars (stored in expenses_category), remark and person
        $search = trim((string) $request->query('q', ''));

        return DailyExpense::query()
            ->when($startDate, fn ($q) => $q->whereDate('date', '>=', $startDate))
            ->when($endDate, fn ($q) => $q->whereDate('date', '<=', $endDate))
            ->when($category, fn ($q) => $q->where('expenses_category', $category))
            ->when($search !== '', fn ($q) => $q->where(fn ($w) => $w->where('expenses_category', 'like', "%{$search}%")
                ->orWhere('expenses_remark', 'like', "%{$search}%")->orWhere('person_name', 'like', "%{$search}%")))
            ->when($type === 'income', fn ($q) => $q->whereRaw('CAST(NULLIF(total_income, \'\') AS DECIMAL(14,2)) > 0'))
            ->when($type === 'expense', fn ($q) => $q->whereRaw('CAST(NULLIF(total_expenses, \'\') AS DECIMAL(14,2)) > 0'));
    }

    private function row(DailyExpense $e): array
    {
        return [
            'id' => $e->iExpensesId,
            'date' => optional($e->date)->format('d/m/Y'),
            'date_iso' => optional($e->date)->format('Y-m-d'),
            'opening_balance' => (float) ($e->opening_balance ?: 0),
            'total_income' => (float) ($e->total_income ?: 0),
            'total_expenses' => (float) ($e->total_expenses ?: 0),
            'closing_balance' => (float) ($e->closing_balance ?: 0),
            'category' => $e->expenses_category,
            'remark' => $e->expenses_remark,
            'payment_mode' => $e->payment_mode,
            'person_name' => $e->person_name,
        ];
    }

    private function validated(Request $request): array
    {
        $validated = $request->validate([
            'date' => ['required', 'date'],
            'category' => ['required', 'string', 'max:222'],
            'total_income' => ['nullable', 'numeric', 'min:0'],
            'total_expenses' => ['nullable', 'numeric', 'min:0'],
            'payment_mode' => ['nullable', 'string', 'max:222'],
            'remark' => ['nullable', 'string', 'max:222'],
            'person_name' => ['nullable', 'string', 'max:222'],
        ], ['category.required' => 'Write the particulars (what the money was for).']);
        if ((float) ($validated['total_income'] ?? 0) <= 0 && (float) ($validated['total_expenses'] ?? 0) <= 0) {
            abort(response()->json(['message' => 'Enter the amount received or the amount spent.', 'errors' => ['total_expenses' => ['Enter an amount.']]], 422));
        }

        return $validated;
    }

    /**
     * Opening / closing cash balance of every entry from this date on, in date order
     * (same date: entry order). The first one starts from the closing balance of the entry before it.
     */
    private function rebalanceFrom(string $date): void
    {
        $before = DB::table('daily_expenses')->whereDate('date', '<', $date)
            ->orderByDesc('date')->orderByDesc('iExpensesId')->first(['closing_balance']);
        $balance = $before ? (float) ($before->closing_balance ?: 0) : null;

        $rows = DB::table('daily_expenses')->whereDate('date', '>=', $date)
            ->orderBy('date')->orderBy('iExpensesId')
            ->get(['iExpensesId', 'opening_balance', 'closing_balance', 'total_income', 'total_expenses']);

        foreach ($rows as $row) {
            // The very first entry of the book keeps the cash it started with
            $opening = $balance ?? (float) ($row->opening_balance ?: 0);
            $closing = round($opening + (float) ($row->total_income ?: 0) - (float) ($row->total_expenses ?: 0), 2);
            if ((float) $row->opening_balance !== $opening || (float) $row->closing_balance !== $closing) {
                DB::table('daily_expenses')->where('iExpensesId', $row->iExpensesId)
                    ->update(['opening_balance' => (string) $opening, 'closing_balance' => (string) $closing]);
            }
            $balance = $closing;
        }
    }
}
