<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** An enquiry can be handed over to several people; assigned_to keeps the first of them */
    public function up(): void
    {
        Schema::table('inquiries', function (Blueprint $table) {
            $table->json('assigned_ids')->nullable();
        });
        Schema::table('inquiry_activities', function (Blueprint $table) {
            /** Names of all the people it was handed over to in this step */
            $table->string('assigned_names', 500)->nullable();
        });
        DB::table('inquiries')->whereNotNull('assigned_to')->orderBy('id')->each(function ($row): void {
            DB::table('inquiries')->where('id', $row->id)->update(['assigned_ids' => json_encode([(int) $row->assigned_to])]);
        });
    }

    public function down(): void
    {
        Schema::table('inquiries', fn (Blueprint $table) => $table->dropColumn('assigned_ids'));
        Schema::table('inquiry_activities', fn (Blueprint $table) => $table->dropColumn('assigned_names'));
    }
};
