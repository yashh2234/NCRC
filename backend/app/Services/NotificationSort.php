<?php

namespace App\Services;

use App\Models\Notification;
use App\Models\User;

/**
 * Sorts the bell into tabs: approvals (waiting for this user), updates (what happened to my work), mail,
 * activity (what goes on in the office) and spam. Spam is promotional mail, found when the mail comes in,
 * plus what the user marks: a mail sender, or a kind of notification. "Not spam" brings a sender back.
 * The user's choices are kept in app_prefs: notif_spam and notif_not_spam (lists of keys).
 */
class NotificationSort
{
    public const CATEGORIES = ['approvals', 'updates', 'mail', 'activity', 'spam'];

    private const WAITING = '/\b(to approve|to check|needs? (your )?approval|pending approval|waiting for (your )?approval)\b/i';

    /** The tab without the user's spam choices */
    public static function base(Notification $n): string
    {
        $type = (string) $n->type;

        return match (true) {
            in_array($type, ['new_mail', 'mail_failed'], true) => 'mail',
            in_array($type, ['approval_needed', 'vendor_pending', 'remind_approval'], true),
            preg_match(self::WAITING, (string) $n->title) === 1 => 'approvals',
            str_starts_with($type, 'team_'), str_starts_with($type, 'activity_'), $type === 'sla_breach_admin' => 'activity',
            default => 'updates',
        };
    }

    /**
     * What "mark as spam" remembers: the sender of a mail, else the kind of notification. Null when it cannot
     * be marked: something waiting for the user's approval, or a mail summary of many senders.
     */
    public static function key(Notification $n): ?string
    {
        $base = self::base($n);
        if ($base === 'approvals') {
            return null;
        }
        if ($n->type === 'new_mail') {
            // The sender's name as the bell shows it (also in notifications made before the address was kept)
            $from = preg_match('/^New mail from (.+?)(?: \([^)]*@[^)]*\))?$/u', (string) $n->title, $m) ? trim($m[1], " \"'") : null;
            $from = $from && $from !== 'unknown sender' ? $from : ($n->data['from'] ?? null);

            return $from ? 'mail:'.mb_strtolower((string) $from) : null;
        }

        return 'type:'.$n->type;
    }

    public static function category(Notification $n, User $user): string
    {
        $key = self::key($n);
        $prefs = $user->app_prefs ?? [];
        if ($key !== null && in_array($key, $prefs['notif_spam'] ?? [], true)) {
            return 'spam';
        }
        if (! empty($n->data['promo']) && ! in_array($key, $prefs['notif_not_spam'] ?? [], true)) {
            return 'spam';
        }

        return self::base($n);
    }

    public static function isSpam(Notification $n, User $user): bool
    {
        return self::category($n, $user) === 'spam';
    }

    /** Marks the sender / kind of this notification as spam, or as not spam */
    public static function mark(Notification $n, User $user, bool $spam): string
    {
        $key = self::key($n);
        abort_if($key === null, 422, $n->type === 'new_mail' ? 'This mail summary has many senders. Open Mail to see them.' : 'What waits for your approval cannot be marked as spam.');
        $prefs = $user->app_prefs ?? [];
        $add = $spam ? 'notif_spam' : 'notif_not_spam';
        $drop = $spam ? 'notif_not_spam' : 'notif_spam';
        $prefs[$add] = array_values(array_unique([...($prefs[$add] ?? []), $key]));
        $prefs[$drop] = array_values(array_diff($prefs[$drop] ?? [], [$key]));
        // Keep the lists short: the newest 300
        $prefs[$add] = array_slice($prefs[$add], -300);
        $user->forceFill(['app_prefs' => $prefs])->save();

        return $key;
    }

    /** "Team Jio <noreply@jio.com>": a newsletter, offer or other bulk mail */
    public static function looksPromotional(?string $fromEmail, array $headers): bool
    {
        if (! empty($headers['list-unsubscribe']) || ! empty($headers['list-id'])) {
            return true;
        }
        if (in_array(mb_strtolower((string) ($headers['precedence'] ?? '')), ['bulk', 'list', 'junk'], true)) {
            return true;
        }
        $local = mb_strtolower((string) strstr((string) $fromEmail, '@', true));

        return (bool) preg_match('/(no-?reply|do-?not-?reply|newsletter|marketing|promo|offers?|deals|mailer|campaign|bulk)/', $local);
    }
}
