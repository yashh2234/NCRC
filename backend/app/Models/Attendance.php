<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One spell of work: check in to check out */
class Attendance extends Model
{
    protected $hidden = ['in_selfie', 'out_selfie'];

    protected $table = 'attendances';

    protected $fillable = ['user_id', 'date', 'check_in_at', 'check_out_at', 'in_lat', 'in_lng', 'in_accuracy', 'in_ip', 'in_note', 'out_lat', 'out_lng', 'out_accuracy', 'out_ip', 'out_note', 'auto_closed', 'out_entered', 'correction_id', 'in_selfie', 'out_selfie', 'approval', 'approved_by', 'approved_at', 'approval_remark', 'no_timing'];

    protected $casts = ['date' => 'date:Y-m-d', 'check_in_at' => 'datetime', 'check_out_at' => 'datetime', 'in_lat' => 'float', 'in_lng' => 'float', 'out_lat' => 'float', 'out_lng' => 'float', 'auto_closed' => 'boolean', 'out_entered' => 'boolean', 'approved_at' => 'datetime', 'no_timing' => 'boolean'];

    /** Job role PMC when checking in: a full paid day whatever the time. Stays so if the job role changes later */
    protected static function booted(): void
    {
        static::creating(function (Attendance $a): void {
            $a->no_timing ??= (bool) User::query()->find($a->user_id)?->isPmc();
        });
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
