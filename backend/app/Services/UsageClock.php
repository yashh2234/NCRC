<?php

namespace App\Services;

use App\Models\LoginSession;
use App\Models\User;

/** "Online" and "last seen" from the pings of the browser; no time is counted. */
class UsageClock
{
    public function ping(User $user, ?int $tokenId): void
    {
        $now = now();
        $user->forceFill(['last_activity_at' => $now])->saveQuietly();
        if ($tokenId) {
            LoginSession::query()->where('personal_access_token_id', $tokenId)->update(['last_seen_at' => $now]);
        }
    }
}
