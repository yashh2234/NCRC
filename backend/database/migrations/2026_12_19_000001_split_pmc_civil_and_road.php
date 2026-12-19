<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * PMC manpower: "Civil & Road" (saved as "Civil") becomes two columns, Civil and Road. DPRs and WPRs made before keep
 * their heading: their column is saved as "Civil & Road" from now on. Projects: new DPRs start with Civil and Road.
 */
return new class extends Migration
{
    public function up(): void
    {
        foreach (['pmc_reports', 'pmc_weekly_reports'] as $table) {
            DB::table($table)->select(['id', 'data'])->chunkById(100, function ($rows) use ($table): void {
                foreach ($rows as $row) {
                    $data = json_decode((string) $row->data, true);
                    $cols = is_array($data) ? ($data['man_cols'] ?? null) : null;
                    // One that has a Road column already was made with the two separate
                    if (! is_array($cols) || $this->at($cols, 'civil') === null || $this->at($cols, 'road') !== null) {
                        continue;
                    }
                    $data['man_cols'][$this->at($cols, 'civil')] = 'Civil & Road';
                    DB::table($table)->where('id', $row->id)->update(['data' => json_encode($data)]);
                }
            });
        }
        foreach (DB::table('pmc_projects')->whereNotNull('man_columns')->get(['id', 'man_columns']) as $p) {
            $cols = json_decode((string) $p->man_columns, true);
            if (! is_array($cols) || $this->at($cols, 'civil') === null || $this->at($cols, 'road') !== null) {
                continue;
            }
            array_splice($cols, $this->at($cols, 'civil') + 1, 0, ['Road']);
            DB::table('pmc_projects')->where('id', $p->id)->update(['man_columns' => json_encode(array_slice($cols, 0, 6))]);
        }
    }

    private function at(array $cols, string $name): ?int
    {
        foreach (array_values($cols) as $i => $c) {
            if (mb_strtolower(trim((string) $c)) === $name) {
                return $i;
            }
        }

        return null;
    }

    public function down(): void
    {
        // The old heading was only a label: nothing to undo
    }
};
