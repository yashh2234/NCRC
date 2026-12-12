<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** PMC: Weekly Progress Reports (Monday to Sunday), checked like the DPRs; the sheet lives in `data` */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('pmc_weekly_reports')) {
            return;
        }
        Schema::create('pmc_weekly_reports', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('project_id')->index();
            $table->string('report_no', 40)->nullable();
            $table->date('week_start');
            $table->string('status', 20)->default('draft');
            $table->string('return_reason', 1000)->nullable();
            $table->unsignedBigInteger('submitted_by')->nullable();
            $table->timestamp('submitted_at')->nullable();
            $table->unsignedBigInteger('approved_by')->nullable();
            $table->timestamp('approved_at')->nullable();
            $table->json('data')->nullable();
            $table->unsignedBigInteger('created_by')->nullable();
            $table->unsignedBigInteger('updated_by')->nullable();
            $table->timestamps();
            $table->unique(['project_id', 'week_start']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('pmc_weekly_reports');
    }
};
