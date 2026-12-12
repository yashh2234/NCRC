<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** A shared mailbox can be for one team only: 'pmc' = PMC job role and the people on a PMC project (pmc@namotech.in) */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('mail_accounts', 'audience')) {
            Schema::table('mail_accounts', fn (Blueprint $table) => $table->string('audience', 20)->nullable()->after('owner_id'));
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('mail_accounts', 'audience')) {
            Schema::table('mail_accounts', fn (Blueprint $table) => $table->dropColumn('audience'));
        }
    }
};
