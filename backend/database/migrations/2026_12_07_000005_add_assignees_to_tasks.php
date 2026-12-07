<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** A task can be handed over to several people; all of them do it (assigned_to keeps the first) */
    public function up(): void
    {
        Schema::table('tasks', function (Blueprint $table) {
            $table->json('assignees')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('tasks', fn (Blueprint $table) => $table->dropColumn('assignees'));
    }
};
