<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // A day's salary code set by hand (P, H, A, EL, WO, EH), in place of what the app works out
        Schema::create('attendance_overrides', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('user_id');
            $table->date('date');
            $table->string('code', 4);
            $table->string('reason', 500);
            $table->unsignedBigInteger('created_by');
            $table->timestamps();
            $table->unique(['user_id', 'date']);
        });

        // Every change an admin or attendance approver made to someone's attendance
        Schema::create('attendance_edits', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('user_id');
            $table->date('date');
            // mark · times · leave
            $table->string('kind', 10);
            $table->string('before', 300)->nullable();
            $table->string('after', 300)->nullable();
            $table->string('reason', 500);
            $table->unsignedBigInteger('created_by');
            $table->timestamp('created_at')->nullable();
            $table->index(['user_id', 'date']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('attendance_edits');
        Schema::dropIfExists('attendance_overrides');
    }
};
