<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** Which company the enquiry is for (NCS LLP / NCRC Pvt Ltd) and whether the rate includes GST */
    public function up(): void
    {
        Schema::table('inquiries', function (Blueprint $table) {
            $table->string('company', 10)->default('llp')->after('budget');
            $table->string('gst', 10)->default('excluded')->after('company');
        });
    }

    public function down(): void
    {
        Schema::table('inquiries', function (Blueprint $table) {
            $table->dropColumn(['company', 'gst']);
        });
    }
};
