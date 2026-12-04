<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Active and idle time in the software is no longer counted or shown: the recorded time is deleted.
 * "Online" and "last seen" stay (users.last_activity_at, login_sessions.last_seen_at).
 * Going back makes the tables again, empty: the deleted time cannot be brought back.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::dropIfExists('usage_modules');
        Schema::dropIfExists('usage_days');
    }

    public function down(): void
    {
        if (! Schema::hasTable('usage_days')) {
            Schema::create('usage_days', function (Blueprint $table): void {
                $table->id();
                $table->unsignedInteger('user_id');
                $table->date('date');
                $table->unsignedInteger('active_seconds')->default(0);
                $table->unsignedInteger('idle_seconds')->default(0);
                $table->unsignedInteger('in_active_seconds')->nullable();
                $table->unsignedInteger('in_idle_seconds')->nullable();
                $table->dateTime('first_at')->nullable();
                $table->dateTime('last_active_at')->nullable();
                $table->dateTime('last_ping_at')->nullable();
                $table->unique(['user_id', 'date']);
                $table->index('date');
            });
        }
        if (! Schema::hasTable('usage_modules')) {
            Schema::create('usage_modules', function (Blueprint $table): void {
                $table->id();
                $table->unsignedInteger('user_id');
                $table->date('date');
                $table->string('module', 60);
                $table->unsignedInteger('active_seconds')->default(0);
                $table->unique(['user_id', 'date', 'module']);
                $table->index('date');
            });
        }
    }
};
