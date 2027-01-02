<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Equipment, kept simple: its Nos. (Cube Mould: 12), an agency / client name and mobile No.,
 * and the day it went out of the office and the day it came back in.
 */
return new class extends Migration
{
    public function up(): void
    {
        foreach ([
            'qty' => fn (Blueprint $t) => $t->unsignedInteger('qty')->default(1)->after('name'),
            'agency_name' => fn (Blueprint $t) => $t->string('agency_name', 200)->nullable()->after('qty'),
            'mobile_no' => fn (Blueprint $t) => $t->string('mobile_no', 20)->nullable()->after('agency_name'),
            'out_date' => fn (Blueprint $t) => $t->date('out_date')->nullable()->after('location'),
            'in_date' => fn (Blueprint $t) => $t->date('in_date')->nullable()->after('out_date'),
        ] as $column => $add) {
            if (! Schema::hasColumn('equipment', $column)) {
                Schema::table('equipment', $add);
            }
        }
    }

    public function down(): void
    {
        Schema::table('equipment', fn (Blueprint $t) => $t->dropColumn(['qty', 'agency_name', 'mobile_no', 'out_date', 'in_date']));
    }
};
