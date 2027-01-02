<?php

use App\Services\RegistrationUid;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * The UID counter read the all-years sno, so 2027 went 00001, then 03762.
 * 2027 UIDs numbered 03000 and up are renumbered, in the order they were registered,
 * to the year's next free serial (03762 -> 00002), with their reports, bills and job;
 * every 2027 registration's sno becomes its UID serial. 2026 is left as it is (printed on reports and bills).
 */
return new class extends Migration
{
    public function up(): void
    {
        $year = 2027;
        $rows = DB::table('client_registration')
            ->where('uid_no', 'like', RegistrationUid::PREFIX."/{$year}/%")
            ->orderBy('iClientId')
            ->get(['iClientId', 'uid_no']);

        // Counted from the right numbers only: the jumped ones themselves would make the next 03763
        $next = 1 + (int) $rows->map(fn ($r) => RegistrationUid::parse($r->uid_no)[1] ?? 0)->filter(fn ($n) => $n < 3000)->max();

        DB::transaction(function () use ($rows, $year, &$next) {
            foreach ($rows as $row) {
                $parsed = RegistrationUid::parse($row->uid_no);
                if (! $parsed) {
                    continue;
                }
                $uid = $row->uid_no;
                if ($parsed[1] >= 3000) {
                    while (RegistrationUid::taken($uid = RegistrationUid::format($year, $next++))) {
                    }
                    DB::table('client_registration')->where('iClientId', $row->iClientId)->update(['uid_no' => $uid]);
                    if (! RegistrationUid::taken($row->uid_no, $row->iClientId)) {
                        RegistrationUid::moveLinks($row->uid_no, $uid);
                    }
                }
                DB::table('client_registration')->where('iClientId', $row->iClientId)
                    ->update(['sno' => RegistrationUid::parse($uid)[1]]);
            }
        });
    }

    public function down(): void
    {
        // Renumbered UIDs are not put back
    }
};
