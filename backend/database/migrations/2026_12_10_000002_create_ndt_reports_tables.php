<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Business → NDT Report: short NDT reports (Rebound Hammer + UPV) and structural audits (blocks, carbonation,
 * half-cell, repair chapters, estimate). `data` holds the tables and texts as JSON; photos are files under
 * storage/app/ndt/{id}. `ndt_chapters` is the library of standard repair chapters (from the Anukampa and Bhiwadi
 * reports), ticked into an audit and edited there.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('ndt_reports')) {
            Schema::create('ndt_reports', function (Blueprint $table): void {
                $table->id();
                $table->string('kind', 10)->default('short');
                $table->string('report_no', 100)->nullable()->index();
                $table->date('report_date')->nullable();
                $table->unsignedBigInteger('client_id')->nullable();
                $table->string('client_name', 500)->nullable();
                $table->text('site_location')->nullable();
                $table->string('structure_details', 500)->nullable();
                $table->string('work_order', 500)->nullable();
                $table->longText('data')->nullable();
                $table->unsignedBigInteger('created_by')->nullable();
                $table->unsignedBigInteger('updated_by')->nullable();
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('ndt_chapters')) {
            Schema::create('ndt_chapters', function (Blueprint $table): void {
                $table->id();
                $table->string('key', 60)->nullable();
                $table->string('group', 60)->default('General');
                $table->string('title', 300);
                $table->longText('body')->nullable();
                $table->unsignedInteger('sort')->default(0);
                $table->timestamps();
            });

            $path = database_path('data/ndt_chapters.json');
            $rows = is_file($path) ? json_decode((string) file_get_contents($path), true) : [];
            $now = now();
            foreach ((array) $rows as $row) {
                DB::table('ndt_chapters')->insert([
                    'key' => $row['key'] ?? null, 'group' => $row['group'] ?? 'General', 'title' => $row['title'],
                    'body' => $row['body'] ?? '', 'sort' => (int) ($row['sort'] ?? 0), 'created_at' => $now, 'updated_at' => $now,
                ]);
            }
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('ndt_chapters');
        Schema::dropIfExists('ndt_reports');
    }
};
