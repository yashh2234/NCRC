<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** One line of a user's own daily checklist. Only that user sees it. */
class MyListItem extends Model
{
    protected $fillable = ['user_id', 'day', 'text', 'time', 'starred', 'note', 'position', 'done_at', 'from_day'];

    protected $casts = [
        'user_id' => 'integer',
        'position' => 'integer',
        'starred' => 'boolean',
        'day' => 'date',
        'from_day' => 'date',
        'done_at' => 'datetime',
    ];

    public function toApi(): array
    {
        return [
            'id' => $this->id,
            'day' => $this->day->toDateString(),
            'text' => $this->text,
            'time' => $this->time,
            'starred' => (bool) $this->starred,
            'note' => $this->note ?? '',
            'done' => $this->done_at !== null,
            'fromDay' => $this->from_day?->toDateString(),
        ];
    }
}
