<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Quotation: "notes" is now printed (Notes, under Payment Terms); the office-only remark gets its own column.
 * What was typed in the old "Remark (for the office, not printed)" box moves to office_remark, so it never prints.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('quotations', 'office_remark')) {
            Schema::table('quotations', function (Blueprint $table): void {
                $table->text('office_remark')->nullable()->after('notes');
            });

            DB::table('quotations')->whereNotNull('notes')->where('notes', '!=', '')
                ->update(['office_remark' => DB::raw('notes'), 'notes' => null]);
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('quotations', 'office_remark')) {
            DB::table('quotations')->where(fn ($q) => $q->whereNull('notes')->orWhere('notes', ''))
                ->whereNotNull('office_remark')->where('office_remark', '!=', '')
                ->update(['notes' => DB::raw('office_remark')]);

            Schema::table('quotations', function (Blueprint $table): void {
                $table->dropColumn('office_remark');
            });
        }
    }
};
