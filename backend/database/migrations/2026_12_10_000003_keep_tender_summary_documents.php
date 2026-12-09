<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The tender PDFs that were analysed are kept on the tender (View document in the summary).
 * tender_analyses.file_names: the name of each uploaded part; tenders.ai_summary_docs: [{name, n}] of the kept PDFs.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('tender_analyses', 'file_names')) {
            Schema::table('tender_analyses', function (Blueprint $table): void {
                $table->json('file_names')->nullable();
            });
        }
        if (! Schema::hasColumn('tenders', 'ai_summary_docs')) {
            Schema::table('tenders', function (Blueprint $table): void {
                $table->json('ai_summary_docs')->nullable();
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('tender_analyses', 'file_names')) {
            Schema::table('tender_analyses', fn (Blueprint $table) => $table->dropColumn('file_names'));
        }
        if (Schema::hasColumn('tenders', 'ai_summary_docs')) {
            Schema::table('tenders', fn (Blueprint $table) => $table->dropColumn('ai_summary_docs'));
        }
    }
};
