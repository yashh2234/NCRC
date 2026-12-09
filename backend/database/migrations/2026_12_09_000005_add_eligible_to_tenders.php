<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Tenders: once eligibility is checked (Yes), are we eligible? Yes / No ('' = not answered) */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasColumn('tenders', 'eligible')) {
            return;
        }

        Schema::table('tenders', function (Blueprint $table): void {
            $table->string('eligible', 10)->default('')->after('eligibility');
        });
    }

    public function down(): void
    {
        if (Schema::hasColumn('tenders', 'eligible')) {
            Schema::table('tenders', function (Blueprint $table): void {
                $table->dropColumn('eligible');
            });
        }
    }
};
