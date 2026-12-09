<?php

namespace App\Models;

use Laravel\Sanctum\PersonalAccessToken as SanctumToken;

/**
 * Sanctum saves "last used" on the token with every request: a database write each time, for every user. Nothing here
 * reads it closer than that, so it is saved at most every 10 minutes (the hosting allows few processes at once).
 */
class PersonalAccessToken extends SanctumToken
{
    protected $table = 'personal_access_tokens';

    private const EVERY_SECONDS = 600;

    public function save(array $options = []): bool
    {
        $dirty = array_keys($this->getDirty());
        if ($this->exists && $dirty === ['last_used_at']) {
            $before = $this->getOriginal('last_used_at');
            if ($before !== null && now()->diffInSeconds($before, true) < self::EVERY_SECONDS) {
                $this->syncOriginalAttribute('last_used_at');

                return true;
            }
        }

        return parent::save($options);
    }
}
