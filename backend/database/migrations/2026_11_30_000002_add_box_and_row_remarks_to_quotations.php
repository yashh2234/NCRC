<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('quotations', function (Blueprint $table) {
            // An admin's remark on a box of the form: {"items": "...", "amounts": "..."}; not printed
            $table->json('remarks')->nullable();
        });
        Schema::table('quotation_items', function (Blueprint $table) {
            // An admin's remark on this row; not printed
            $table->text('remark')->nullable();
        });

        // The one remark at the top becomes the remark on the first box
        DB::table('quotations')->whereNotNull('admin_remark')->where('admin_remark', '!=', '')->orderBy('id')
            ->each(fn ($q) => DB::table('quotations')->where('id', $q->id)->update(['remarks' => json_encode(['quotation' => $q->admin_remark])]));

        Schema::table('quotations', fn (Blueprint $table) => $table->dropColumn('admin_remark'));
    }

    public function down(): void
    {
        Schema::table('quotations', fn (Blueprint $table) => $table->text('admin_remark')->nullable());
        DB::table('quotations')->whereNotNull('remarks')->orderBy('id')->each(function ($q): void {
            $text = implode("\n", array_filter((array) json_decode((string) $q->remarks, true)));
            DB::table('quotations')->where('id', $q->id)->update(['admin_remark' => $text ?: null]);
        });
        Schema::table('quotations', fn (Blueprint $table) => $table->dropColumn('remarks'));
        Schema::table('quotation_items', fn (Blueprint $table) => $table->dropColumn('remark'));
    }
};
