<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use LogicException;

/** A new fixed CTC from a month on (super admin only). Kept for good: never changed or removed. */
class SalaryCtcChange extends Model
{
    protected $fillable = ['user_id', 'ctc', 'from_month', 'note', 'created_by'];

    protected $casts = ['user_id' => 'integer', 'ctc' => 'float'];

    protected static function booted(): void
    {
        static::updating(fn () => throw new LogicException('A CTC change is kept as it is.'));
        static::deleting(fn () => throw new LogicException('A CTC change is kept as it is.'));
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
