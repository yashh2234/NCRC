<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use LogicException;

/** The fixed monthly CTC of a user. Locked: it is only ever inserted (by `php artisan salary:import`). */
class SalaryStructure extends Model
{
    protected $fillable = ['user_id', 'ctc', 'basic_pct', 'hra_pct', 'variable_pct', 'designation'];

    protected $casts = ['user_id' => 'integer', 'ctc' => 'float', 'basic_pct' => 'float', 'hra_pct' => 'float', 'variable_pct' => 'float'];

    protected static function booted(): void
    {
        static::updating(fn () => throw new LogicException('The fixed CTC is locked and cannot be changed.'));
        static::deleting(fn () => throw new LogicException('The fixed CTC is locked and cannot be removed.'));
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
