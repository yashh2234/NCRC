<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // The fixed monthly CTC of a user and how it splits. Locked: loaded once by `php artisan salary:import`,
        // never changed from the app (the model refuses updates and deletes).
        Schema::create('salary_structures', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('user_id')->unique();
            $table->decimal('ctc', 12, 2);
            $table->decimal('basic_pct', 5, 2)->default(40);
            $table->decimal('hra_pct', 5, 2)->default(20);
            $table->decimal('variable_pct', 5, 2)->default(40);
            $table->string('designation', 100)->nullable();
            $table->timestamps();
        });

        // Bank details for the salary transfer; full admins can fill these in
        Schema::create('salary_bank_details', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('user_id')->unique();
            $table->string('account_no', 40)->nullable();
            $table->string('ifsc', 20)->nullable();
            $table->string('bank_name', 100)->nullable();
            $table->timestamps();
        });

        // Money given to a user ahead of salary ...
        Schema::create('salary_advances', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('user_id');
            $table->date('date');
            $table->decimal('amount', 12, 2);
            $table->string('note', 300)->nullable();
            $table->unsignedBigInteger('created_by')->nullable();
            $table->timestamps();
            $table->index(['user_id', 'date']);
        });

        // ... and what is taken back from a month's salary (one amount per user per month)
        Schema::create('salary_deductions', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('user_id');
            $table->char('month', 7);
            $table->decimal('amount', 12, 2);
            $table->unsignedBigInteger('created_by')->nullable();
            $table->timestamps();
            $table->unique(['user_id', 'month']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('salary_deductions');
        Schema::dropIfExists('salary_advances');
        Schema::dropIfExists('salary_bank_details');
        Schema::dropIfExists('salary_structures');
    }
};
