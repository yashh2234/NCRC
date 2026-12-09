<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** UID registration: the client's email (typed by hand) */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasColumn('client_registration', 'client_email')) {
            return;
        }

        Schema::table('client_registration', function (Blueprint $table): void {
            $table->string('client_email', 191)->nullable()->after('mobile_no');
        });
    }

    public function down(): void
    {
        if (Schema::hasColumn('client_registration', 'client_email')) {
            Schema::table('client_registration', function (Blueprint $table): void {
                $table->dropColumn('client_email');
            });
        }
    }
};
