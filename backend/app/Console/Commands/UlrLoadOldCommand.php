<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/**
 * One time (January 2027): the Add ULR list becomes the old software's ULR list, as it is in a phpMyAdmin
 * export of the old software's ulr_link table (e.g. namoteuj_ncrcsw.sql). Nothing reads the old database:
 * only the uploaded file. Every ULR comes with its date; a ULR with a UID there shows "(Assigned)" in the
 * Add ULR dropdown, one without is free. The present ULR table is kept as ulr_link_before (to undo), then
 * ulr_link and ulr_copy are emptied and filled from the file. Nothing of the present table is kept.
 * Manage ULR Register stays empty (no row is marked linked_at): it lists what is linked from now on.
 *
 *   php artisan ulr:load-old ~/namoteuj_ncrcsw.sql            shows the counts (nothing changes)
 *   php artisan ulr:load-old ~/namoteuj_ncrcsw.sql --apply    replaces the ULR list
 */
class UlrLoadOldCommand extends Command
{
    protected $signature = 'ulr:load-old {file : The old software\'s ulr_link export (.sql from phpMyAdmin)} {--apply : Replace the ULR list (without it, only the counts are shown)}';

    protected $description = 'Replace the ULR list with the old software\'s ULR list from its phpMyAdmin export file';

    private const COLUMNS = ['id', 'uid_no', 'ulr_no', 'date', 'ndate', 'name_of_department', 'name_of_agency', 'name_of_project',
        'sample_details', 'qty', 'parameters', 'testing_period', 'sample_received_date', 'report_dispatch_date', 'bill_details', 'signature_remark'];

    public function handle(): int
    {
        $path = (string) $this->argument('file');
        if (str_starts_with($path, '~/')) {
            $path = rtrim((string) (getenv('HOME') ?: ''), '/').substr($path, 1);
        }
        if (! is_file($path) || ! is_readable($path)) {
            $this->error("File not found: {$path}");
            return self::FAILURE;
        }

        @ini_set('memory_limit', '512M');
        $statements = $this->insertStatements($path);
        if (! $statements) {
            $this->error('No "INSERT INTO `ulr_link`" rows in this file. Export the ulr_link table of the old software from phpMyAdmin (format SQL).');
            return self::FAILURE;
        }

        // Old rows hold 0000-00-00 dates: no strict date checks for this run only
        $mode = DB::selectOne('SELECT @@SESSION.sql_mode AS m')->m;
        DB::statement("SET SESSION sql_mode = ''");
        DB::statement('SET NAMES utf8mb4');
        try {
            // The file's rows go into a scratch table first (MySQL reads the file's own INSERT lines)
            DB::statement('DROP TEMPORARY TABLE IF EXISTS ulr_link_old');
            DB::statement('CREATE TEMPORARY TABLE ulr_link_old (
                id INT NOT NULL, uid_no VARCHAR(222) NOT NULL DEFAULT \'\', ulr_no VARCHAR(222) NOT NULL DEFAULT \'\', `date` DATE NULL,
                ndate VARCHAR(222) NOT NULL DEFAULT \'\', name_of_department VARCHAR(222) NOT NULL DEFAULT \'\',
                name_of_agency VARCHAR(222) NOT NULL DEFAULT \'\', name_of_project VARCHAR(888) NOT NULL DEFAULT \'\',
                sample_details VARCHAR(222) NOT NULL DEFAULT \'\', qty VARCHAR(222) NOT NULL DEFAULT \'\',
                parameters VARCHAR(222) NOT NULL DEFAULT \'\', testing_period VARCHAR(222) NOT NULL DEFAULT \'\',
                sample_received_date DATE NULL, report_dispatch_date DATE NULL,
                bill_details VARCHAR(222) NOT NULL DEFAULT \'\', signature_remark VARCHAR(222) NOT NULL DEFAULT \'\'
            ) DEFAULT CHARSET=utf8mb4');
            foreach ($statements as $sql) {
                DB::unprepared($sql);
            }

            $file = DB::selectOne("SELECT COUNT(*) AS n, SUM(TRIM(uid_no) <> '') AS used, MAX(`date`) AS last FROM ulr_link_old");
            $now = DB::selectOne("SELECT COUNT(*) AS n, SUM(TRIM(uid_no) <> '') AS used, SUM(linked_at IS NOT NULL) AS reg FROM ulr_link");
            $this->table(['', 'ULRs', 'Assigned', 'Free', 'In Manage ULR Register'], [
                ['In the file (old software)', (int) $file->n, (int) $file->used, (int) $file->n - (int) $file->used, '-'],
                ['Now in this software', (int) $now->n, (int) $now->used, (int) $now->n - (int) $now->used, (int) $now->reg],
                ['After --apply', (int) $file->n, (int) $file->used, (int) $file->n - (int) $file->used, 0],
            ]);
            $this->line('Latest ULR date in the file: '.($file->last ? date('d/m/Y', strtotime((string) $file->last)) : '-').'. ULRs of later dates come from the Add ULR Excel import.');

            if (! $this->option('apply')) {
                $this->warn('Nothing changed. Run again with --apply to replace the ULR list (the present one is kept as table ulr_link_before).');
                return self::SUCCESS;
            }

            DB::statement('DROP TABLE IF EXISTS ulr_link_before');
            DB::statement('CREATE TABLE ulr_link_before AS SELECT * FROM ulr_link');
            DB::statement('TRUNCATE TABLE ulr_copy');
            DB::statement('TRUNCATE TABLE ulr_link');
            $cols = implode(', ', array_map(fn ($c) => "`{$c}`", self::COLUMNS));
            $select = implode(', ', array_map(fn ($c) => in_array($c, ['sample_received_date', 'report_dispatch_date'], true)
                ? "IF(YEAR(`{$c}`) = 0, NULL, `{$c}`)" : "`{$c}`", self::COLUMNS));
            DB::statement("INSERT INTO ulr_link ({$cols}, linked_at) SELECT {$select}, NULL FROM ulr_link_old");
            DB::statement('DROP TEMPORARY TABLE IF EXISTS ulr_link_old');

            $after = DB::selectOne("SELECT COUNT(*) AS n, SUM(TRIM(uid_no) <> '') AS used FROM ulr_link");
            $this->info("Done: {$after->n} ULRs, {$after->used} assigned. Manage ULR Register is empty. The old list is kept as table ulr_link_before.");
            return self::SUCCESS;
        } finally {
            DB::statement('SET SESSION sql_mode = ?', [$mode]);
        }
    }

    /** The file's "INSERT INTO `ulr_link` ..." statements, aimed at the scratch table */
    private function insertStatements(string $path): array
    {
        $out = [];
        $current = null;
        $fh = fopen($path, 'rb');
        while (($line = fgets($fh)) !== false) {
            if ($current === null) {
                if (str_starts_with($line, 'INSERT INTO `ulr_link` ')) {
                    $current = 'INSERT INTO `ulr_link_old` '.substr($line, strlen('INSERT INTO `ulr_link` '));
                }
            } else {
                $current .= $line;
            }
            // A statement ends with ");" at the end of a line (newlines inside values are written as \n)
            if ($current !== null && preg_match('/\);\s*$/', $line)) {
                $out[] = $current;
                $current = null;
            }
        }
        fclose($fh);

        return $out;
    }
}
