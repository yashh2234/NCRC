<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * PMC (Project Management Consultancy, below Tenders): projects and their Daily Progress Reports (format NCS/PMC/F-01).
 * A project keeps its client, site, start date, team and work packages; a DPR keeps the day's sheet as JSON in `data`.
 * The Site Engineer sends a DPR for checking, the project's Project Manager approves it or sends it back.
 * Photos are files under storage/app/pmc/{report id}. The Kalyani Resources (Sojat) project is put in as the first one.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('pmc_projects')) {
            Schema::create('pmc_projects', function (Blueprint $table): void {
                $table->id();
                $table->string('short_name', 200);
                $table->text('project');
                $table->string('client_name', 300)->nullable();
                $table->string('pmc_name', 300)->nullable();
                $table->date('start_date')->nullable();
                $table->string('site_hours', 200)->nullable();
                $table->string('agreement_ref', 200)->nullable();
                $table->unsignedBigInteger('project_manager_id')->nullable()->index();
                $table->unsignedBigInteger('site_engineer_id')->nullable();
                $table->unsignedBigInteger('senior_pm_id')->nullable();
                $table->string('client_rep', 200)->nullable();
                $table->text('work_packages')->nullable();
                $table->boolean('is_active')->default(true);
                $table->unsignedBigInteger('created_by')->nullable();
                $table->timestamps();
            });

            $now = now();
            DB::table('pmc_projects')->insert([
                'short_name' => 'Kalyani Resources LLP, Sojat',
                'project' => 'Dolomite Processing Facility, SH-62, Village Roondhiya, Tehsil Sojat, District Pali, Rajasthan',
                'client_name' => 'Kalyani Resources LLP',
                'pmc_name' => 'Namotech Consultancy & Research Centre Pvt. Ltd.',
                'site_hours' => '9:00 AM – 6:00 PM, 7 days a week',
                'agreement_ref' => 'PMC Agreement Cl. 7.1–7.2',
                'work_packages' => json_encode([
                    'Site cleaning, levelling & earthwork',
                    'PEB foundations (footings, pedestals, plinth beam)',
                    'PEB structure erection & sheeting',
                    'PEB industrial flooring',
                    'Machine foundations',
                    'Internal roads (subgrade / GSB / WBM / PQC)',
                    'Security cabins (2 Nos.)',
                    'EOT crane (2 × 5 MT) & crane rail',
                    'Weighbridge (100 MT)',
                    'Transformer foundation (500 kVA)',
                ]),
                'is_active' => true, 'created_at' => $now, 'updated_at' => $now,
            ]);
        }

        if (! Schema::hasTable('pmc_reports')) {
            Schema::create('pmc_reports', function (Blueprint $table): void {
                $table->id();
                $table->unsignedBigInteger('project_id');
                $table->string('report_no', 60)->nullable();
                $table->date('report_date');
                $table->string('status', 12)->default('draft');
                $table->string('return_reason', 1000)->nullable();
                $table->unsignedBigInteger('submitted_by')->nullable();
                $table->timestamp('submitted_at')->nullable();
                $table->unsignedBigInteger('approved_by')->nullable();
                $table->timestamp('approved_at')->nullable();
                $table->longText('data')->nullable();
                $table->unsignedBigInteger('created_by')->nullable();
                $table->unsignedBigInteger('updated_by')->nullable();
                $table->timestamps();
                $table->unique(['project_id', 'report_date']);
                $table->index(['status']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('pmc_reports');
        Schema::dropIfExists('pmc_projects');
    }
};
