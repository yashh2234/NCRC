<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/** A task an admin gives again and again (every working day, on weekdays, or on a date each month) */
class TaskRepeat extends Model
{
    public const FREQUENCIES = ['daily', 'weekly', 'monthly'];

    protected $fillable = ['title', 'details', 'priority', 'assigned_to', 'created_by', 'frequency', 'weekdays', 'month_day', 'due_time', 'starts_on', 'active', 'last_made_on'];

    protected $casts = [
        'weekdays' => 'array', 'month_day' => 'integer', 'active' => 'boolean', 'assigned_to' => 'integer', 'created_by' => 'integer',
        'starts_on' => 'date:Y-m-d', 'last_made_on' => 'date:Y-m-d',
    ];

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_to');
    }

    /** Does the repeat fall on this date? (Holidays and leave are checked by TaskRepeater) */
    public function fallsOn(string $date): bool
    {
        if ($date < $this->starts_on->toDateString()) {
            return false;
        }
        $day = Carbon::parse($date, 'UTC');

        return match ($this->frequency) {
            'daily' => true,
            'weekly' => in_array($day->dayOfWeek, array_map('intval', $this->weekdays ?? []), true),
            'monthly' => $day->day === min((int) $this->month_day, $day->daysInMonth),
            default => false,
        };
    }
}
