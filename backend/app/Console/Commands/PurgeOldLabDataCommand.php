<?php

namespace App\Console\Commands;

use App\Models\Document;
use App\Services\RegistrationAttachments;
use Illuminate\Console\Command;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * One time (January 2027): a fresh start for the lab side.
 *  - Client registrations of 2026 and before go, with what hangs on them: reports (lab and final) and each
 *    material's sheet, stage logs, the registration copies, old billing / SMS rows, their job, their scan files.
 *    2027 registrations (UID NAMO/MC/2027/... or registered on or after 1 Jan 2027) and their reports stay.
 *  - Invoices, credit notes (bills) and performa invoices: every record, any date.
 *  - ULR (pool and register) is not touched.
 * Nothing can be brought back: there is no archive.
 *
 *   php artisan data:purge-old            shows what would go (nothing is deleted)
 *   php artisan data:purge-old --apply    deletes it
 */
class PurgeOldLabDataCommand extends Command
{
    protected $signature = 'data:purge-old {--apply : Delete (without it, only the counts are shown)} {--keep-files : Leave the scan files on disk (for a test run)}';

    protected $description = 'Delete client registrations and lab / final reports of 2026 and before, and all invoices, credit notes and performa invoices';

    private const CUTOFF = '2027-01-01';

    /** Each material's report sheet, keyed by iReportId */
    private const REPORT_SHEETS = [
        'cube_reports', 'concretecore_report', 'concretebeam_report', 'bitumencore_report', 'bitumenloose_report',
        'bricks_report', 'ferrocover_report', 'interlockingtiles_report', 'mainholecover_report', 'mes_report',
        'sand_report', 'water_report',
    ];

