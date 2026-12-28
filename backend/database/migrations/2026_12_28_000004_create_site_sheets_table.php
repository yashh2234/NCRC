<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Reports → Site Data: the data sheets filled in at site before the report (Rebound Hammer, UPV), saved so they
 * can be found, changed and printed again. rows: the table of the sheet, one list of cell texts per row.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('site_sheets')) {
            Schema::create('site_sheets', function (Blueprint $table): void {
                $table->id();
                $table->string('kind', 20)->index();
                $table->string('job_no')->nullable();
                $table->string('location')->nullable();
                $table->date('site_date')->nullable();
                $table->date('office_date')->nullable();
                $table->string('grade', 5)->default('gt25');
                $table->json('rows')->nullable();
                $table->string('tested_by')->nullable();
                $table->string('verified_by')->nullable();
                $table->unsignedBigInteger('created_by')->nullable();
                $table->unsignedBigInteger('updated_by')->nullable();
                $table->timestamps();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('site_sheets');
    }
};
