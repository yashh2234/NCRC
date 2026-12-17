<?php

namespace App\Services;

use App\Models\Notification;
use App\Models\PushSubscription;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Log;
use Minishlink\WebPush\Subscription;
use Minishlink\WebPush\WebPush;

/**
 * Every bell notification is also sent to the user's phones / browsers that allowed it (Web Push),
 * unless the user turned that kind off or it is their quiet time. The bell list itself is unchanged.
 * Sending waits until the response has gone out, so saving never gets slower.
 */
class PushSender
{
    /** Kinds the user can turn on or off, in the order the settings screen shows them */
    public const CATEGORIES = [
        'approvals' => 'Approvals waiting for me, and decisions on what I sent',
        'assignments' => 'Jobs and tasks assigned to me, meetings, stage changes, due dates and SLA',
        'enquiries' => 'Enquiries handed to me and finished tender analyses',
        'mail' => 'New mail in my mail accounts',
        'security' => 'New logins and password changes',
        'other' => 'Everything else',
    ];

    /**
     * Kinds with a switch of their own (the notification type => what it is, its group, admins only).
     * A kind switched off is not sent to the phone; it still shows in the bell list.
     */
    public const KINDS = [
        'team_in' => ['Check ins', 'Attendance', true],
        'team_out' => ['Check outs', 'Attendance', true],
        'team_missed' => ['Missed check outs typed later', 'Attendance', true],
        'team_late' => ['Late check ins', 'Attendance', true],
        'team_early' => ['Early check outs', 'Attendance', true],
        'team_not_in' => ['Not checked in by 10:00', 'Attendance', true],
        'activity_inquiries' => ['New enquiries', 'New work', true],
        'activity_quotations' => ['Quotation sent / accepted / rejected', 'New work', true],
        'activity_work_orders' => ['New work orders', 'New work', true],
        'activity_tenders' => ['New tenders', 'New work', true],
        'activity_proposals' => ['New proposals', 'New work', true],
        'activity_registrations' => ['New registrations (UID)', 'New work', true],
        'activity_expenses' => ['New expenses', 'New work', true],
        'activity_purchase_orders' => ['New purchase orders', 'New work', true],
        'activity_clients' => ['New clients', 'New work', true],
        'activity_billing' => ['Invoices cancelled', 'New work', true],
        'remind_followup' => ['Enquiry follow-ups due', 'Reminders', false],
        'remind_tender' => ['Tenders closing soon', 'Reminders', false],
        'remind_invoice' => ['Invoices unpaid 30 / 60 / 90 days', 'Reminders', true],
        'remind_report' => ['Reports pending more than 2 days', 'Reminders', false],
        'remind_approval' => ['Approvals waiting more than a day', 'Reminders', false],
        'remind_calibration' => ['Equipment calibration due', 'Reminders', true],
    ];

    /** The kinds the user can switch: all of them for full admins, the others for everyone */
    public static function kindsFor(?User $user): array
    {
        $admin = (bool) $user?->isFullAdmin();
        $list = [];
        foreach (self::KINDS as $key => [$label, $group, $adminOnly]) {
            if ($admin || ! $adminOnly) {
                $list[] = ['key' => $key, 'label' => $label, 'group' => $group];
            }
        }

        return $list;
    }

    /** @var array<int, Notification> */
    private static array $queue = [];

    private static bool $flushScheduled = false;

    public static function category(string $type): string
    {
        return match (true) {
            in_array($type, ['quotation_approval', 'bill_approval', 'credit_note_approval', 'performa_approval', 'approval_needed', 'leave', 'attendance', 'vendor_pending', 'staff_request'], true),
            str_starts_with($type, 'vendor_') => 'approvals',
            in_array($type, ['job', 'job_assigned', 'stage_transition', 'auto_transition', 'due_date_overdue', 'report', 'registration', 'task'], true),
            str_starts_with($type, 'sla_') => 'assignments',
            in_array($type, ['inquiry_handover', 'tender_analysis', 'tender_responsible'], true) => 'enquiries',
            $type === 'meeting' => 'assignments',
            in_array($type, ['new_mail', 'mail_failed'], true) => 'mail',
            $type === 'login_alert' => 'security',
            default => 'other',
        };
    }

