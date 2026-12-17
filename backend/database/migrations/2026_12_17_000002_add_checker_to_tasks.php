<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** A task can have a checker: when it is marked done it waits for their check (status "checking") */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tasks', function (Blueprint $table): void {
            $table->unsignedBigInteger('checker_id')->nullable()->after('assignees')->index();
            $table->timestamp('checked_at')->nullable()->after('done_at');
        });
    }

    public function down(): void
    {
        Schema::table('tasks', function (Blueprint $table): void {
            $table->dropColumn(['checker_id', 'checked_at']);
        });
    }
};
