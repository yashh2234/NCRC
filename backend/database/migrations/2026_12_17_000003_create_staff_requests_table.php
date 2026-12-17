<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Requests anyone raises to the manager (or whoever handles it): an item, a purchase, an advance, IT help, anything */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('staff_requests', function (Blueprint $table): void {
            $table->id();
            $table->string('request_no', 30)->unique();
            $table->string('category', 30);
            $table->string('title', 255);
            $table->text('details')->nullable();
            $table->decimal('amount', 12, 2)->nullable();
            $table->date('needed_by')->nullable();
            $table->string('priority', 10)->default('normal');
            $table->unsignedBigInteger('raised_by')->index();
            $table->unsignedBigInteger('assigned_to')->index();
            // pending → approved → done, or rejected / cancelled
            $table->string('status', 20)->default('pending')->index();
            $table->text('reply')->nullable();
            $table->unsignedBigInteger('decided_by')->nullable();
            $table->timestamp('decided_at')->nullable();
            $table->json('attachments')->nullable();
            $table->json('history')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('staff_requests');
    }
};
