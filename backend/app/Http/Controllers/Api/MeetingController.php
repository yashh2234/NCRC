<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Client;
use App\Models\Inquiry;
use App\Models\Meeting;
use App\Models\Tender;
use App\Models\User;
use App\Services\MeetingInvites;
use App\Services\WorkCalendar;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/** The office calendar: everyone can make a meeting and invite people; you see yours, admins see all. */
class MeetingController extends Controller
{
    /** Meetings that touch the days from … to (inclusive), Indian dates */
    public function index(Request $request): JsonResponse
    {
        $user = $this->user($request);
        $data = $request->validate(['from' => ['required', 'date_format:Y-m-d'], 'to' => ['required', 'date_format:Y-m-d', 'after_or_equal:from']]);
        $from = Carbon::parse($data['from'], WorkCalendar::ZONE)->startOfDay()->utc();
        $to = Carbon::parse($data['to'], WorkCalendar::ZONE)->addDay()->startOfDay()->utc();
        abort_if($from->diffInDays($to) > 120, 422, 'Ask for at most 120 days at a time.');

        $rows = Meeting::visibleTo($user)->with(['attendees', 'creator'])
            ->where('starts_at', '<', $to)->where('ends_at', '>', $from)
            ->orderBy('starts_at')->get();

        return response()->json(['data' => $rows->map(fn (Meeting $m) => $m->toApi($user))->values()]);
    }

    /** The invite / update / cancel mails sent for this meeting, with how sending went */
    public function mails(Request $request, Meeting $meeting): JsonResponse
    {
        abort_unless($meeting->canSee($this->user($request)), 404);
        $rows = \App\Models\MailOutbox::query()->where('doc_type', 'meeting')->where('doc_id', $meeting->id)->latest('id')->limit(30)->get();

        return response()->json(['data' => $rows->map(fn ($r) => [
            'id' => $r->id, 'subject' => $r->subject ?? '', 'to' => $r->recipients ?? '',
            'status' => $r->status, 'error' => $r->status === 'failed' ? ($r->error ?: 'Could not be sent') : null,
            'at' => ($r->sent_at ?? $r->updated_at)?->toIso8601String(),
        ])->values()]);
    }

