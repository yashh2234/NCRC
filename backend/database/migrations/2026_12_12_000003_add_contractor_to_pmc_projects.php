<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** PMC: the project's contractor; every new DPR starts with it (and can change it) */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasColumn('pmc_projects', 'contractor_name')) {
            return;
        }
        Schema::table('pmc_projects', fn (Blueprint $table) => $table->string('contractor_name', 300)->nullable());
    }

    public function down(): void
    {
        Schema::table('pmc_projects', fn (Blueprint $table) => $table->dropColumn('contractor_name'));
    }
};
