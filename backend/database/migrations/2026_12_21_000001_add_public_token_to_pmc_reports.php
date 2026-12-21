<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

/**
 * Secret key of the public link of the PMC reports (QR code on the print → reports.namotech.in/{d|w|v|s}/{token}),
 * as the lab reports have. Reports already approved (final for site visits) get theirs here.
 */
return new class extends Migration
{
    /** table => the status at which the report is public */
    private const TABLES = [
        'pmc_reports' => 'approved',
        'pmc_weekly_reports' => 'approved',
        'pmc_schedule_updates' => 'approved',
        'pmc_visit_reports' => 'final',
    ];

    public function up(): void
    {
        foreach (self::TABLES as $table => $status) {
            if (! Schema::hasColumn($table, 'public_token')) {
                Schema::table($table, function ($t): void {
                    $t->string('public_token', 40)->nullable()->unique();
                });
            }
            DB::table($table)->where('status', $status)->whereNull('public_token')->orderBy('id')->pluck('id')
                ->each(fn ($id) => DB::table($table)->where('id', $id)->update(['public_token' => Str::random(20)]));
        }
    }

    public function down(): void
    {
        foreach (array_keys(self::TABLES) as $table) {
            if (Schema::hasColumn($table, 'public_token')) {
                Schema::table($table, function ($t): void {
                    $t->dropUnique(['public_token']);
                    $t->dropColumn('public_token');
                });
            }
        }
    }
};
