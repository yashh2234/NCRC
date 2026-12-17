<?php

namespace App\Services;

use App\Models\MailAccount;
use App\Models\MailOutbox;
use App\Models\Meeting;
use App\Models\Notification;
use App\Models\User;
use Illuminate\Support\Facades\File;
use Throwable;

/**
 * Tells the people of a meeting: a bell (and phone) notification, and an email with a calendar invite (.ics) that
 * Gmail / Google Calendar adds to their calendar. The invite goes out from the mail account of the one who made the
 * change (their own, or else a shared one), through the outbox like any other mail.
 */
class MeetingInvites
{
    /** Bell + phone to the given users, not to the one who made the change */
    public static function notify(Meeting $meeting, array $userIds, ?int $by, string $title, ?string $message = null): void
    {
        foreach (array_unique(array_map('intval', $userIds)) as $userId) {
            if (! $userId || $userId === $by) {
                continue;
            }
            Notification::create([
                'user_id' => $userId, 'type' => 'meeting',
                'title' => mb_strimwidth($title, 0, 250, '…'),
                'message' => mb_strimwidth($message ?? self::line($meeting), 0, 400, '…'),
                'data' => ['meeting_id' => $meeting->id], 'created_at' => now(),
            ]);
        }
    }

    /** "Thu 10 Dec, 11:00 – 12:00 · Delhi office · by Pawan" */
    public static function line(Meeting $meeting): string
    {
        return implode(' · ', array_filter([
            $meeting->whenText(),
            $meeting->kind === 'online' ? ($meeting->meet_link ? 'Online (link in the meeting)' : 'Online') : $meeting->location,
            $meeting->creator?->name ? 'by '.$meeting->creator->name : null,
        ]));
    }

    /**
     * Emails the invite (or the cancellation) to the given users and the outside guests. Returns a short note for the
     * person who saved it when nothing could be sent, else null.
     *
     * @param  int[]  $userIds
     */
    public static function email(Meeting $meeting, User $by, array $userIds, bool $cancel = false): ?string
    {
        // Someone without a mailbox of their own sends from the shared office mailbox
        $account = MailAccount::forUser($by) ?? MailAccount::query()->whereNull('owner_id')->orderBy('id')->first();
        if (! $account) {
            return 'No mail account is set up, so the calendar invite was not emailed.';
        }
        $to = User::query()->whereIn('id', $userIds)->pluck('email')->filter(fn ($e) => filter_var($e, FILTER_VALIDATE_EMAIL))->all();
        $to = array_values(array_unique(array_filter(
            [...$to, ...$meeting->guestEmails()],
            fn ($e) => strcasecmp((string) $e, (string) $account->email) !== 0,
        )));
        if ($to === []) {
            return null;
        }

        $row = MailOutbox::create(['user_id' => $by->id, 'mail_account_id' => $account->id, 'subject' => mb_substr(($cancel ? 'Cancelled: ' : 'Invitation: ').$meeting->title, 0, 490), 'status' => 'preparing',
            'doc_type' => 'meeting', 'doc_id' => $meeting->id, 'recipients' => mb_substr(implode(', ', $to), 0, 1000)]);
        try {
            File::ensureDirectoryExists($row->dir(), 0700);
            $ics = $row->dir().'/0.bin';
            file_put_contents($ics, self::ics($meeting, $account, $cancel));
            $payload = [
                'to' => implode(', ', $to), 'cc' => '', 'bcc' => '',
                'subject' => ($cancel ? 'Cancelled: ' : 'Invitation: ').$meeting->title.' – '.$meeting->whenText(),
                'html' => self::html($meeting, $cancel),
                'files' => [['path' => $ics, 'name' => $cancel ? 'cancel.ics' : 'invite.ics', 'type' => 'text/calendar']],
                'keep' => [], 'reply_uid' => null, 'reply_folder' => '', 'draft_uid' => null,
                'quotation_id' => null, 'doc_type' => null, 'doc_id' => null,
            ];
            file_put_contents($row->dir().'/payload.json', json_encode($payload, JSON_THROW_ON_ERROR | JSON_INVALID_UTF8_SUBSTITUTE));
            // The scheduler (mail:outbox, every minute) sends it
            $row->update(['status' => 'queued']);
        } catch (Throwable $e) {
            report($e);
            File::deleteDirectory($row->dir());
            $row->delete();

            return 'The calendar invite could not be emailed.';
        }

        return null;
    }

