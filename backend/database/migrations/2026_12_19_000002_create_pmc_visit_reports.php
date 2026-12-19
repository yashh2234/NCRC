<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** PMC: Senior PM Site Visit Reports (format Rev 1), finalised by the Senior PM; the sheet lives in `data` */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('pmc_visit_reports')) {
            return;
        }
        Schema::create('pmc_visit_reports', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('project_id');
            $table->string('report_no', 40)->nullable();
            $table->date('visit_date');
            /** draft · final */
            $table->string('status', 20)->default('draft');
            $table->unsignedBigInteger('finalised_by')->nullable();
            $table->timestamp('finalised_at')->nullable();
            $table->json('data')->nullable();
            $table->unsignedBigInteger('created_by')->nullable();
            $table->unsignedBigInteger('updated_by')->nullable();
            $table->timestamps();
            $table->unique(['project_id', 'visit_date']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('pmc_visit_reports');
    }
};
