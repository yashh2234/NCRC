<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** PMC: several people can check a project's DPRs (user ids). The one set before (project_manager_id) is carried over and stays the first. */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasColumn('pmc_projects', 'checker_ids')) {
            return;
        }
        Schema::table('pmc_projects', fn (Blueprint $table) => $table->json('checker_ids')->nullable());
        foreach (DB::table('pmc_projects')->whereNotNull('project_manager_id')->get(['id', 'project_manager_id']) as $p) {
            DB::table('pmc_projects')->where('id', $p->id)->update(['checker_ids' => json_encode([(int) $p->project_manager_id])]);
        }
    }

    public function down(): void
    {
        Schema::table('pmc_projects', fn (Blueprint $table) => $table->dropColumn('checker_ids'));
    }
};
