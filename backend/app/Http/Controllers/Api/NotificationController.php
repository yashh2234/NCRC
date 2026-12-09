<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Notification;
use App\Services\NotificationSort;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $rows = Notification::query()
            ->where('user_id', $user->id)
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(150)
            ->get();
        $notifications = $rows->map(fn (Notification $n): array => [
            'id' => $n->id,
            'type' => $n->type,
            'title' => $n->title,
            'message' => $n->message,
            'data' => $n->data,
            'read' => $n->read_at !== null,
            'created_at' => optional($n->created_at)->format('d M Y H:i'),
            'time_ago' => $n->created_at?->diffForHumans(),
            // The bell's tab, and whether its sender / kind can be marked as spam
            'category' => NotificationSort::category($n, $user),
            'can_mark' => NotificationSort::key($n) !== null,
        ]);

        return response()->json([
            'data' => $notifications,
            'unread_by_category' => $notifications->where('read', false)->countBy('category'),
        ]);
    }

    /** The bell in one request: the list and the unread count (the page used to ask twice every minute) */
    public function feed(Request $request): JsonResponse
    {
        $list = $this->index($request)->getData(true);
        $list['count'] = $this->unreadCount($request)->getData(true)['count'];
        $list['stamp'] = self::stamp($request->user()->id);

        return response()->json($list);
    }

    /**
     * The open pages ask this every minute instead of the whole feed: two small counts. When the stamp differs from the
     * one that came with their feed (a new notification, or one read on another device) they ask for the feed again.
     */
    public function state(Request $request): JsonResponse
    {
        return response()->json(['stamp' => self::stamp($request->user()->id)]);
    }

    private static function stamp(int $userId): string
    {
        $mine = Notification::query()->where('user_id', $userId);

        return (int) (clone $mine)->max('id').'-'.(clone $mine)->whereNull('read_at')->count();
    }

    /** Unread, without spam (it does not ring the bell) */
    public function unreadCount(Request $request): JsonResponse
    {
        $user = $request->user();
        $count = Notification::query()
            ->where('user_id', $user->id)
            ->unread()
            ->latest('id')
            ->limit(1000)
            ->get()
            ->reject(fn (Notification $n) => NotificationSort::isSpam($n, $user))
            ->count();

        return response()->json(['count' => $count]);
    }

    public function markRead(Request $request, Notification $notification): JsonResponse
    {
        abort_unless($notification->user_id === $request->user()->id, 403);

        $notification->update(['read_at' => now()]);

        return response()->json(['message' => 'Marked as read']);
    }

    /** All read, or only one tab of the bell (category) */
    public function markAllRead(Request $request): JsonResponse
    {
        $user = $request->user();
        $category = $request->input('category');
        $query = Notification::query()
            ->where('user_id', $user->id)
            ->when($request->input('type'), fn ($q, $type) => $q->where('type', (string) $type))
            ->unread();
        if (in_array($category, NotificationSort::CATEGORIES, true)) {
            $ids = $query->get()->filter(fn (Notification $n) => NotificationSort::category($n, $user) === $category)->pluck('id');
            Notification::query()->whereIn('id', $ids)->update(['read_at' => now()]);
        } else {
            $query->update(['read_at' => now()]);
        }

        return response()->json(['message' => 'All marked as read']);
    }

    /** Sends this sender / kind to Spam from now on (it is also marked read), or brings it back */
    public function spam(Request $request, Notification $notification): JsonResponse
    {
        $user = $request->user();
        abort_unless($notification->user_id === $user->id, 403);
        $spam = $request->boolean('spam');
        $key = NotificationSort::mark($notification, $user, $spam);
        if ($spam) {
            // Everything unread from the same sender / kind is read now
            Notification::query()->where('user_id', $user->id)->unread()->latest('id')->limit(1000)->get()
                ->filter(fn (Notification $n) => NotificationSort::key($n) === $key)
                ->each(fn (Notification $n) => $n->update(['read_at' => now()]));
        }
        $what = str_starts_with($key, 'mail:') ? 'Mail from '.substr($key, 5) : 'These notifications';

        return response()->json(['message' => $spam ? "{$what} will go to Spam." : "{$what} will no longer go to Spam."]);
    }

    public static function create(
        int $userId,
        string $type,
        string $title,
        ?string $message = null,
        ?array $data = null,
    ): void {
        Notification::query()->create([
            'user_id' => $userId,
            'type' => $type,
            'title' => $title,
            'message' => $message,
            'data' => $data ? json_encode($data) : null,
            'created_at' => now(),
        ]);
    }
}
