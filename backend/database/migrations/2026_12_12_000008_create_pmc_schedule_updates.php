<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * PMC: Weekly Project Schedule. One row per weekly update (data date) of a project's schedule: the whole activity list
 * with its baseline and actuals lives in `data`; a new update starts from the last one. Checked like the WPRs.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('pmc_schedule_updates')) {
            return;
        }
        Schema::create('pmc_schedule_updates', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('project_id')->index();
            $table->string('report_no', 40)->nullable();
            $table->date('data_date');
            $table->string('status', 20)->default('draft');
            $table->string('return_reason', 1000)->nullable();
            $table->unsignedBigInteger('submitted_by')->nullable();
            $table->timestamp('submitted_at')->nullable();
            $table->unsignedBigInteger('approved_by')->nullable();
            $table->timestamp('approved_at')->nullable();
            $table->decimal('planned_pct', 6, 2)->nullable();
            $table->decimal('actual_pct', 6, 2)->nullable();
            $table->mediumText('data')->nullable();
            $table->unsignedBigInteger('created_by')->nullable();
            $table->unsignedBigInteger('updated_by')->nullable();
            $table->timestamps();
            $table->unique(['project_id', 'data_date']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('pmc_schedule_updates');
    }
};
