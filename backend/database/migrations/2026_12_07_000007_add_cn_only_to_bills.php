<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** A credit note made on its own (typed from blank), not by cancelling an invoice */
    public function up(): void
    {
        Schema::table('bills', function (Blueprint $table) {
            $table->boolean('cn_only')->default(false)->after('credit_amount');
        });
    }

    public function down(): void
    {
        Schema::table('bills', function (Blueprint $table) {
            $table->dropColumn('cn_only');
        });
    }
};
