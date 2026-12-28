<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * tenders.monitoring: 'Yes' = only watched, not being worked on. Such a tender gets no closing reminders and no
 * daily "submit" task (TenderDeadlines), and its open tender tasks are closed when it is set.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('tenders', 'monitoring')) {
            Schema::table('tenders', function (Blueprint $table): void {
                $table->string('monitoring', 3)->nullable();
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('tenders', 'monitoring')) {
            Schema::table('tenders', function (Blueprint $table): void {
                $table->dropColumn('monitoring');
            });
        }
    }
};
