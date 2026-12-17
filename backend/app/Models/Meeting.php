<?php

namespace App\Models;

use App\Services\WorkCalendar;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Support\Carbon;

/** A meeting or visit on the office calendar. Its people see it; admins see every one. */
class Meeting extends Model
{
    public const KINDS = ['online' => 'Online meeting', 'office' => 'Office meeting', 'visit' => 'Site / outstation visit'];

    public const LINK_TYPES = ['client', 'inquiry', 'tender'];

    protected $fillable = [
        'title', 'kind', 'all_day', 'starts_at', 'ends_at', 'location', 'meet_link', 'agenda', 'guests',
        'link_type', 'link_id', 'created_by', 'uid', 'sequence', 'day_before_sent_at', 'soon_sent_at', 'cancelled_at', 'attachments',
    ];

    protected $casts = [
        'all_day' => 'boolean',
        'starts_at' => 'datetime',
        'ends_at' => 'datetime',
        'link_id' => 'integer',
        'created_by' => 'integer',
        'sequence' => 'integer',
        'attachments' => 'array',
        'day_before_sent_at' => 'datetime',
        'soon_sent_at' => 'datetime',
        'cancelled_at' => 'datetime',
    ];

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function attendees(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'meeting_user')->withPivot(['response', 'response_note', 'responded_at']);
    }

    /** Meetings this user sees: theirs (made by them or invited); all of them for admins */
    public static function visibleTo(User $user): Builder
    {
        $query = self::query()->whereNull('cancelled_at');
        if ($user->isFullAdmin()) {
            return $query;
        }

        return $query->where(fn (Builder $q) => $q->where('created_by', $user->id)
            ->orWhereExists(fn ($s) => $s->selectRaw('1')->from('meeting_user')->whereColumn('meeting_user.meeting_id', 'meetings.id')->where('meeting_user.user_id', $user->id)));
    }

    public function canSee(User $user): bool
    {
        return $user->isFullAdmin() || $this->created_by === (int) $user->id || $this->attendees->contains('id', $user->id);
    }

    /** The one who made it, and admins */
    public function canEdit(User $user): bool
    {
        return $user->isFullAdmin() || $this->created_by === (int) $user->id;
    }

    /** Site / outstation visits: the people on it accept or decline it */
    public function needsReply(): bool
    {
        return $this->kind === 'visit';
    }

    /** Online meetings get the calendar invite by email; office meetings and visits are only saved (and notified) */
    /** Every kind of meeting can email the calendar invite (the tick box on the form decides) */
    public function emailsInvite(): bool
    {
        return true;
    }

    /** The people of the meeting: the attendees and the one who made it */
    public function peopleIds(): array
    {
        return array_values(array_unique([...$this->attendees->pluck('id')->map(fn ($id) => (int) $id)->all(), (int) $this->created_by]));
    }

    /** @return string[] valid outside email addresses */
    public function guestEmails(): array
    {
        return array_values(array_unique(array_filter(
            array_map('trim', preg_split('/[\s,;]+/', (string) $this->guests) ?: []),
            fn ($e) => filter_var($e, FILTER_VALIDATE_EMAIL) !== false,
        )));
    }

    public function startLocal(): Carbon
    {
        return $this->starts_at->copy()->setTimezone(WorkCalendar::ZONE);
    }

    public function endLocal(): Carbon
    {
        return $this->ends_at->copy()->setTimezone(WorkCalendar::ZONE);
    }

    /** "Thu 10 Dec, 11:00 – 12:00" · "Thu 10 Dec" · "Thu 10 – Fri 11 Dec" */
    public function whenText(): string
    {
        $start = $this->startLocal();
        if ($this->all_day) {
            $last = $this->endLocal()->subDay();

            return $start->isSameDay($last) ? $start->format('D j M') : $start->format('D j').($start->isSameMonth($last) ? '' : $start->format(' M')).' – '.$last->format('D j M');
        }
        $end = $this->endLocal();

        return $start->format('D j M, H:i').' – '.($start->isSameDay($end) ? $end->format('H:i') : $end->format('D j M, H:i'));
    }

    /** "Client: Gujarat Water Supply" for the link chosen, or null */
    public function linkLabel(): ?string
    {
        if (! $this->link_type || ! $this->link_id) {
            return null;
        }

        return match ($this->link_type) {
            'client' => ($c = Client::find($this->link_id)) ? 'Client: '.($c->company_name ?: $c->contact_person) : null,
            'inquiry' => ($i = Inquiry::find($this->link_id)) ? "Enquiry {$i->inquiry_no} · {$i->client_name}" : null,
            'tender' => ($t = Tender::find($this->link_id)) ? 'Tender '.($t->tender_id ?: $t->sr_no).' · '.mb_strimwidth((string) $t->title, 0, 60, '…') : null,
            default => null,
        };
    }

    public function toApi(User $viewer): array
    {
        $start = $this->startLocal();
        $end = $this->endLocal();

        return [
            'id' => $this->id,
            'title' => $this->title,
            'kind' => $this->kind,
            'allDay' => $this->all_day,
            'start' => $start->toIso8601String(),
            'end' => $end->toIso8601String(),
            'date' => $start->toDateString(),
            // An all-day meeting's last day (inclusive)
            'endDate' => ($this->all_day ? $end->copy()->subDay() : $end)->toDateString(),
            'startTime' => $this->all_day ? '' : $start->format('H:i'),
            'endTime' => $this->all_day ? '' : $end->format('H:i'),
            'when' => $this->whenText(),
            'location' => $this->location ?? '',
            'meetLink' => $this->meet_link ?? '',
            'agenda' => $this->agenda ?? '',
            'guests' => $this->guests ?? '',
            'linkType' => $this->link_type,
            'linkId' => $this->link_id,
            'linkLabel' => $this->linkLabel(),
            // A visit is accepted or declined by each person: response null = waiting
            'attendees' => $this->attendees->map(fn (User $u) => [
                'id' => $u->id, 'name' => $u->name,
                'response' => $this->needsReply() ? ($u->pivot?->response ?: 'waiting') : null,
                'responseNote' => $u->pivot?->response_note ?? '',
            ])->values()->all(),
            'needsReply' => $this->needsReply(),
            'myResponse' => $this->needsReply() && (int) $this->created_by !== (int) $viewer->id
                ? (($me = $this->attendees->firstWhere('id', $viewer->id)) ? ($me->pivot?->response ?: 'waiting') : null)
                : null,
            'createdBy' => ['id' => $this->created_by, 'name' => $this->creator?->name ?? ''],
            'canEdit' => $this->canEdit($viewer),
            'attachments' => array_values(array_map(fn ($a) => ['file' => $a['file'], 'name' => $a['name'], 'size' => (int) ($a['size'] ?? 0)], $this->attachments ?? [])),
        ];
    }
}
