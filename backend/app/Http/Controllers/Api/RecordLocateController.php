<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

/**
 * The record a page address names (/reports/NCS-LAB-2026-109211, /billing/ncs-2026-27-0002): the page opens it on a
 * fresh load or a link. Numbers in the address have "/" and spaces as "-" (slugOf in the app), so they are compared
 * the same way. Only the id is given here; the page loads the record through its own API, which checks access.
 */
class RecordLocateController extends Controller
{
    /** A column as it reads in the address */
    private static function slugged(string $column): string
    {
        return "REPLACE(REPLACE(REPLACE(TRIM($column), '\\\\', '-'), '/', '-'), ' ', '-')";
    }

    public function show(string $kind, string $slug): JsonResponse
    {
        $slug = trim($slug);
        abort_if($slug === '' || strlen($slug) > 120, 404);

        $found = match ($kind) {
            'report' => $this->report($slug),
            'ndt' => $this->bySlug('ndt_reports', 'report_no', $slug),
            'quotation' => $this->bySlug('quotations', 'quotation_no', $slug),
            'proposal' => $this->bySlug('proposals', 'ref_no', $slug),
            'bill' => $this->bill($slug),
            'dpr' => $this->dpr($slug),
            'inquiry' => $this->bySlug('inquiries', 'inquiry_no', $slug),
            'request' => $this->bySlug('staff_requests', 'request_no', $slug),
            'task' => ctype_digit($slug) ? DB::table('tasks')->where('id', (int) $slug)->first(['id']) : null,
            default => null,
        };
        abort_if(! $found, 404, 'Not found');

        return response()->json(['data' => (array) $found]);
    }

    private function bySlug(string $table, string $column, string $slug): ?object
    {
        return DB::table($table)->whereRaw(self::slugged($column).' = ?', [$slug])->orderByDesc('id')->first(['id']);
    }

    /** Lab report by its full ULR (NCS-LAB-2026-109211); older rows keep only the number, so the year is the report's date */
    private function report(string $slug): ?object
    {
        $cols = ['iReportId as id', 'report_type as type'];
        $row = DB::table('reports')->whereRaw(self::slugged('ulr_no').' = ?', [$slug])->orderByDesc('iReportId')->first($cols);
        if ($row) {
            return $row;
        }
        if (preg_match('/^NCS-LAB-(\d{4})-(\d+[A-Z]*)$/i', $slug, $m)) {
            return DB::table('reports')->where('ulr_no', $m[2])->whereYear('create_date', (int) $m[1])
                ->orderByDesc('iReportId')->first($cols)
                ?? DB::table('reports')->where('ulr_no', $m[2])->orderByDesc('iReportId')->first($cols);
        }
        // A report without a ULR yet is addressed by its id (r-3172)
        if (preg_match('/^r-(\d+)$/i', $slug, $m)) {
            return DB::table('reports')->where('iReportId', (int) $m[1])->first($cols);
        }

        return null;
    }

    /** Invoice by company and number (ncs-2026-27-0002): the two companies number their invoices on their own */
    private function bill(string $slug): ?object
    {
        if (! preg_match('/^([a-z]+)-(.+)$/i', $slug, $m)) {
            return null;
        }

        return DB::table('bills')->where('company', strtolower($m[1]))
            ->whereRaw(self::slugged('invoice_no').' = ?', [$m[2]])->orderByDesc('id')->first(['id']);
    }

    /** DPR by its project and number (5-DPR-001): DPR numbers start again in every project */
    private function dpr(string $slug): ?object
    {
        if (! preg_match('/^(\d+)-(.+)$/', $slug, $m)) {
            return null;
        }

        return DB::table('pmc_reports')->where('project_id', (int) $m[1])
            ->whereRaw(self::slugged('report_no').' = ?', [$m[2]])->orderByDesc('id')->first(['id', 'project_id']);
    }
}
