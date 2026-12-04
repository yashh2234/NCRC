<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // The old purchase order tables had every column NOT NULL without a default:
        // a PO with an empty address, remark or vendor ref date could not be saved.
        foreach (['agency_name', 'reporting_address', 'vendor_ref_no', 'total_amount', 'total_discount', 'transportation', 'advance_amount', 'gst_amount', 'net_amount', 'user_id'] as $col) {
            DB::statement("ALTER TABLE purchaseorder MODIFY `$col` VARCHAR(222) NULL");
        }
        DB::statement('ALTER TABLE purchaseorder MODIFY `remark` VARCHAR(555) NULL');
        DB::statement('ALTER TABLE purchaseorder MODIFY `vendor_ref_date` DATE NULL');
        foreach (['description', 'unit', 'rate', 'discount', 'amount', 'set_count'] as $col) {
            DB::statement("ALTER TABLE purchaseorder_list MODIFY `$col` VARCHAR(222) NULL");
        }
        DB::statement('ALTER TABLE purchaseorder_list MODIFY `create_date` DATETIME NULL DEFAULT CURRENT_TIMESTAMP');

        Schema::table('purchaseorder', function (Blueprint $table) {
            if (! Schema::hasColumn('purchaseorder', 'vendor_id')) $table->unsignedBigInteger('vendor_id')->nullable()->after('agency_name');
            if (! Schema::hasColumn('purchaseorder', 'vendor_gst_no')) $table->string('vendor_gst_no', 50)->nullable()->after('vendor_id');
            if (! Schema::hasColumn('purchaseorder', 'gst_percent')) $table->decimal('gst_percent', 5, 2)->nullable()->after('gst_amount');
        });

        // Vendor registration: reference (who referred the vendor) and category of work
        Schema::table('vendors', function (Blueprint $table) {
            if (! Schema::hasColumn('vendors', 'reference')) $table->string('reference', 255)->nullable()->after('notes');
            if (! Schema::hasColumn('vendors', 'work_category')) $table->string('work_category', 255)->nullable()->after('reference');
        });
    }

    public function down(): void
    {
        Schema::table('vendors', function (Blueprint $table) {
            $table->dropColumn(['reference', 'work_category']);
        });
        Schema::table('purchaseorder', function (Blueprint $table) {
            $table->dropColumn(['vendor_id', 'vendor_gst_no', 'gst_percent']);
        });
    }
};
