<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Registration's one "Reference No. / Client Ref" box becomes two:
 *  - reference        = Reference No. (picked into the lab report's Reference box)
 *  - client_reference = Client Reference (the client's letter No.)
 * The old combined values move to client_reference, so reference starts blank.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('client_registration', 'client_reference')) {
            Schema::table('client_registration', function (Blueprint $table): void {
                $table->string('client_reference', 255)->nullable()->after('reference');
            });

            DB::table('client_registration')
                ->whereNotNull('reference')
                ->where('reference', '!=', '')
                ->update(['client_reference' => DB::raw('reference'), 'reference' => '']);
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('client_registration', 'client_reference')) {
            DB::table('client_registration')
                ->where(fn ($q) => $q->whereNull('reference')->orWhere('reference', ''))
                ->whereNotNull('client_reference')
                ->where('client_reference', '!=', '')
                ->update(['reference' => DB::raw('client_reference')]);

            Schema::table('client_registration', function (Blueprint $table): void {
                $table->dropColumn('client_reference');
            });
        }
    }
};