    public function show(Request $request, Meeting $meeting): JsonResponse
    {
        $user = $this->user($request);
        $meeting->load(['attendees', 'creator']);
        abort_unless($meeting->cancelled_at === null && $meeting->canSee($user), 404);

        return response()->json(['data' => $meeting->toApi($user)]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $this->user($request);
        [$values, $people] = $this->validated($request);
        $this->guardPeople($user, $people, $values);

        $meeting = DB::transaction(function () use ($values, $people, $user): Meeting {
            $meeting = Meeting::create($values + ['created_by' => $user->id, 'uid' => Str::uuid()->toString().'@namotech', 'sequence' => 0]);
            $meeting->attendees()->sync($people);

            return $meeting;
        });
        $meeting->load(['attendees', 'creator']);

        MeetingInvites::notify($meeting, $meeting->peopleIds(), $user->id, ($meeting->needsReply() ? 'Visit – please accept: ' : 'Meeting: ').$meeting->title);
        // Only online meetings send the calendar invite by email
        $note = $meeting->emailsInvite() && $request->boolean('email', true) ? MeetingInvites::email($meeting, $user, $meeting->peopleIds()) : null;

        return response()->json(['data' => $meeting->toApi($user), 'note' => $note], 201);
    }

    public function update(Request $request, Meeting $meeting): JsonResponse
    {
        $user = $this->user($request);
        abort_unless($meeting->cancelled_at === null && $meeting->canEdit($user), 403, 'Only the one who made this meeting, or an admin, can change it.');
        [$values, $people] = $this->validated($request);

        $meeting->load('attendees');
        $before = $meeting->peopleIds();
        $this->guardPeople($user, array_diff($people, $before), $values);
        $wasEmailed = $meeting->emailsInvite();
        $timeChanged = ! $meeting->starts_at->equalTo($values['starts_at']) || ! $meeting->ends_at->equalTo($values['ends_at']) || $meeting->all_day !== $values['all_day'];
        DB::transaction(function () use ($meeting, $values, $people, $timeChanged): void {
            $meeting->fill($values + ['sequence' => $meeting->sequence + 1]);
            // A new time: the reminders go again
            if ($timeChanged) {
                $meeting->fill(['day_before_sent_at' => null, 'soon_sent_at' => null]);
            }
            $meeting->save();
            $meeting->attendees()->sync($people);
            // A visit at a new time (or newly a visit) is asked again
            if ($meeting->needsReply() && ($timeChanged || $meeting->wasChanged('kind'))) {
                DB::table('meeting_user')->where('meeting_id', $meeting->id)->update(['response' => null, 'response_note' => null, 'responded_at' => null]);
            }
        });
        $meeting->load(['attendees', 'creator']);
        $after = $meeting->peopleIds();

        $added = array_diff($after, $before);
        $removed = array_diff($before, $after);
        $kept = array_intersect($after, $before);
        MeetingInvites::notify($meeting, $added, $user->id, ($meeting->needsReply() ? 'Visit – please accept: ' : 'Meeting: ').$meeting->title);
        MeetingInvites::notify($meeting, $kept, $user->id, ($timeChanged ? 'Meeting time changed: ' : 'Meeting changed: ').$meeting->title);
        MeetingInvites::notify($meeting, $removed, $user->id, 'Removed from meeting: '.$meeting->title);

        $note = null;
        if ($meeting->emailsInvite() && $request->boolean('email', true)) {
            $note = MeetingInvites::email($meeting, $user, $after);
            if ($removed && $wasEmailed) {
                MeetingInvites::email($meeting, $user, $removed, true);
            }
        } elseif ($wasEmailed && ! $meeting->emailsInvite()) {
            // No longer online: the invite sent before is withdrawn from their calendars
            MeetingInvites::email($meeting, $user, $before, true);
        }

        return response()->json(['data' => $meeting->toApi($user), 'note' => $note]);
    }

    /** Cancels it: the people are told, and the calendar invite is withdrawn */
    public function destroy(Request $request, Meeting $meeting): JsonResponse
    {
        $user = $this->user($request);
        abort_unless($meeting->cancelled_at === null && $meeting->canEdit($user), 403, 'Only the one who made this meeting, or an admin, can cancel it.');
        $meeting->load(['attendees', 'creator']);
        $meeting->update(['cancelled_at' => now(), 'sequence' => $meeting->sequence + 1]);

        MeetingInvites::notify($meeting, $meeting->peopleIds(), $user->id, 'Cancelled: '.$meeting->title);
        // Only when the meeting is still to come, and only online meetings were emailed
        if ($meeting->ends_at->isFuture() && $meeting->emailsInvite()) {
            MeetingInvites::email($meeting, $user, $meeting->peopleIds(), true);
        }

        return response()->json(['message' => 'Meeting cancelled']);
    }

    /** Files of a meeting: any type, up to 20 MB each, at most MAX_FILES; the organiser (or an admin) adds and removes them */
    private const MAX_FILES = 10;

    private const OPEN_INLINE = ['pdf' => 'application/pdf', 'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'gif' => 'image/gif', 'webp' => 'image/webp', 'txt' => 'text/plain'];

    public function addAttachment(Request $request, Meeting $meeting): JsonResponse
    {
        $user = $this->user($request);
        abort_unless($meeting->cancelled_at === null && $meeting->canEdit($user), 403, 'Only the one who made this meeting, or an admin, can attach files.');
        $request->validate(['file' => ['required', 'file', 'max:20480']], [
            'file.max' => 'The file is larger than 20 MB.',
            'file.uploaded' => 'The file could not be uploaded. It may be larger than the server allows.',
        ]);
        $upload = $request->file('file');
        $ext = strtolower((string) preg_replace('/[^A-Za-z0-9]/', '', (string) $upload->getClientOriginalExtension()));
        $ext = $ext !== '' && strlen($ext) <= 10 ? $ext : 'bin';
        $name = mb_substr(trim(str_replace(['/', '\\', "\r", "\n", '"'], ' ', (string) $upload->getClientOriginalName())) ?: 'file.'.$ext, 0, 200);
        $file = Str::random(32).'.'.$ext;

        $meeting = DB::transaction(function () use ($meeting, $upload, $file, $name): Meeting {
            $row = Meeting::query()->lockForUpdate()->findOrFail($meeting->id);
            $list = $row->attachments ?? [];
            abort_if(count($list) >= self::MAX_FILES, 422, 'A meeting can have at most '.self::MAX_FILES.' files.');
            $size = (int) $upload->getSize();
            $upload->move($this->filesDir($row->id), $file);
            $row->update(['attachments' => [...$list, ['file' => $file, 'name' => $name, 'size' => $size]]]);

            return $row;
        });
        $meeting->load(['attendees', 'creator']);

        return response()->json(['data' => $meeting->toApi($user)], 201);
    }

    /** One file: PDFs, pictures and text open in the browser, everything else downloads */
    public function attachment(Request $request, Meeting $meeting, string $file): BinaryFileResponse
    {
        $user = $this->user($request);
        $meeting->load('attendees');
        abort_unless($meeting->canSee($user), 404);
        $item = collect($meeting->attachments ?? [])->firstWhere('file', $file);
        $path = $item ? $this->filesDir($meeting->id).'/'.basename($file) : null;
        abort_unless($path !== null && is_file($path), 404, 'The file is not on the server.');
        $ext = strtolower(pathinfo($file, PATHINFO_EXTENSION));
        $type = self::OPEN_INLINE[$ext] ?? null;

        return response()->file($path, [
            'Content-Type' => $type ?? 'application/octet-stream',
            'Content-Disposition' => ($type ? 'inline' : 'attachment').'; filename="'.(Str::ascii($item['name']) ?: 'file.'.$ext).'"',
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, max-age=3600',
        ]);
    }

    public function removeAttachment(Request $request, Meeting $meeting, string $file): JsonResponse
    {
        $user = $this->user($request);
        abort_unless($meeting->canEdit($user), 403, 'Only the one who made this meeting, or an admin, can remove files.');
        $meeting = DB::transaction(function () use ($meeting, $file): Meeting {
            $row = Meeting::query()->lockForUpdate()->findOrFail($meeting->id);
            $row->update(['attachments' => array_values(array_filter($row->attachments ?? [], fn ($a) => $a['file'] !== $file))]);

            return $row;
        });
        File::delete($this->filesDir($meeting->id).'/'.basename($file));
        $meeting->load(['attendees', 'creator']);

        return response()->json(['data' => $meeting->toApi($user)]);
    }

    private function filesDir(int $id): string
    {
        return storage_path('app/private/meetings/'.$id);
    }

    /** A person on a site / outstation visit accepts or declines it; the one who made it is told */
    public function respond(Request $request, Meeting $meeting): JsonResponse
    {
        $user = $this->user($request);
        $meeting->load(['attendees', 'creator']);
        abort_unless($meeting->cancelled_at === null && $meeting->attendees->contains('id', $user->id), 404);
        abort_unless($meeting->needsReply(), 422, 'Only site / outstation visits are accepted or declined.');
        $data = $request->validate([
            'response' => ['required', 'in:accepted,declined'],
            'note' => ['nullable', 'required_if:response,declined', 'string', 'max:500'],
        ], ['note.required_if' => 'Write why you cannot go.']);

        DB::table('meeting_user')->where('meeting_id', $meeting->id)->where('user_id', $user->id)->update([
            'response' => $data['response'],
            'response_note' => $data['response'] === 'declined' ? trim((string) $data['note']) : null,
            'responded_at' => now(),
        ]);
        $meeting->load('attendees');

        $accepted = $data['response'] === 'accepted';
        MeetingInvites::notify($meeting, [$meeting->created_by], $user->id,
            $user->name.($accepted ? ' accepted: ' : ' declined: ').$meeting->title,
            $accepted ? null : 'Reason: '.trim((string) $data['note']));

        return response()->json(['data' => $meeting->toApi($user)]);
    }

    /** What a meeting can be about: clients, enquiries and tenders matching the text */
    public function linkOptions(Request $request): JsonResponse
    {
        $user = $this->user($request);
        $q = trim((string) $request->query('q', ''));
        $like = '%'.str_replace(['%', '_'], ['\\%', '\\_'], $q).'%';
        $out = [];
        if ($user->canOpen('clients')) {
            Client::query()->when($q !== '', fn ($w) => $w->where(fn ($w) => $w->where('company_name', 'like', $like)->orWhere('contact_person', 'like', $like)))
                ->orderBy('company_name')->limit(8)->get(['id', 'company_name', 'contact_person'])
                ->each(function (Client $c) use (&$out): void {
                    $out[] = ['type' => 'client', 'id' => $c->id, 'label' => 'Client: '.($c->company_name ?: $c->contact_person)];
                });
        }
        if ($user->canOpen('inquiries')) {
            Inquiry::query()->when($q !== '', fn ($w) => $w->where(fn ($w) => $w->where('inquiry_no', 'like', $like)->orWhere('client_name', 'like', $like)))
                ->orderByDesc('id')->limit(8)->get(['id', 'inquiry_no', 'client_name'])
                ->each(function (Inquiry $i) use (&$out): void {
                    $out[] = ['type' => 'inquiry', 'id' => $i->id, 'label' => "Enquiry {$i->inquiry_no} · {$i->client_name}"];
                });
        }
        if ($user->canOpen('tenders')) {
            Tender::query()->when($q !== '', fn ($w) => $w->where(fn ($w) => $w->where('tender_id', 'like', $like)->orWhere('sr_no', 'like', $like)->orWhere('title', 'like', $like)->orWhere('department', 'like', $like)))
                ->orderByDesc('id')->limit(8)->get(['id', 'tender_id', 'sr_no', 'title'])
                ->each(function (Tender $t) use (&$out): void {
                    $out[] = ['type' => 'tender', 'id' => $t->id, 'label' => 'Tender '.($t->tender_id ?: $t->sr_no).' · '.mb_strimwidth((string) $t->title, 0, 60, '…')];
                });
        }

        return response()->json(['data' => $out]);
    }

    /** @return array{0: array, 1: int[]} the meeting's values (times in UTC) and the invited users */
    private function validated(Request $request): array
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:250'],
            'kind' => ['required', 'in:'.implode(',', array_keys(Meeting::KINDS))],
            'allDay' => ['boolean'],
            'date' => ['required', 'date_format:Y-m-d'],
            'endDate' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:date'],
            'startTime' => ['nullable', 'required_unless:allDay,true', 'date_format:H:i'],
            'endTime' => ['nullable', 'required_unless:allDay,true', 'date_format:H:i'],
            'location' => ['nullable', 'string', 'max:250'],
            'meetLink' => ['nullable', 'string', 'max:500'],
            'agenda' => ['nullable', 'string', 'max:5000'],
            'guests' => ['nullable', 'string', 'max:2000'],
            'linkType' => ['nullable', 'in:'.implode(',', Meeting::LINK_TYPES)],
            'linkId' => ['nullable', 'required_with:linkType', 'integer'],
            'attendees' => ['nullable', 'array', 'max:100'],
            'attendees.*' => ['integer', 'exists:users,id'],
        ], [
            'startTime.required_unless' => 'Choose the start time, or tick All day.',
            'endTime.required_unless' => 'Choose the end time, or tick All day.',
            'endDate.after_or_equal' => 'The last day cannot be before the first day.',
        ]);

