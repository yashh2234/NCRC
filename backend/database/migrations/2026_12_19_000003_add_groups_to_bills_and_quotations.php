<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Item tables in groups (A – Drilling in Soil: 1, 2, 3 · B – Drilling in Rock: 1, 2, 3).
 * group_totals: the total of each group prints on its heading row (chosen per document).
 * restart_numbers: items number from 1 again under each heading; quotations that already have headings keep 1, 2, 3 … running on.
 * The rows themselves (title, heading, unit) need no columns: bills keep their items as JSON, quotation items have `kind`.
 */
return new class extends Migration
{
    public function up(): void
    {
        foreach (['bills', 'performa_invoices', 'quotations'] as $name) {
            if (! Schema::hasColumn($name, 'group_totals')) {
                Schema::table($name, fn (Blueprint $table) => $table->boolean('group_totals')->default(false));
            }
        }
        if (! Schema::hasColumn('quotations', 'restart_numbers')) {
            Schema::table('quotations', fn (Blueprint $table) => $table->boolean('restart_numbers')->default(true));
            DB::table('quotations')
                ->whereIn('id', DB::table('quotation_items')->where('kind', 'heading')->select('quotation_id'))
                ->update(['restart_numbers' => false]);
        }
    }

    public function down(): void
    {
        foreach (['bills', 'performa_invoices', 'quotations'] as $name) {
            Schema::table($name, fn (Blueprint $table) => $table->dropColumn('group_totals'));
        }
        Schema::table('quotations', fn (Blueprint $table) => $table->dropColumn('restart_numbers'));
    }
};
