<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Leave types as the salary counts them: EL (paid leave, 2 a month), Half day (half paid), Unpaid leave and
 * On Duty / Site (counts as present). Casual, Sick and Comp-off are removed (kept switched off only when a past leave uses them).
 */
return new class extends Migration
{
    public function up(): void
    {
        // EL days a month, set on the Leave types page (the salary pays this many leave / absent days a month)
        if (! Schema::hasColumn('leave_types', 'monthly_days')) {
            Schema::table('leave_types', fn (Blueprint $t) => $t->decimal('monthly_days', 4, 1)->nullable()->after('yearly_days'));
        }
        $now = now();
        $set = fn (string $code, array $values) => DB::table('leave_types')->where('code', $code)->update($values + ['updated_at' => $now]);

        if (! DB::table('leave_types')->where('code', 'HD')->exists()) {
            DB::table('leave_types')->insert([
                'name' => 'Half day (half paid)', 'code' => 'HD', 'color' => '#b45309', 'granted' => false, 'counts_present' => false,
                'active' => true, 'sort_order' => 1, 'created_at' => $now, 'updated_at' => $now,
            ]);
        }
        $set('EL', ['name' => 'EL – Paid leave', 'active' => true, 'yearly_days' => null, 'monthly_days' => 2, 'sort_order' => 0]);
        $set('HD', ['active' => true, 'sort_order' => 1]);
        foreach (['LWP', 'UL'] as $code) {
            $set($code, ['name' => 'Unpaid leave', 'active' => true, 'yearly_days' => null, 'sort_order' => 2]);
        }
        $set('OD', ['active' => true, 'sort_order' => 3]);
        // The others go; one that a past leave still uses stays, switched off and hidden from the list
        foreach (DB::table('leave_types')->whereIn('code', ['LV', 'CL', 'SL', 'CO'])->get(['id']) as $type) {
            $used = DB::table('leave_requests')->where('leave_type_id', $type->id)->exists();
            if ($used) {
                DB::table('leave_types')->where('id', $type->id)->update(['active' => false, 'updated_at' => $now]);
            } else {
                DB::table('leave_quotas')->where('leave_type_id', $type->id)->delete();
                DB::table('leave_types')->where('id', $type->id)->delete();
            }
        }
    }

    public function down(): void
    {
        $now = now();
        DB::table('leave_types')->where('code', 'EL')->update(['name' => 'Earned / Paid Leave', 'updated_at' => $now]);
        DB::table('leave_types')->where('code', 'LWP')->update(['name' => 'Leave Without Pay', 'updated_at' => $now]);
        DB::table('leave_types')->where('code', 'HD')->update(['active' => false, 'updated_at' => $now]);
        DB::table('leave_types')->whereIn('code', ['CL', 'SL', 'CO'])->update(['active' => true, 'updated_at' => $now]);
        if (Schema::hasColumn('leave_types', 'monthly_days')) {
            Schema::table('leave_types', fn (Blueprint $t) => $t->dropColumn('monthly_days'));
        }
    }
};