        $allDay = (bool) ($data['allDay'] ?? false);
        $endDate = $data['endDate'] ?? $data['date'];
        if ($allDay) {
            $start = Carbon::parse($data['date'], WorkCalendar::ZONE)->startOfDay();
            $end = Carbon::parse($endDate, WorkCalendar::ZONE)->addDay()->startOfDay();
        } else {
            $start = Carbon::parse($data['date'].' '.$data['startTime'], WorkCalendar::ZONE);
            $end = Carbon::parse($endDate.' '.$data['endTime'], WorkCalendar::ZONE);
            abort_if($end->lte($start), 422, 'The meeting must end after it starts.');
        }
        abort_if($start->diffInDays($end) > 31, 422, 'A meeting or visit can last at most a month.');

        $link = trim((string) ($data['meetLink'] ?? ''));
        if ($link !== '' && ! preg_match('#^[a-z][a-z0-9+.-]*://#i', $link)) {
            $link = 'https://'.ltrim($link, '/');
        }
        abort_if($link !== '' && ! filter_var($link, FILTER_VALIDATE_URL), 422, 'The meeting link is not a valid web address.');
        $guests = preg_split('/[\s,;]+/', trim((string) ($data['guests'] ?? ''))) ?: [];
        $bad = array_filter($guests, fn ($e) => $e !== '' && ! filter_var($e, FILTER_VALIDATE_EMAIL));
        abort_if($bad !== [], 422, 'Not a valid email address: '.implode(', ', $bad));

