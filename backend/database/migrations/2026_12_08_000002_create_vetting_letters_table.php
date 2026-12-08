<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Dispatch letters asking a college to vet structural designs (Business → Dispatch Letter), printed on the letterhead.
 * `projects`: JSON list of {name, contractor, department, structure}; one project prints as "label : value" lines,
 * two or more as a table. `enclosures`: JSON list of {text, on}; only the ticked ones print.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('vetting_letters')) {
            return;
        }

        Schema::create('vetting_letters', function (Blueprint $table): void {
            $table->id();
            $table->string('ref_no', 100)->nullable();
            $table->date('letter_date')->nullable();
            $table->text('to_address')->nullable();
            $table->string('kind_attn', 500)->nullable();
            $table->longText('projects')->nullable();
            $table->longText('enclosures')->nullable();
            $table->string('signatory_name', 150)->nullable();
            $table->string('signatory_designation', 150)->nullable();
            $table->string('signatory_mobile', 30)->nullable();
            $table->unsignedBigInteger('created_by')->nullable();
            $table->unsignedBigInteger('updated_by')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('vetting_letters');
    }
};
