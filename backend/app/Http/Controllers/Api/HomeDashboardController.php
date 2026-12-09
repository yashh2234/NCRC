<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\HomeDashboard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

/** The home dashboard of the signed-in user: their cards with data, and their chosen order */
class HomeDashboardController extends Controller
{
    /** About 70 queries: kept 2 minutes per user and range (the hosting allows few processes at once); Refresh sends fresh=1 */
    public function show(Request $request, HomeDashboard $dashboard): JsonResponse
    {
        $user = $request->user();
        $key = self::cacheKey($user->id, $request);
        if (! $request->boolean('fresh') && is_array($cached = Cache::get($key))) {
            return response()->json(['data' => $cached]);
        }
        $data = json_decode(json_encode($dashboard->build($user, $request)), true);
        Cache::put($key, $data, 120);

        return response()->json(['data' => $data]);
    }

    private static function cacheKey(int $userId, Request $request): string
    {
        $query = $request->only(['period', 'compare', 'from', 'to']);
        ksort($query);

        return 'home_dashboard:'.$userId.':'.md5(json_encode($query)).':'.(int) Cache::get('home_dashboard_v:'.$userId, 0);
    }

    /** cards: the keys in order (on, top to bottom); null = back to all cards the user can see */
    public function saveLayout(Request $request, HomeDashboard $dashboard): JsonResponse
    {
        $values = $request->validate([
            'cards' => ['present', 'nullable', 'array', 'max:30'],
            'cards.*' => ['string', 'distinct', 'in:'.implode(',', array_keys(HomeDashboard::CARDS))],
        ]);
        $user = $request->user();
        $prefs = $user->app_prefs ?? [];
        if ($values['cards'] === null) {
            unset($prefs['dashboard'], $prefs['dashboard_seen']);
        } else {
            $prefs['dashboard'] = array_values(array_intersect($values['cards'], $dashboard->available($user)));
            // The cards the user could pick when saving: a card added later shows up for them
            $prefs['dashboard_seen'] = $dashboard->available($user);
        }
        $user->forceFill(['app_prefs' => $prefs])->save();
        // Other ranges kept for this user were built with the old cards
        Cache::forever('home_dashboard_v:'.$user->id, (int) Cache::get('home_dashboard_v:'.$user->id, 0) + 1);

        return response()->json(['data' => $dashboard->build($user->fresh(), $request)]);
    }
}
