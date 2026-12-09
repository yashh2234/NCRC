<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /** Job roles Lab and Report are one now: "Lab & Report" (key lab) */
    public function up(): void
    {
        DB::table('users')->where('tracker_role', 'report_staff')->update(['tracker_role' => 'lab']);
    }

    public function down(): void
    {
        // Who was Report before is not kept
    }
};
