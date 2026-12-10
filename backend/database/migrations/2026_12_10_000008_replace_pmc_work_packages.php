<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * PMC: the 15 standard work packages replace the first list in every project. Packages typed by users stay, after them.
 * DPRs are not touched. The same list is in frontend/src/lib/pmc.ts (WORK_PACKAGES) for new projects.
 */
return new class extends Migration
{
    private const OLD = [
        'Site cleaning, levelling & earthwork',
        'PEB foundations (footings, pedestals, plinth beam)',
        'PEB structure erection & sheeting',
        'PEB industrial flooring',
        'Machine foundations',
        'Internal roads (subgrade / GSB / WBM / PQC)',
        'Security cabins (2 Nos.)',
        'EOT crane (2 × 5 MT) & crane rail',
        'Weighbridge (100 MT)',
        'Transformer foundation (500 kVA)',
    ];

    private const NEW = [
        'Site Clearing, Levelling & Earthwork',
        'Excavation & Foundation Preparation',
        'Reinforcement & Shuttering Work',
        'RCC & Concrete Works',
        'Backfilling & Soil Compaction',
        'PEB Foundation & Anchor Bolt Installation',
        'Industrial Flooring & Pavement Works',
        'Road & Drainage Works',
        'Heavy Machinery & Equipment Foundations',
        'Building & Ancillary Civil Works',
        'Material Inspection & Approval',
        'Quality Control & Field Testing',
        'MEP & Electrical Works',
        'Safety, Housekeeping & Site Compliance',
        'Rectification & Rework Activities',
    ];

    public function up(): void
    {
        $this->swap(self::OLD, self::NEW);
    }

    public function down(): void
    {
        $this->swap(self::NEW, self::OLD);
    }

    private function swap(array $from, array $to): void
    {
        $drop = array_map('mb_strtolower', [...$from, ...$to]);
        foreach (DB::table('pmc_projects')->get(['id', 'work_packages']) as $p) {
            $typed = array_filter((array) json_decode((string) $p->work_packages, true),
                fn ($x) => is_string($x) && ! in_array(mb_strtolower(trim($x)), $drop, true));
            DB::table('pmc_projects')->where('id', $p->id)->update(['work_packages' => json_encode([...$to, ...array_values($typed)])]);
        }
    }
};