        $linkType = $data['linkType'] ?? null;
        $linkId = $linkType ? (int) $data['linkId'] : null;
        if ($linkType) {
            $exists = match ($linkType) {
                'client' => Client::query()->whereKey($linkId)->exists(),
                'inquiry' => Inquiry::query()->whereKey($linkId)->exists(),
                'tender' => Tender::query()->whereKey($linkId)->exists(),
            };
            abort_unless($exists, 422, 'The linked record was not found.');
        }

        $people = User::query()->whereIn('id', $data['attendees'] ?? [])->where(fn ($q) => $q->whereNull('is_active')->orWhere('is_active', true))->pluck('id')->map(fn ($id) => (int) $id)->all();

        return [[
            'title' => trim($data['title']),
            'kind' => $data['kind'],
            'all_day' => $allDay,
            'starts_at' => $start->copy()->utc(),
            'ends_at' => $end->copy()->utc(),
            'location' => trim((string) ($data['location'] ?? '')) ?: null,
            'meet_link' => $link ?: null,
            'agenda' => trim((string) ($data['agenda'] ?? '')) ?: null,
            'guests' => implode(', ', array_filter($guests)) ?: null,
            'link_type' => $linkType,
            'link_id' => $linkId,
        ], $people];
    }

    /** Nobody on leave on a day of the meeting (a Super admin may) */
    private function guardPeople(User $by, array $ids, array $values): void
    {
        $ids = array_diff($ids, [(int) $by->id]);
        if (! $ids) {
            return;
        }
        $from = $values['starts_at']->copy()->setTimezone(WorkCalendar::ZONE)->toDateString();
        $to = $values['ends_at']->copy()->setTimezone(WorkCalendar::ZONE)->subSecond()->toDateString();
        $availability = app(\App\Services\Availability::class);
        $availability->guard($by, $ids, $availability->onLeaveBetween($from, max($from, $to)));
    }

    private function user(Request $request): User
    {
        $user = $request->user();
        // Job role Staff only keeps attendance
        abort_if($user->isAttendanceStaff(), 403, 'Meetings are not available for your role.');

        return $user;
    }
}
