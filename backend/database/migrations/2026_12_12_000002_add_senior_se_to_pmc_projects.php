<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** PMC: the project's Senior Site Engineer (one of the people assigned); every new DPR starts with them picked */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasColumn('pmc_projects', 'senior_se_id')) {
            return;
        }
        Schema::table('pmc_projects', fn (Blueprint $table) => $table->unsignedBigInteger('senior_se_id')->nullable());
    }

    public function down(): void
    {
        Schema::table('pmc_projects', fn (Blueprint $table) => $table->dropColumn('senior_se_id'));
    }
};
