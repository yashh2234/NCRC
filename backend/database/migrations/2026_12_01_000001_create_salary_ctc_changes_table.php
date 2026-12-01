<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // A new fixed CTC from a month on; only the super admin adds these. The first CTC stays in
        // salary_structures, and nothing here is ever changed or removed, so past months keep their salary.
        Schema::create('salary_ctc_changes', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('user_id');
            $table->decimal('ctc', 12, 2);
            $table->char('from_month', 7);
            $table->string('note', 300)->nullable();
            $table->unsignedBigInteger('created_by')->nullable();
            $table->timestamps();
            $table->index(['user_id', 'from_month']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('salary_ctc_changes');
    }
};