    private static function html(Meeting $meeting, bool $cancel): string
    {
        $e = fn (?string $v) => htmlspecialchars((string) $v, ENT_QUOTES);
        $rows = array_filter([
            'When' => $meeting->whenText().($meeting->all_day ? '' : ' (IST)'),
            'Type' => Meeting::KINDS[$meeting->kind] ?? $meeting->kind,
            'Where' => $meeting->location,
            'Join' => $meeting->meet_link ? '<a href="'.$e($meeting->meet_link).'">'.$e($meeting->meet_link).'</a>' : null,
            'About' => $meeting->linkLabel(),
            'Organiser' => $meeting->creator?->name,
            'People' => $meeting->attendees->pluck('name')->implode(', '),
        ]);
        $html = '<p>'.($cancel ? 'This meeting has been <strong>cancelled</strong>.' : 'You are invited to this meeting. Open the attached invite to add it to your calendar.').'</p>';
        $html .= '<h3 style="margin:12px 0 6px">'.$e($meeting->title).'</h3><table cellpadding="4" style="border-collapse:collapse">';
        foreach ($rows as $label => $value) {
            $html .= '<tr><td style="color:#64748b;vertical-align:top">'.$label.'</td><td>'.($label === 'Join' ? $value : $e($value)).'</td></tr>';
        }
        $html .= '</table>';
        if ($meeting->agenda) {
            $html .= '<p style="white-space:pre-line"><strong>Agenda</strong><br>'.$e($meeting->agenda).'</p>';
        }

        return $html;
    }

    /** The iCalendar invite (RFC 5545), which Gmail shows with Yes / No and adds to Google Calendar */
    public static function ics(Meeting $meeting, MailAccount $account, bool $cancel = false): string
    {
        $text = fn (?string $v) => str_replace(["\\", ';', ',', "\r\n", "\n"], ['\\\\', '\\;', '\\,', '\\n', '\\n'], (string) $v);
        $utc = fn ($d) => $d->copy()->setTimezone('UTC')->format('Ymd\THis\Z');
        $description = implode("\n", array_filter([
            $meeting->meet_link ? 'Join: '.$meeting->meet_link : null,
            $meeting->linkLabel(),
            $meeting->agenda,
        ]));
        $lines = [
            'BEGIN:VCALENDAR', 'PRODID:-//Namotech//Meetings//EN', 'VERSION:2.0', 'CALSCALE:GREGORIAN',
            'METHOD:'.($cancel ? 'CANCEL' : 'REQUEST'),
            'BEGIN:VEVENT',
            'UID:'.$meeting->uid,
            'SEQUENCE:'.$meeting->sequence,
            'DTSTAMP:'.$utc(now()),
        ];
        if ($meeting->all_day) {
            $lines[] = 'DTSTART;VALUE=DATE:'.$meeting->startLocal()->format('Ymd');
            $lines[] = 'DTEND;VALUE=DATE:'.$meeting->endLocal()->format('Ymd');
        } else {
            $lines[] = 'DTSTART:'.$utc($meeting->starts_at);
            $lines[] = 'DTEND:'.$utc($meeting->ends_at);
        }
        $lines[] = 'SUMMARY:'.$text($meeting->title);
        if ($description !== '') {
            $lines[] = 'DESCRIPTION:'.$text($description);
        }
        $where = $meeting->kind === 'online' ? ($meeting->meet_link ?: $meeting->location) : $meeting->location;
        if ($where) {
            $lines[] = 'LOCATION:'.$text($where);
        }
        if ($meeting->meet_link) {
            $lines[] = 'URL:'.$meeting->meet_link;
        }
        $lines[] = 'ORGANIZER;CN='.$text($account->from_name ?: $meeting->creator?->name ?: $account->email).':mailto:'.$account->email;
        $people = User::query()->whereIn('id', $meeting->peopleIds())->get(['firstname', 'lastname', 'email'])
            ->filter(fn (User $u) => filter_var($u->email, FILTER_VALIDATE_EMAIL))
            ->map(fn (User $u) => [$u->name, $u->email])->all();
        foreach ([...$people, ...array_map(fn ($e) => [$e, $e], $meeting->guestEmails())] as [$name, $email]) {
            $lines[] = 'ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE;CN='.$text($name).':mailto:'.$email;
        }
        $lines[] = 'STATUS:'.($cancel ? 'CANCELLED' : 'CONFIRMED');
        if (! $cancel) {
            $lines[] = 'BEGIN:VALARM';
            $lines[] = 'ACTION:DISPLAY';
            $lines[] = 'DESCRIPTION:'.$text($meeting->title);
            $lines[] = 'TRIGGER:'.($meeting->all_day ? '-PT15H' : '-PT15M');
            $lines[] = 'END:VALARM';
        }
        $lines[] = 'END:VEVENT';
        $lines[] = 'END:VCALENDAR';

        // Lines longer than 75 bytes are folded
        return implode("\r\n", array_map(function (string $line): string {
            $out = '';
            // A folded line starts with a space, which counts too
            while (strlen($line) > ($out === '' ? 75 : 74)) {
                $cut = $out === '' ? 75 : 74;
                // Not inside a UTF-8 character
                while ($cut > 0 && (ord($line[$cut]) & 0xC0) === 0x80) {
                    $cut--;
                }
                $out .= substr($line, 0, $cut)."\r\n ";
                $line = substr($line, $cut);
            }

            return $out.$line;
        }, $lines))."\r\n";
    }
}
