<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** One entry of a task's timeline. type: created | update | status | handover | edited */
class TaskEvent extends Model
{
    public $timestamps = false;

    protected $fillable = ['task_id', 'user_id', 'type', 'body', 'data', 'created_at'];

    protected $casts = ['data' => 'array', 'created_at' => 'datetime'];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function files(): HasMany
    {
        return $this->hasMany(TaskFile::class, 'event_id');
    }
}