    public function handle(): int
    {
        $apply = (bool) $this->option('apply');
        $year = (int) substr(self::CUTOFF, 0, 4);

        $isKept = function (object $r) use ($year): bool {
            if (preg_match('~^NAMO/MC/(\d{4})/~', trim((string) $r->uid_no), $m)) {
                return (int) $m[1] >= $year;
            }

            return (string) $r->received_date >= self::CUTOFF;
        };
        $regs = DB::table('client_registration')->get(array_merge(['iClientId', 'uid_no', 'received_date'], RegistrationAttachments::FIELDS));
        [$kept, $old] = $regs->partition($isKept);
        $keepUids = $kept->pluck('uid_no')->map(fn ($u) => trim((string) $u))->filter()->unique();
        $oldIds = $old->pluck('iClientId')->map(fn ($id) => (int) $id)->values();
        $oldUids = $old->pluck('uid_no')->map(fn ($u) => trim((string) $u))->filter()->unique()->diff($keepUids)->values();

        // A report goes when it is not on a kept UID and is either on a deleted registration's UID or made before 2027
        $keepSet = $keepUids->flip();
        $oldSet = $oldUids->flip();
        $reportIds = DB::table('reports')->get(['iReportId', 'uid_no', 'create_date'])
            ->filter(fn ($r) => ! $keepSet->has(trim((string) $r->uid_no))
                && ($oldSet->has(trim((string) $r->uid_no)) || (string) $r->create_date < self::CUTOFF))
            ->pluck('iReportId')->map(fn ($id) => (int) $id)->values();
        $jobIds = DB::table('workflow_jobs')->whereIn('uid_no', $oldUids->all())->pluck('id')->map(fn ($id) => (int) $id)->values();
        $files = $old->flatMap(fn ($r) => collect(RegistrationAttachments::FIELDS)->map(fn ($f) => trim((string) ($r->{$f} ?? ''))))
            ->filter(fn ($p) => $p !== '' && ! preg_match('#^https?://#i', $p))->unique()->values();

        $this->info('Keeps: '.$kept->count().' registrations of 2027 ('.$keepUids->implode(', ').') and their reports. ULR is not touched.');
        $this->table(['Deletes', 'Rows'], [
            ['Client registrations (2026 and before)', $oldIds->count()],
            ['Lab / final reports (2026 and before)', $reportIds->count()],
            ['Jobs of those registrations', $jobIds->count()],
            ['Scan files on this server', $files->count()],
            ['Invoices and credit notes (all)', $this->count('bills')],
            ['Performa invoices (all)', $this->count('performa_invoices')],
            ['Old billing rows (not on a 2027 UID)', Schema::hasTable('billing') ? DB::table('billing')->whereNotIn('uid_no', $keepUids->all() ?: [''])->count() : 0],
        ]);

        if (! $apply) {
            $this->warn('Nothing deleted. Run again with --apply to delete. There is no undo.');

            return self::SUCCESS;
        }

        // Reports and each material's sheet
        foreach (self::REPORT_SHEETS as $t) {
            $this->deleteIn($t, 'iReportId', $reportIds);
        }
        $this->deleteIn('report_versions', 'report_id', $reportIds);
        $this->deleteIn('technical_reviews', 'report_id', $reportIds);
        $this->deleteIn('dispatches', 'report_id', $reportIds);
        $this->deleteIn('audit_logs', 'model_id', $reportIds, fn ($q) => $q->where('model_type', 'Report'));
        $this->deleteIn('reports', 'iReportId', $reportIds);
        // Sheets left from the old software with no report at all
        $reportsLeft = DB::table('reports')->pluck('iReportId')->all();
        foreach (self::REPORT_SHEETS as $t) {
            if (Schema::hasTable($t)) {
                DB::table($t)->whereNotIn('iReportId', $reportsLeft ?: [0])->delete();
            }
        }
        // The old software's copy of the reports list: rows not on a 2027 UID
        if (Schema::hasTable('all_reports')) {
            DB::table('all_reports')->whereNotIn('uid_no', $keepUids->all() ?: [''])->delete();
        }

        // What hangs on the registrations
        $this->deleteIn('stage_logs', 'registration_id', $oldIds);
        $this->deleteIn('dispatches', 'registration_id', $oldIds);
        $this->deleteIn('outsource_assignments', 'registration_id', $oldIds);
        $this->deleteIn('sms_reminder_log', 'iClientId', $oldIds);
        $this->deleteIn('client_registrations', 'iClientId', $oldIds);
        // Old billing / registration-change rows not on a 2027 UID (some are on UIDs no registration has any more)
        foreach (['billing', 'client_registration_update'] as $t) {
            if (Schema::hasTable($t)) {
                DB::table($t)->whereNotIn('uid_no', $keepUids->all() ?: [''])->delete();
            }
        }
        if (Schema::hasColumn('work_orders', 'registration_id')) {
            foreach ($oldIds->chunk(500) as $chunk) {
                DB::table('work_orders')->whereIn('registration_id', $chunk->all())->update(['registration_id' => null]);
            }
        }
        foreach (['job_stage_tracking', 'job_timeline', 'job_assignments', 'samples', 'test_results'] as $t) {
            $this->deleteIn($t, 'job_id', $jobIds);
        }
        $this->deleteIn('workflow_jobs', 'id', $jobIds);
        $this->deleteIn('audit_logs', 'model_id', $oldIds, fn ($q) => $q->where('model_type', 'Registration'));
        $this->deleteIn('client_registration', 'iClientId', $oldIds);

        // Scan files, and their Documents records
        foreach ($this->option('keep-files') ? [] : $files as $path) {
            foreach (Document::with('versions')->where('file_path', $path)->get() as $document) {
                foreach ($document->versions as $version) {
                    RegistrationAttachments::deleteFile((string) $version->file_path);
                }
                $document->versions()->delete();
                $document->delete();
            }
            RegistrationAttachments::deleteFile($path);
        }

        // Billing: every invoice, credit note and performa invoice
        DB::table('audit_logs')->whereIn('model_type', ['Bill', 'PerformaInvoice', 'CreditNote'])->delete();
        foreach (['bills', 'performa_invoices', 'invoices', 'invoice_list'] as $t) {
            if (Schema::hasTable($t)) {
                DB::table($t)->delete();
            }
        }

        $this->info('Deleted. Left: '.DB::table('client_registration')->count().' registrations, '
            .DB::table('reports')->count().' reports, '.$this->count('bills').' bills, '.$this->count('performa_invoices').' performa invoices.');

        return self::SUCCESS;
    }

    private function count(string $table): int
    {
        return Schema::hasTable($table) ? DB::table($table)->count() : 0;
    }

    /** Deletes in batches of 500, so no query is huge on the shared server; a table or column that is not there is skipped */
    private function deleteIn(string $table, string $column, Collection $values, ?\Closure $also = null): void
    {
        if ($values->isEmpty() || ! Schema::hasTable($table) || ! Schema::hasColumn($table, $column)) {
            return;
        }
        foreach ($values->chunk(500) as $chunk) {
            DB::table($table)->whereIn($column, $chunk->all())->when($also, $also)->delete();
        }
    }
}
