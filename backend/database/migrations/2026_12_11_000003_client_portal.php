<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Client portal (job role Client): which PMC projects a client login sees (ticked on the project or on the user:
 * one link, shown from both sides), the client mobile numbers of a project (a Client user with that mobile sees it
 * too), and the comments a client and the project's team write under an approved DPR.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('pmc_project_clients')) {
            Schema::create('pmc_project_clients', function (Blueprint $table): void {
                $table->unsignedBigInteger('pmc_project_id');
                $table->unsignedBigInteger('user_id');
                $table->primary(['pmc_project_id', 'user_id']);
                $table->index('user_id');
            });
        }
        if (! Schema::hasColumn('pmc_projects', 'client_mobiles')) {
            // Ten digit numbers, comma separated (9829012345,9876543210)
            Schema::table('pmc_projects', fn (Blueprint $table) => $table->string('client_mobiles', 500)->nullable());
        }
        if (! Schema::hasTable('pmc_report_comments')) {
            Schema::create('pmc_report_comments', function (Blueprint $table): void {
                $table->id();
                $table->unsignedBigInteger('report_id');
                $table->unsignedBigInteger('user_id');
                $table->text('body');
                $table->timestamp('created_at')->nullable();
                $table->index(['report_id', 'id']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('pmc_report_comments');
        Schema::dropIfExists('pmc_project_clients');
        if (Schema::hasColumn('pmc_projects', 'client_mobiles')) {
            Schema::table('pmc_projects', fn (Blueprint $table) => $table->dropColumn('client_mobiles'));
        }
    }
};
