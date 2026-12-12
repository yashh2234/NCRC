<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A mail sent from a record (lab report, invoice, credit note, performa, quotation) keeps a link to it, so the record
 * lists its mails and each opens in Mail to reply. Replies written from Mail to such a mail are linked too.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasColumn('mail_outbox', 'doc_type')) {
            return;
        }
        Schema::table('mail_outbox', function (Blueprint $table): void {
            $table->string('doc_type', 20)->nullable();
            $table->unsignedBigInteger('doc_id')->nullable();
            $table->string('recipients', 1000)->nullable();
            $table->string('message_id', 255)->nullable();
            $table->timestamp('sent_at')->nullable();
            $table->index(['doc_type', 'doc_id']);
            $table->index('message_id');
        });
    }

    public function down(): void
    {
        Schema::table('mail_outbox', function (Blueprint $table): void {
            $table->dropIndex(['doc_type', 'doc_id']);
            $table->dropIndex(['message_id']);
            $table->dropColumn(['doc_type', 'doc_id', 'recipients', 'message_id', 'sent_at']);
        });
    }
};
