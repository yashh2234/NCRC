<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** When "due in 1 hour" and "overdue" were sent, so each goes out once (cleared when the time is changed) */
    public function up(): void
    {
        Schema::table('tasks', function (Blueprint $table) {
            $table->timestamp('due_warned_at')->nullable()->after('due_at');
            $table->timestamp('overdue_sent_at')->nullable()->after('due_warned_at');
        });
    }

    public function down(): void
    {
        Schema::table('tasks', function (Blueprint $table) {
            $table->dropColumn(['due_warned_at', 'overdue_sent_at']);
        });
    }
};
