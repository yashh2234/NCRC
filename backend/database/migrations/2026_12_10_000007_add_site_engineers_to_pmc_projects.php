<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** PMC: a project has several Site Engineers (user ids). The one set before is carried over; its old column is no longer used. */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasColumn('pmc_projects', 'site_engineer_ids')) {
            return;
        }
        Schema::table('pmc_projects', fn (Blueprint $table) => $table->json('site_engineer_ids')->nullable());
        foreach (DB::table('pmc_projects')->whereNotNull('site_engineer_id')->get(['id', 'site_engineer_id']) as $p) {
            DB::table('pmc_projects')->where('id', $p->id)->update(['site_engineer_ids' => json_encode([(int) $p->site_engineer_id])]);
        }
    }

    public function down(): void
    {
        Schema::table('pmc_projects', fn (Blueprint $table) => $table->dropColumn('site_engineer_ids'));
    }
};
