<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Files attached to a meeting: [{file, name, size}], kept in storage/app/private/meetings/{id} */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('meetings', 'attachments')) {
            Schema::table('meetings', function (Blueprint $table): void {
                $table->json('attachments')->nullable();
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('meetings', 'attachments')) {
            Schema::table('meetings', fn (Blueprint $table) => $table->dropColumn('attachments'));
        }
    }
};
