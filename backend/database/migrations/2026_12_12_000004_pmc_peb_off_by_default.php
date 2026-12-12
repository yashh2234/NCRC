<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * PMC: PEB is no longer a manpower column by default. Projects still on the old default (Civil, PEB, Others) start
 * their next DPR without PEB, unless one of their DPRs has PEB numbers written.
 */
return new class extends Migration
{
    public function up(): void
    {
        foreach (DB::table('pmc_projects')->get(['id', 'man_columns']) as $p) {
            $cols = json_decode((string) $p->man_columns, true);
            if (! is_array($cols) || array_map('strtolower', $cols) !== ['civil', 'peb', 'others']) {
                continue;
            }
            $usedPeb = false;
            foreach (DB::table('pmc_reports')->where('project_id', $p->id)->pluck('data') as $raw) {
                $d = json_decode((string) $raw, true);
                $k = array_search('peb', array_map(fn ($c) => strtolower(trim((string) $c)), (array) ($d['man_cols'] ?? [])), true);
                foreach ((array) ($d['manpower'] ?? []) as $row) {
                    $n = $k !== false ? ($row['n'][$k] ?? '') : ($row['peb'] ?? '');
                    if (trim((string) $n) !== '') {
                        $usedPeb = true;
                        break 2;
                    }
                }
            }
            if (! $usedPeb) {
                DB::table('pmc_projects')->where('id', $p->id)->update(['man_columns' => json_encode(['Civil', 'Others'])]);
            }
        }
    }

    public function down(): void {}
};
