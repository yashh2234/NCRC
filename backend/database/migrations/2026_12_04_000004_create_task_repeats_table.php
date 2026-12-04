<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** Tasks an admin gives again and again: a new task is made each morning the repeat falls on */
    public function up(): void
    {
        Schema::create('task_repeats', function (Blueprint $table) {
            $table->id();
            $table->string('title');
            $table->text('details')->nullable();
            $table->string('priority', 10)->default('normal');
            $table->unsignedBigInteger('assigned_to');
            $table->unsignedBigInteger('created_by');
            /** daily (working days) · weekly (on weekdays) · monthly (on a date) */
            $table->string('frequency', 10);
            /** weekly: 0 = Sunday … 6 = Saturday */
            $table->json('weekdays')->nullable();
            /** monthly: 1–31; a short month uses its last day */
            $table->unsignedTinyInteger('month_day')->nullable();
            /** "HH:mm" Indian time on the day; none = no time to finish by */
            $table->string('due_time', 5)->nullable();
            $table->date('starts_on');
            $table->boolean('active')->default(true);
            $table->date('last_made_on')->nullable();
            $table->timestamps();
            $table->index(['active', 'frequency']);
        });

        Schema::table('tasks', function (Blueprint $table) {
            $table->unsignedBigInteger('repeat_id')->nullable()->after('assigned_to')->index();
        });
    }

    public function down(): void
    {
        Schema::table('tasks', function (Blueprint $table) {
            $table->dropColumn('repeat_id');
        });
        Schema::dropIfExists('task_repeats');
    }
};
