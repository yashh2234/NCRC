<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Quotation numbers now start again at 0001 every year. The quotations already made in 2027 ran on from 2026
 * (NCS/QUO/2027/1086): each company's 2027 quotations are renumbered 0001, 0002… by date, then by when made.
 * The number is changed where it is kept as text too: the approved copy, the job made from it, and the
 * "Quotation: …" reference of a registration made from it. 2026 and before are left as they are.
 */
return new class extends Migration
{
    public function up(): void
    {
        foreach (['NCS', 'NCRC'] as $prefix) {
            $rows = DB::table('quotations')
                ->where(fn ($q) => $q->where('quotation_no', 'like', "{$prefix}/QUO/2027/%")->orWhere('quotation_no', 'like', "{$prefix}/2027/%"))
                ->orderBy('date')->orderBy('id')
                ->get(['id', 'quotation_no']);

            $moves = [];
            foreach ($rows as $i => $row) {
                $new = "{$prefix}/QUO/2027/" . str_pad((string) ($i + 1), 4, '0', STR_PAD_LEFT);
                if ($new !== $row->quotation_no) {
                    $moves[] = [$row->id, $row->quotation_no, $new];
                }
            }
            if (! $moves) {
                continue;
            }

            DB::transaction(function () use ($moves) {
                // Two steps: a new number may still be another 2027 quotation's old one (the number is unique)
                foreach ($moves as [$id]) {
                    DB::table('quotations')->where('id', $id)->update(['quotation_no' => "TMP-RENUMBER-{$id}"]);
                }
                foreach ($moves as [$id, $old, $new]) {
                    DB::table('quotations')->where('id', $id)->update([
                        'quotation_no' => $new,
                        'approved_content' => DB::raw('REPLACE(REPLACE(approved_content, ' . DB::getPdo()->quote($old) . ', ' . DB::getPdo()->quote($new) . '), '
                            . DB::getPdo()->quote(str_replace('/', '\\/', $old)) . ', ' . DB::getPdo()->quote(str_replace('/', '\\/', $new)) . ')'),
                    ]);
                    DB::table('workflow_jobs')->where('uid_no', $old)->update(['uid_no' => $new]);
                    DB::table('client_registration')->where('reference', 'Quotation: ' . $old)->update(['reference' => 'Quotation: ' . $new]);
                    DB::table('client_registration')->where('name_of_work', 'From Quotation ' . $old)->update(['name_of_work' => 'From Quotation ' . $new]);
                }
            });
        }
    }

    public function down(): void
    {
        // Renumbered quotations are not put back
    }
};
