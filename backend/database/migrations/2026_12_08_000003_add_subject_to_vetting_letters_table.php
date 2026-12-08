<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Dispatch letters: the "Sub.:" line typed by hand; empty = made from the projects */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasColumn('vetting_letters', 'subject')) {
            return;
        }

        Schema::table('vetting_letters', function (Blueprint $table): void {
            $table->string('subject', 1000)->nullable()->after('kind_attn');
        });
    }

    public function down(): void
    {
        if (Schema::hasColumn('vetting_letters', 'subject')) {
            Schema::table('vetting_letters', function (Blueprint $table): void {
                $table->dropColumn('subject');
            });
        }
    }
};