    /** Quiet hours a user has until they change them; admins have none and get everything at any time */
    public const DEFAULT_QUIET_FROM = '19:15';

    public const DEFAULT_QUIET_TO = '09:30';

    /** The user's settings with defaults filled in: everything on; quiet 19:15 – 09:30 for users, none for admins */
    public static function prefs(?User $user): array
    {
        $saved = is_array($user?->push_prefs) ? $user->push_prefs : [];
        $admin = (bool) $user?->isFullAdmin();
        $categories = [];
        foreach (array_keys(self::CATEGORIES) as $key) {
            $categories[$key] = (bool) ($saved['categories'][$key] ?? true);
        }

        $kinds = [];
        foreach (array_keys(self::KINDS) as $key) {
            $kinds[$key] = (bool) ($saved['kinds'][$key] ?? true);
        }

        return [
            'categories' => $categories,
            'kinds' => $kinds,
            // Saved settings win, even "no quiet hours" (saved as null)
            'quiet_from' => array_key_exists('quiet_from', $saved) ? $saved['quiet_from'] : ($admin ? null : self::DEFAULT_QUIET_FROM),
            'quiet_to' => array_key_exists('quiet_to', $saved) ? $saved['quiet_to'] : ($admin ? null : self::DEFAULT_QUIET_TO),
        ];
    }

    public static function configured(): bool
    {
        return (string) config('services.webpush.public_key') !== '' && (string) config('services.webpush.private_key') !== '';
    }

    /** Called when a bell notification is made */
    public static function queue(Notification $notification): void
    {
        if (! self::configured() || ! $notification->user_id) {
            return;
        }
        self::$queue[] = $notification;
        if (self::$flushScheduled) {
            return;
        }
        self::$flushScheduled = true;
        // Web requests: after the response. Scheduled commands: when the command ends.
        app()->runningInConsole() ? app()->terminating(fn () => self::flush()) : defer(fn () => self::flush());
    }

    public static function flush(): void
    {
        $items = self::$queue;
        self::$queue = [];
        self::$flushScheduled = false;
        if (! $items) {
            return;
        }
        try {
            (new self)->send($items);
        } catch (\Throwable $e) {
            Log::warning('Push sending failed: '.$e->getMessage());
        }
    }

    /** @param array<int, Notification> $items */
    public function send(array $items): int
    {
        $userIds = array_values(array_unique(array_map(fn (Notification $n) => (int) $n->user_id, $items)));
        $users = User::query()->whereIn('id', $userIds)->get()->keyBy('id');
        $subscriptions = PushSubscription::query()->whereIn('user_id', $userIds)->get()->groupBy('user_id');
        $unread = Notification::query()->whereIn('user_id', $userIds)->whereNull('read_at')
            ->selectRaw('user_id, count(*) as c')->groupBy('user_id')->pluck('c', 'user_id');

        $push = $this->client();
        $byEndpoint = [];
        $count = 0;
        foreach ($items as $n) {
            $user = $users->get($n->user_id);
            $subs = $subscriptions->get($n->user_id);
            if (! $user || ! $subs || ! $this->wanted($user, (string) $n->type) || NotificationSort::isSpam($n, $user)) {
                continue;
            }
            $payload = json_encode([
                'title' => (string) $n->title,
                'body' => (string) ($n->message ?? ''),
                'tag' => $n->type.'-'.($n->data['id'] ?? $n->data['report_id'] ?? $n->id),
                'url' => '/?nid='.$n->id.'&ntype='.rawurlencode((string) $n->type).(! empty($n->data['punch']) ? '&punch=1' : ''),
                'id' => $n->id,
                'type' => $n->type,
                'badge_count' => (int) ($unread[$n->user_id] ?? 0),
            ], JSON_UNESCAPED_UNICODE);
            foreach ($subs as $sub) {
                $byEndpoint[$sub->endpoint] = $sub;
                $push->queueNotification(Subscription::create([
                    'endpoint' => $sub->endpoint,
                    'publicKey' => $sub->p256dh,
                    'authToken' => $sub->auth,
                    'contentEncoding' => 'aes128gcm',
                ]), $payload, ['TTL' => 24 * 3600, 'urgency' => 'high']);
                $count++;
            }
        }

        return $this->deliver($push, $byEndpoint, $count);
    }

