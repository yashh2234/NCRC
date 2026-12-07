<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** Each user's own daily checklist (private): items for a day, ticked off; unticked ones move on to the next day */
    public function up(): void
    {
        Schema::create('my_list_items', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('user_id');
            $table->date('day');
            $table->string('text', 500);
            /** "HH:mm" when it has a time, like a schedule */
            $table->string('time', 5)->nullable();
            $table->boolean('starred')->default(false);
            $table->text('note')->nullable();
            $table->unsignedInteger('position')->default(0);
            $table->timestamp('done_at')->nullable();
            /** The first day it was planned for, when it was moved on unticked */
            $table->date('from_day')->nullable();
            $table->timestamps();
            $table->index(['user_id', 'day']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('my_list_items');
    }
};
