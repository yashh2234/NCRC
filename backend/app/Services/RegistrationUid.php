<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

/**
 * Registration UID numbers: NAMO/MC/{year}/{serial}, the serial counted per year from 00001.
 * The count comes from the UIDs themselves, never from client_registration.sno (one running
 * number over all years: reading it made 2026 jump from 01090 to 03753 and 2027 start at 03762).
 */
class RegistrationUid
{
    public const PREFIX = 'NAMO/MC';

    public static function format(int $year, int $serial): string
    {
        return sprintf('%s/%d/%05d', self::PREFIX, $year, $serial);
    }

    /** [year, serial] of a NAMO/MC UID, null for anything else (a draft, a number typed by hand) */
    public static function parse(?string $uid): ?array
    {
        return preg_match('~^'.preg_quote(self::PREFIX, '~').'/(\d{4})/(\d+)$~', trim((string) $uid), $m)
            ? [(int) $m[1], (int) $m[2]] : null;
    }

    /** The year's highest serial in use + 1 */
    public static function nextSerial(int $year): int
    {
        $max = DB::table('client_registration')
            ->where('uid_no', 'like', self::PREFIX."/{$year}/%")
            ->selectRaw("MAX(CAST(SUBSTRING_INDEX(uid_no, '/', -1) AS UNSIGNED)) AS m")
            ->value('m');

        return ((int) $max) + 1;
    }

    public static function next(?int $year = null): string
    {
        $year ??= (int) now()->format('Y');

        return self::format($year, self::nextSerial($year));
    }

    /** Whether another registration already has this UID */
    public static function taken(string $uid, ?int $exceptId = null): bool
    {
        return trim($uid) !== '' && DB::table('client_registration')
            ->where('uid_no', trim($uid))
            ->when($exceptId, fn ($q) => $q->where('iClientId', '!=', $exceptId))
            ->exists();
    }

    /**
     * A registration's UID changed from $old to $new: its reports, bills, job, dispatch, logs ... follow.
     * Every uid_no / work_order_no column holding exactly $old is set to $new (a work order number
     * equal to a UID is that UID), and the job's title "Registration {uid}" with it.
     * client_registration itself is left to the caller, who changes only the one row.
     */
    public static function moveLinks(string $old, string $new): void
    {
        $old = trim($old);
        $new = trim($new);
        if ($old === '' || $new === '' || $old === $new) {
            return;
        }

        $columns = DB::select(
            "SELECT TABLE_NAME AS t, COLUMN_NAME AS c FROM information_schema.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND COLUMN_NAME IN ('uid_no', 'work_order_no') AND TABLE_NAME != 'client_registration'
               AND TABLE_NAME IN (SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE')"
        );
        foreach ($columns as $col) {
            DB::table($col->t)->where($col->c, $old)->update([$col->c => $new]);
        }
        DB::table('workflow_jobs')->where('uid_no', $new)->where('title', 'Registration '.$old)
            ->update(['title' => 'Registration '.$new]);
    }
}
