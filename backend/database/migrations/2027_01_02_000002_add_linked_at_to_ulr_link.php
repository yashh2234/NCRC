<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * ulr_link.linked_at: when the ULR was linked to its UID through Add ULR in this software.
 * Manage ULR Register lists only these rows. ULR numbers copied in from the old software (with or
 * without a UID) have no linked_at: they only feed the Add ULR dropdown, where used ones are greyed.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('ulr_link') || Schema::hasColumn('ulr_link', 'linked_at')) {
            return;
        }
        // Old rows may hold 0000-00-00: alter without strict date checks
        $mode = DB::selectOne('SELECT @@SESSION.sql_mode AS m')->m;
        DB::statement("SET SESSION sql_mode = ''");
        try {
            Schema::table('ulr_link', function (Blueprint $table) {
                $table->dateTime('linked_at')->nullable()->index();
            });
        } finally {
            DB::statement('SET SESSION sql_mode = ?', [$mode]);
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('ulr_link', 'linked_at')) {
            Schema::table('ulr_link', function (Blueprint $table) {
                $table->dropColumn('linked_at');
            });
        }
    }
};
