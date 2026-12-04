<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Equipment register: every instrument of the lab, with its calibration
        Schema::create('equipment', function (Blueprint $table) {
            $table->id();
            $table->string('code', 60)->nullable();            // lab ID No., e.g. NCS/EQ/001
            $table->string('name', 200);
            $table->string('make', 120)->nullable();
            $table->string('model', 120)->nullable();
            $table->string('serial_no', 120)->nullable();
            $table->string('range_capacity', 120)->nullable();
            $table->string('least_count', 60)->nullable();
            $table->string('location', 150)->nullable();
            $table->date('purchase_date')->nullable();
            $table->string('calibration_agency', 200)->nullable();
            $table->string('certificate_no', 120)->nullable();
            $table->date('last_calibration_date')->nullable();
            $table->date('calibration_due_date')->nullable();
            $table->unsignedSmallInteger('calibration_frequency_months')->nullable();
            $table->string('status', 20)->default('working');   // working, under_repair, out_of_service
            $table->text('remarks')->nullable();
            $table->date('due_reminded_on')->nullable();
            $table->unsignedBigInteger('created_by')->nullable();
            $table->timestamps();
            $table->index('calibration_due_date');
        });

        // Log sheet: each use of an instrument
        Schema::create('equipment_logs', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('equipment_id');
            $table->date('log_date');
            $table->time('start_time')->nullable();
            $table->time('end_time')->nullable();
            $table->unsignedBigInteger('used_by')->nullable();
            $table->string('used_by_name', 150)->nullable();
            $table->string('uid_no', 60)->nullable();
            $table->string('test_name', 200)->nullable();
            $table->string('condition_before', 20)->nullable(); // OK / Not OK
            $table->string('condition_after', 20)->nullable();
            $table->string('remarks', 500)->nullable();
            $table->unsignedBigInteger('created_by')->nullable();
            $table->timestamps();
            $table->index(['equipment_id', 'log_date']);
        });

        // Calibration / maintenance history
        Schema::create('equipment_calibrations', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('equipment_id');
            $table->string('kind', 20)->default('calibration'); // calibration, maintenance, repair
            $table->date('done_on');
            $table->date('next_due_on')->nullable();
            $table->string('agency', 200)->nullable();
            $table->string('certificate_no', 120)->nullable();
            $table->string('result', 60)->nullable();
            $table->decimal('cost', 12, 2)->nullable();
            $table->string('remarks', 500)->nullable();
            $table->unsignedBigInteger('created_by')->nullable();
            $table->timestamps();
            $table->index(['equipment_id', 'done_on']);
        });

        // HR letters: experience / internship / relieving letters and resignations, each with its own number
        Schema::create('hr_letters', function (Blueprint $table) {
            $table->id();
            $table->string('type', 40);   // experience, internship_offer, internship_certificate, resignation, relieving
            $table->string('ref_no', 60)->nullable();
            $table->unsignedBigInteger('user_id')->nullable();
            $table->string('person_name', 150);
            $table->date('issued_on');
            $table->json('fields')->nullable();
            $table->string('status', 20)->nullable();   // resignation: pending, accepted, withdrawn
            $table->unsignedBigInteger('created_by')->nullable();
            $table->timestamps();
            $table->index(['type', 'issued_on']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('hr_letters');
        Schema::dropIfExists('equipment_calibrations');
        Schema::dropIfExists('equipment_logs');
        Schema::dropIfExists('equipment');
    }
};
