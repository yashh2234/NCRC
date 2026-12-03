<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // A CTC set by an admin other than the super admin: it waits here until the super admin approves it.
        // from_month null = the user's first CTC.
        Schema::create('salary_ctc_requests', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('user_id');
            $table->decimal('ctc', 12, 2);
            $table->char('from_month', 7)->nullable();
            $table->string('note', 300)->nullable();
            $table->string('status', 12)->default('pending');
            $table->unsignedBigInteger('requested_by')->nullable();
            $table->unsignedBigInteger('decided_by')->nullable();
            $table->timestamp('decided_at')->nullable();
            $table->string('remark', 500)->nullable();
            $table->timestamps();
            $table->index(['status', 'user_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('salary_ctc_requests');
    }
};
