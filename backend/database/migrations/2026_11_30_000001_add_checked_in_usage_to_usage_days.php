<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('usage_days', function (Blueprint $table) {
            // Time in the software while checked in; null on days counted before this was kept
            $table->unsignedInteger('in_active_seconds')->nullable();
            $table->unsignedInteger('in_idle_seconds')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('usage_days', fn (Blueprint $table) => $table->dropColumn(['in_active_seconds', 'in_idle_seconds']));
    }
};
