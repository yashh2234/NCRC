<?php

namespace App\Models\Concerns;

use Illuminate\Support\Str;

/**
 * Secret key of a PMC report's public link (QR code on the print → reports.namotech.in/{d|w|v|s}/{token}).
 * Made when the report is saved as approved (final for a site visit); random, so one link cannot be guessed from another.
 * The model says when it is public with isPublic().
 */
trait HasPublicToken
{
    public static function bootHasPublicToken(): void
    {
        static::saving(function ($model): void {
            if ($model->isPublic() && ! $model->public_token) {
                $model->public_token = static::newPublicToken();
            }
        });
    }

    public static function newPublicToken(): string
    {
        do {
            $token = Str::random(20);
        } while (static::query()->where('public_token', $token)->exists());

        return $token;
    }

    /** The token, only while the report is public (what the print's QR needs) */
    public function publicTokenForApi(): ?string
    {
        return $this->isPublic() ? $this->public_token : null;
    }
}
