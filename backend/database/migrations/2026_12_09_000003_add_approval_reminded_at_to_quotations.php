<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Quotations waiting for approval: when the approvers were last reminded (every 2 office hours) */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasColumn('quotations', 'approval_reminded_at')) {
            return;
        }

        Schema::table('quotations', function (Blueprint $table): void {
            $table->timestamp('approval_reminded_at')->nullable()->after('approval_requested_at');
        });
    }

    public function down(): void
    {
        if (Schema::hasColumn('quotations', 'approval_reminded_at')) {
            Schema::table('quotations', function (Blueprint $table): void {
                $table->dropColumn('approval_reminded_at');
            });
        }
    }
};
