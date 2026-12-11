<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * PMC projects: one "Assigned to" list (kept in site_engineer_ids) takes in the Project Manager and the Senior PM;
 * the Project Manager stays as the one who checks the DPRs. The site's location (and radius) is added: checking in
 * there counts like checking in at the office for the people assigned.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('pmc_projects', 'site_lat')) {
            Schema::table('pmc_projects', function (Blueprint $table) {
                $table->decimal('site_lat', 10, 7)->nullable();
                $table->decimal('site_lng', 10, 7)->nullable();
                $table->unsignedInteger('site_radius')->default(200);
                $table->string('site_link', 500)->nullable();
            });
        }
        foreach (DB::table('pmc_projects')->get(['id', 'project_manager_id', 'senior_pm_id', 'site_engineer_ids']) as $p) {
            $ids = array_map('intval', (array) (json_decode((string) $p->site_engineer_ids, true) ?: []));
            $all = array_values(array_unique(array_filter([(int) $p->project_manager_id, ...$ids, (int) $p->senior_pm_id])));
            DB::table('pmc_projects')->where('id', $p->id)->update(['site_engineer_ids' => json_encode($all), 'senior_pm_id' => null]);
        }
    }

    public function down(): void
    {
        Schema::table('pmc_projects', fn (Blueprint $table) => $table->dropColumn(['site_lat', 'site_lng', 'site_radius', 'site_link']));
    }
};
