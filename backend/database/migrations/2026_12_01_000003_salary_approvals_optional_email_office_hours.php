<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // A month's salary sheet approved (locked, with the sheet kept as it was) or sent back for change
        Schema::create('salary_approvals', function (Blueprint $table): void {
            $table->id();
            $table->string('month', 7)->unique();
            $table->string('status', 20); // approved | changes
            $table->json('sheet')->nullable();
            $table->string('note', 500)->nullable();
            $table->unsignedBigInteger('decided_by')->nullable();
            $table->timestamp('decided_at')->nullable();
            $table->timestamps();
        });

        // Email is optional: a user logs in with the mobile number instead
        Schema::table('users', function (Blueprint $table): void {
            $table->string('email')->nullable()->change();
        });

        // Office time 10:00 am to 7:00 pm
        DB::table('hr_settings')->updateOrInsert(['key' => 'office_start'], ['value' => json_encode('10:00')]);
        DB::table('hr_settings')->updateOrInsert(['key' => 'office_end'], ['value' => json_encode('19:00')]);
    }

    public function down(): void
    {
        Schema::dropIfExists('salary_approvals');
        DB::table('hr_settings')->where('key', 'office_end')->delete();
    }
};
