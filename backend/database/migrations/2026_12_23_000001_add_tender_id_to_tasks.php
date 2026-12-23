<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * tasks.tender_id: the daily task made for a tender closing in 4 days or less, so yesterday's can be
 * closed when today's is made, and all of them when the tender is submitted.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('tasks', 'tender_id')) {
            Schema::table('tasks', function (Blueprint $table): void {
                $table->unsignedBigInteger('tender_id')->nullable()->index();
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('tasks', 'tender_id')) {
            Schema::table('tasks', function (Blueprint $table): void {
                $table->dropIndex(['tender_id']);
                $table->dropColumn('tender_id');
            });
        }
    }
};
