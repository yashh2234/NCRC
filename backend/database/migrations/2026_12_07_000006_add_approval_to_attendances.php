<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** A check in without location waits for an approver: pending · approved · rejected (null: a normal check in) */
    public function up(): void
    {
        Schema::table('attendances', function (Blueprint $table) {
            $table->string('approval', 10)->nullable()->index();
            $table->unsignedBigInteger('approved_by')->nullable();
            $table->timestamp('approved_at')->nullable();
            $table->string('approval_remark', 500)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('attendances', function (Blueprint $table) {
            $table->dropColumn(['approval', 'approved_by', 'approved_at', 'approval_remark']);
        });
    }
};
