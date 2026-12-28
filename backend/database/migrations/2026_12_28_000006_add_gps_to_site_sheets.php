<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Site Data sheets: the GPS of the sheet's location ("lat, long"), picked from the phone / computer */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('site_sheets') && ! Schema::hasColumn('site_sheets', 'gps')) {
            Schema::table('site_sheets', function (Blueprint $table): void {
                $table->string('gps', 60)->nullable()->after('location');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('site_sheets', 'gps')) {
            Schema::table('site_sheets', function (Blueprint $table): void {
                $table->dropColumn('gps');
            });
        }
    }
};
