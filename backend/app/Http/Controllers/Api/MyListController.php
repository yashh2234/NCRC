<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\MyListItem;
use App\Services\WorkCalendar;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * The signed-in user's own day planner list; nobody else sees it, admins neither.
 * Order of a day: not done before done; starred first; items with a time by their time; then the user's own order.
 */
class MyListController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $data = $request->validate(['day' => ['required', 'date_format:Y-m-d']]);
        $userId = (int) $request->user()->id;
        $today = WorkCalendar::today();
        $this->carryOver($userId, $today);

        $items = $this->ordered(MyListItem::query()->where('user_id', $userId)->where('day', $data['day']))->get();

        return response()->json(['data' => $items->map(fn (MyListItem $i) => $i->toApi())->values(), 'today' => $today]);
    }

    /** For the month calendar: per day, how many items and how many done */
    public function month(Request $request): JsonResponse
    {
        $data = $request->validate(['month' => ['required', 'date_format:Y-m']]);
        $userId = (int) $request->user()->id;
        $this->carryOver($userId, WorkCalendar::today());
        $rows = MyListItem::query()->where('user_id', $userId)->where('day', 'like', $data['month'].'-%')
            ->groupBy('day')->selectRaw('day, count(*) as total, sum(done_at is not null) as done')->get();

        return response()->json(['data' => $rows->mapWithKeys(fn ($r) => [substr((string) $r->day, 0, 10) => ['total' => (int) $r->total, 'done' => (int) $r->done]])]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'day' => ['required', 'date_format:Y-m-d'],
            'text' => ['required', 'string', 'max:500'],
            'time' => ['nullable', 'date_format:H:i'],
            'starred' => ['boolean'],
            'note' => ['nullable', 'string', 'max:2000'],
        ]);
        $userId = (int) $request->user()->id;
        $item = MyListItem::create([
            'user_id' => $userId, 'day' => $data['day'], 'text' => trim($data['text']),
            'time' => $data['time'] ?? null, 'starred' => (bool) ($data['starred'] ?? false), 'note' => trim((string) ($data['note'] ?? '')) ?: null,
            'position' => $this->nextPosition($userId, $data['day']),
        ]);

        return response()->json(['data' => $item->toApi()], 201);
    }

    public function update(Request $request, MyListItem $item): JsonResponse
    {
        $this->own($request, $item);
        $data = $request->validate([
            'text' => ['sometimes', 'string', 'max:500'],
            'done' => ['sometimes', 'boolean'],
            'day' => ['sometimes', 'date_format:Y-m-d'],
            'time' => ['sometimes', 'nullable', 'date_format:H:i'],
            'starred' => ['sometimes', 'boolean'],
            'note' => ['sometimes', 'nullable', 'string', 'max:2000'],
        ]);
        if (array_key_exists('text', $data)) {
            $item->text = trim($data['text']);
        }
        if (array_key_exists('done', $data)) {
            $item->done_at = $data['done'] ? ($item->done_at ?? now()) : null;
        }
        if (array_key_exists('time', $data)) {
            $item->time = $data['time'] ?: null;
        }
        if (array_key_exists('starred', $data)) {
            $item->starred = $data['starred'];
        }
        if (array_key_exists('note', $data)) {
            $item->note = trim((string) $data['note']) ?: null;
        }
        if (array_key_exists('day', $data) && $data['day'] !== $item->day->toDateString()) {
            $item->day = $data['day'];
            $item->position = $this->nextPosition($item->user_id, $data['day']);
        }
        $item->save();

        return response()->json(['data' => $item->toApi()]);
    }

    /** The user's own order of a day (drag and drop): the ids in their new order */
    public function reorder(Request $request): JsonResponse
    {
        $data = $request->validate([
            'day' => ['required', 'date_format:Y-m-d'],
            'ids' => ['required', 'array', 'max:500'],
            'ids.*' => ['integer'],
        ]);
        $userId = (int) $request->user()->id;
        DB::transaction(function () use ($data, $userId): void {
            foreach (array_values($data['ids']) as $i => $id) {
                MyListItem::query()->whereKey($id)->where('user_id', $userId)->where('day', $data['day'])->update(['position' => $i + 1]);
            }
        });

        return response()->json(['message' => 'Saved']);
    }

    public function destroy(Request $request, MyListItem $item): JsonResponse
    {
        $this->own($request, $item);
        $item->delete();

        return response()->json(['message' => 'Removed']);
    }

    private function ordered(Builder $query): Builder
    {
        return $query->orderByRaw('done_at is not null')->orderByDesc('starred')->orderByRaw('time is null')->orderBy('time')->orderBy('position')->orderBy('id');
    }

    private function nextPosition(int $userId, string $day): int
    {
        return (int) MyListItem::query()->where('user_id', $userId)->where('day', $day)->max('position') + 1;
    }

    /** Unticked items of past days move to today, after today's own items */
    private function carryOver(int $userId, string $today): void
    {
        $old = MyListItem::query()->where('user_id', $userId)->where('day', '<', $today)->whereNull('done_at')->orderBy('day')->orderBy('position')->get();
        if ($old->isEmpty()) {
            return;
        }
        DB::transaction(function () use ($old, $userId, $today): void {
            $position = (int) MyListItem::query()->where('user_id', $userId)->where('day', $today)->max('position');
            foreach ($old as $item) {
                $item->update(['from_day' => $item->from_day ?? $item->day, 'day' => $today, 'position' => ++$position]);
            }
        });
    }

    private function own(Request $request, MyListItem $item): void
    {
        abort_unless($item->user_id === (int) $request->user()->id, 404);
    }
}
