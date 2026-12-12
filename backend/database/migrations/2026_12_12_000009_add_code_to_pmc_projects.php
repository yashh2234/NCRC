<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** PMC project code (KLR): report numbers read PMC/KLR/DPR/001, PMC/KLR/WPR/001, PMC/KLR/SCH/001 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('pmc_projects', function (Blueprint $table) {
            $table->string('code', 10)->nullable()->unique()->after('short_name');
        });
    }

    public function down(): void
    {
        Schema::table('pmc_projects', function (Blueprint $table) {
            $table->dropUnique(['code']);
            $table->dropColumn('code');
        });
    }
};
