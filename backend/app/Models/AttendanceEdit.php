<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One change made to someone's attendance by an admin or attendance approver (kept for good) */
class AttendanceEdit extends Model
{
    public const UPDATED_AT = null;

    protected $fillable = ['user_id', 'date', 'kind', 'before', 'after', 'reason', 'created_by'];

    protected $casts = ['user_id' => 'integer', 'date' => 'date:Y-m-d'];

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
