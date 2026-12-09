<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Job role PMC: a check in is a full paid day whatever the time (no late, early, hours or half day).
 * Kept with the check in, so changing a user's job role later does not change days already worked.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('attendances', 'no_timing')) {
            Schema::table('attendances', fn (Blueprint $table) => $table->boolean('no_timing')->default(false));
        }
    }

    public function down(): void
    {
        Schema::table('attendances', fn (Blueprint $table) => $table->dropColumn('no_timing'));
    }
};
