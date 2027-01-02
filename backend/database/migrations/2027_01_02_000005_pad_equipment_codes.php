<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** Equipment ID Nos. get 3 digits: NCS/EQ/01 -> NCS/EQ/001 (new ones are numbered so too) */
return new class extends Migration
{
    public function up(): void
    {
        DB::table('equipment')->where('code', 'like', 'NCS/EQ/%')->get(['id', 'code'])->each(function ($e): void {
            if (! preg_match('#^NCS/EQ/(\d{1,2})$#', trim((string) $e->code), $m)) {
                return;
            }
            $code = 'NCS/EQ/' . str_pad($m[1], 3, '0', STR_PAD_LEFT);
            if (! DB::table('equipment')->where('code', $code)->exists()) {
                DB::table('equipment')->where('id', $e->id)->update(['code' => $code]);
            }
        });
    }

    public function down(): void
    {
        // Padded ID Nos. are not put back
    }
};