    /** A test message to all of one user's devices */
    public function test(User $user): int
    {
        $push = $this->client();
        $byEndpoint = [];
        $count = 0;
        foreach (PushSubscription::query()->where('user_id', $user->id)->get() as $sub) {
            $byEndpoint[$sub->endpoint] = $sub;
            $push->queueNotification(Subscription::create([
                'endpoint' => $sub->endpoint, 'publicKey' => $sub->p256dh, 'authToken' => $sub->auth, 'contentEncoding' => 'aes128gcm',
            ]), json_encode(['title' => 'Notifications are working', 'body' => 'This phone will now get NCRC notifications.', 'tag' => 'test', 'url' => '/'], JSON_UNESCAPED_UNICODE), ['TTL' => 600]);
            $count++;
        }

        return $this->deliver($push, $byEndpoint, $count);
    }

    private function deliver(WebPush $push, array $byEndpoint, int $count): int
    {
        if ($count === 0) {
            return 0;
        }
        $sent = 0;
        foreach ($push->flush() as $report) {
            $sub = $byEndpoint[$report->getEndpoint()] ?? null;
            if ($report->isSuccess()) {
                $sent++;
                $sub?->forceFill(['last_used_at' => now()])->save();
            } elseif ($report->isSubscriptionExpired()) {
                // The user removed the app or blocked notifications on that device
                $sub?->delete();
            } else {
                Log::info('Push not delivered: '.$report->getReason());
            }
        }

        return $sent;
    }

    private function wanted(User $user, string $type): bool
    {
        $prefs = self::prefs($user);
        // A kind with its own switch goes by that switch only
        if (isset(self::KINDS[$type]) ? ! $prefs['kinds'][$type] : ! ($prefs['categories'][self::category($type)] ?? true)) {
            return false;
        }

        return ! $this->quietNow($prefs['quiet_from'], $prefs['quiet_to']);
    }

    private function quietNow(?string $from, ?string $to): bool
    {
        if (! $from || ! $to || $from === $to) {
            return false;
        }
        $now = Carbon::now(WorkCalendar::ZONE)->format('H:i');

        // 22:00 – 07:00 goes over midnight
        return $from < $to ? ($now >= $from && $now < $to) : ($now >= $from || $now < $to);
    }

    private function client(): WebPush
    {
        // PHP on Windows (local development) cannot make EC keys without an OpenSSL config file
        if (PHP_OS_FAMILY === 'Windows' && ! getenv('OPENSSL_CONF')) {
            $conf = dirname(PHP_BINARY).'/extras/ssl/openssl.cnf';
            if (is_file($conf)) {
                putenv('OPENSSL_CONF='.$conf);
            }
        }
        $push = new WebPush([
            'VAPID' => [
                'subject' => (string) config('services.webpush.subject'),
                'publicKey' => (string) config('services.webpush.public_key'),
                'privateKey' => (string) config('services.webpush.private_key'),
            ],
        ], [], new \GuzzleHttp\Client(['timeout' => 15, 'connect_timeout' => 5]));
        $push->setReuseVAPIDHeaders(true);

        return $push;
    }
}
