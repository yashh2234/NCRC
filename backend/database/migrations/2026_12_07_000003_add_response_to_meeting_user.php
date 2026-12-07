<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** A site / outstation visit is accepted or declined by each person on it (null: no reply yet) */
    public function up(): void
    {
        Schema::table('meeting_user', function (Blueprint $table) {
            /** accepted · declined · null = waiting */
            $table->string('response', 10)->nullable();
            $table->string('response_note', 500)->nullable();
            $table->timestamp('responded_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('meeting_user', function (Blueprint $table) {
            $table->dropColumn(['response', 'response_note', 'responded_at']);
        });
    }
};
