<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** Meetings and visits on the office calendar: online (with a Meet link), at an office, or a site / outstation visit */
    public function up(): void
    {
        Schema::create('meetings', function (Blueprint $table) {
            $table->id();
            $table->string('title');
            /** online · office · visit */
            $table->string('kind', 10)->default('online');
            /** A whole day (or several days, e.g. a Delhi visit on the 10th and 11th): no times */
            $table->boolean('all_day')->default(false);
            /** Stored in UTC; an all-day one runs from 00:00 of its first day to 00:00 after its last day, Indian time */
            $table->dateTime('starts_at')->index();
            $table->dateTime('ends_at')->index();
            $table->string('location')->nullable();
            $table->string('meet_link', 500)->nullable();
            $table->text('agenda')->nullable();
            /** Outside people (client side etc.): email addresses, comma separated; they get the calendar invite */
            $table->text('guests')->nullable();
            /** What it is about: client, inquiry or tender (optional) */
            $table->string('link_type', 10)->nullable();
            $table->unsignedBigInteger('link_id')->nullable();
            $table->unsignedBigInteger('created_by')->index();
            /** The calendar invite's identity and version, so a change replaces the event in Google Calendar */
            $table->string('uid', 100)->unique();
            $table->unsignedInteger('sequence')->default(0);
            $table->timestamp('day_before_sent_at')->nullable();
            $table->timestamp('soon_sent_at')->nullable();
            $table->timestamp('cancelled_at')->nullable();
            $table->timestamps();
        });

        Schema::create('meeting_user', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('meeting_id');
            $table->unsignedBigInteger('user_id')->index();
            $table->unique(['meeting_id', 'user_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('meeting_user');
        Schema::dropIfExists('meetings');
    }
};
