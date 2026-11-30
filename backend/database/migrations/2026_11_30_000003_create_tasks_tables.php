<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('tasks', function (Blueprint $table) {
            $table->id();
            $table->string('title', 255);
            // The remark written with the task
            $table->text('details')->nullable();
            $table->string('priority', 10)->default('normal');
            $table->dateTime('due_at')->nullable();
            $table->string('status', 15)->default('open');
            $table->unsignedBigInteger('created_by')->index();
            $table->unsignedBigInteger('assigned_to');
            // Everyone who gave, got or was handed it over: they all keep seeing it
            $table->json('involved');
            $table->dateTime('done_at')->nullable();
            $table->timestamps();
            $table->index(['assigned_to', 'status']);
        });

        // The timeline of a task: made, updates written, status changed, handed over
        Schema::create('task_events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('task_id')->constrained('tasks')->cascadeOnDelete();
            $table->unsignedBigInteger('user_id');
            $table->string('type', 15);
            $table->text('body')->nullable();
            $table->json('data')->nullable();
            $table->dateTime('created_at');
        });

        Schema::create('task_files', function (Blueprint $table) {
            $table->id();
            $table->foreignId('task_id')->constrained('tasks')->cascadeOnDelete();
            $table->foreignId('event_id')->nullable()->constrained('task_events')->nullOnDelete();
            $table->string('name', 255);
            $table->string('path', 500);
            $table->string('mime', 150)->nullable();
            $table->unsignedBigInteger('size')->default(0);
            $table->unsignedBigInteger('uploaded_by');
            $table->dateTime('created_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('task_files');
        Schema::dropIfExists('task_events');
        Schema::dropIfExists('tasks');
    }
};
