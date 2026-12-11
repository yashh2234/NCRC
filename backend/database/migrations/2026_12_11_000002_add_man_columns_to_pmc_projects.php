<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** PMC projects: their own manpower columns in the DPR (Civil, PEB, Others unless changed) */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('pmc_projects', 'man_columns')) {
            Schema::table('pmc_projects', fn (Blueprint $table) => $table->json('man_columns')->nullable());
        }
    }

    public function down(): void
    {
        Schema::table('pmc_projects', fn (Blueprint $table) => $table->dropColumn('man_columns'));
    }
};
