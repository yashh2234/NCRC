<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Ready-made replies: texts a user saved to put in a mail with one click */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('mail_texts')) {
            return;
        }
        Schema::create('mail_texts', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('user_id');
            $table->string('name', 100);
            $table->mediumText('html');
            $table->timestamps();
            $table->unique(['user_id', 'name']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('mail_texts');
    }
};
