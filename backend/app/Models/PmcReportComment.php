<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** A comment under an approved DPR: the client asks, the project's team answers (client portal) */
class PmcReportComment extends Model
{
    public const UPDATED_AT = null;

    protected $fillable = ['report_id', 'user_id', 'body', 'created_at'];

    protected $casts = ['created_at' => 'datetime'];

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function toApi(): array
    {
        return [
            'id' => $this->id,
            'body' => $this->body,
            'user_id' => $this->user_id,
            'name' => $this->user?->name ?? '',
            /** Written by a client login (else by the team) */
            'client' => (bool) $this->user?->isClient(),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
