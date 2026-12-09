<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Dispatch letters: the signatory's mobile number can be hidden (kept, not printed) */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasColumn('vetting_letters', 'show_mobile')) {
            return;
        }

        Schema::table('vetting_letters', function (Blueprint $table): void {
            $table->boolean('show_mobile')->default(true)->after('signatory_mobile');
        });
    }

    public function down(): void
    {
        if (Schema::hasColumn('vetting_letters', 'show_mobile')) {
            Schema::table('vetting_letters', function (Blueprint $table): void {
                $table->dropColumn('show_mobile');
            });
        }
    }
};
