<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Urgent work from home for one day, asked at check in and decided by a full admin */
class WfhRequest extends Model
{
    protected $fillable = ['user_id', 'date', 'reason', 'lat', 'lng', 'accuracy', 'status', 'decided_by', 'decided_at', 'remark'];

    protected $casts = ['date' => 'date:Y-m-d', 'decided_at' => 'datetime', 'lat' => 'float', 'lng' => 'float', 'accuracy' => 'integer', 'user_id' => 'integer'];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function decider(): BelongsTo
    {
        return $this->belongsTo(User::class, 'decided_by');
    }

    public function toApi(): array
    {
        return [
            'id' => $this->id,
            'user_id' => $this->user_id,
            'name' => $this->user?->name,
            'date' => $this->date->toDateString(),
            'reason' => $this->reason,
            'status' => $this->status,
            'remark' => $this->remark,
            'decided_by' => $this->decider?->name,
            'decided_at' => $this->decided_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
            'lat' => $this->lat,
            'lng' => $this->lng,
        ];
    }
}
