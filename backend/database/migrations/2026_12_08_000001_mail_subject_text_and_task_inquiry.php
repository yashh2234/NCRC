<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A mail subject has no length limit any more (the outbox row keeps it whole).
 * tasks.inquiry_id: the task made when an enquiry is marked Converted, so it is made once.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('mail_outbox')) {
            Schema::table('mail_outbox', function (Blueprint $table): void {
                $table->text('subject')->nullable()->change();
            });
        }
        if (! Schema::hasColumn('tasks', 'inquiry_id')) {
            Schema::table('tasks', function (Blueprint $table): void {
                $table->unsignedBigInteger('inquiry_id')->nullable()->index();
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('tasks', 'inquiry_id')) {
            Schema::table('tasks', function (Blueprint $table): void {
                $table->dropIndex(['inquiry_id']);
                $table->dropColumn('inquiry_id');
            });
        }
    }
};
