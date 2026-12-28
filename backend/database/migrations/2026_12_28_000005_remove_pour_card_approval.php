<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Concrete pour cards no longer have a pour approval step: cards waiting for approval count as approved (ready to be
 * marked poured), cards sent back as not approved go back to Draft (their note is kept). Nothing to undo.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('pmc_pour_cards')) {
            return;
        }
        DB::table('pmc_pour_cards')->where('status', 'submitted')->update(['status' => 'approved', 'decision' => 'approved']);
        DB::table('pmc_pour_cards')->where('status', 'rejected')->update(['status' => 'draft']);
    }

    public function down(): void
    {
        // The approval step is gone: nothing to put back
    }
};
