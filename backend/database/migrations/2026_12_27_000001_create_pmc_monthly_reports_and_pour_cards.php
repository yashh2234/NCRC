<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * PMC: Monthly Progress Reports (every 4 weekly reports: month 1 = weeks 1–4 from the project start) and Concrete Pour
 * Cards (one per pour: pre-pour check and pour approval, pour record, cube results). The project gets its PMC months
 * (printed "PMC Month 2 of 3 (+2 optional)").
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('pmc_projects', 'pmc_months')) {
            Schema::table('pmc_projects', function (Blueprint $table): void {
                $table->unsignedTinyInteger('pmc_months')->nullable();
                $table->unsignedTinyInteger('pmc_optional_months')->nullable();
            });
        }

        if (! Schema::hasTable('pmc_monthly_reports')) {
            Schema::create('pmc_monthly_reports', function (Blueprint $table): void {
                $table->id();
                $table->unsignedBigInteger('project_id')->index();
                $table->string('report_no', 40)->nullable();
                $table->unsignedSmallInteger('month_no');
                $table->date('period_start');
                $table->date('period_end');
                $table->string('status', 20)->default('draft');
                $table->string('return_reason', 1000)->nullable();
                $table->unsignedBigInteger('submitted_by')->nullable();
                $table->timestamp('submitted_at')->nullable();
                $table->unsignedBigInteger('approved_by')->nullable();
                $table->timestamp('approved_at')->nullable();
                $table->json('data')->nullable();
                $table->unsignedBigInteger('created_by')->nullable();
                $table->unsignedBigInteger('updated_by')->nullable();
                $table->string('public_token', 40)->nullable()->unique();
                $table->timestamps();
                $table->unique(['project_id', 'month_no']);
            });
        }

        if (! Schema::hasTable('pmc_pour_cards')) {
            Schema::create('pmc_pour_cards', function (Blueprint $table): void {
                $table->id();
                $table->unsignedBigInteger('project_id');
                $table->string('report_no', 40)->nullable();
                $table->date('pour_date')->nullable();
                // draft → submitted (waiting for pour approval) → approved (to pour) | rejected (re-inspect) → poured → closed
                $table->string('status', 20)->default('draft');
                $table->string('decision', 20)->nullable();
                $table->string('decision_note', 1000)->nullable();
                $table->unsignedBigInteger('submitted_by')->nullable();
                $table->timestamp('submitted_at')->nullable();
                $table->unsignedBigInteger('approved_by')->nullable();
                $table->timestamp('approved_at')->nullable();
                $table->unsignedBigInteger('poured_by')->nullable();
                $table->timestamp('poured_at')->nullable();
                $table->unsignedBigInteger('closed_by')->nullable();
                $table->timestamp('closed_at')->nullable();
                $table->json('data')->nullable();
                $table->unsignedBigInteger('created_by')->nullable();
                $table->unsignedBigInteger('updated_by')->nullable();
                $table->string('public_token', 40)->nullable()->unique();
                // The cube test reminders (tasks) of the 7-day and 28-day results
                $table->unsignedBigInteger('task7_id')->nullable();
                $table->unsignedBigInteger('task28_id')->nullable();
                $table->timestamps();
                $table->index(['project_id', 'pour_date']);
                $table->index(['status', 'pour_date']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('pmc_pour_cards');
        Schema::dropIfExists('pmc_monthly_reports');
        if (Schema::hasColumn('pmc_projects', 'pmc_months')) {
            Schema::table('pmc_projects', function (Blueprint $table): void {
                $table->dropColumn(['pmc_months', 'pmc_optional_months']);
            });
        }
    }
};
