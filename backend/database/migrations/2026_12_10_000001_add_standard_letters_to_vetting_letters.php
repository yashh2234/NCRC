<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Dispatch letters: a second template, the standard letter (To → Subject → Reference → salutation → body → signature)
 * next to the vetting letter. `kind` = vetting | standard.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasColumn('vetting_letters', 'kind')) {
            return;
        }

        Schema::table('vetting_letters', function (Blueprint $table): void {
            $table->string('kind', 20)->default('vetting')->after('id');
            $table->text('reference')->nullable()->after('subject');
            $table->string('salutation', 150)->nullable()->after('reference');
            $table->longText('body')->nullable()->after('salutation');
        });
    }

    public function down(): void
    {
        if (Schema::hasColumn('vetting_letters', 'kind')) {
            Schema::table('vetting_letters', function (Blueprint $table): void {
                $table->dropColumn(['kind', 'reference', 'salutation', 'body']);
            });
        }
    }
};
