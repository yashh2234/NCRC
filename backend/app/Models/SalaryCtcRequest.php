<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A CTC set by an admin other than the super admin, waiting for the super admin's approval */
class SalaryCtcRequest extends Model
{
    protected $fillable = ['user_id', 'ctc', 'from_month', 'note', 'status', 'requested_by', 'decided_by', 'decided_at', 'remark'];

    protected $casts = ['user_id' => 'integer', 'ctc' => 'float', 'requested_by' => 'integer', 'decided_at' => 'datetime'];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function requester(): BelongsTo
    {
        return $this->belongsTo(User::class, 'requested_by');
    }

    public function decider(): BelongsTo
    {
        return $this->belongsTo(User::class, 'decided_by');
    }

    /** "₹25,000 a month from April 2027" / "₹25,000 a month (first CTC)" */
    public function describe(): string
    {
        return '₹'.number_format($this->ctc, 0).' a month '.($this->from_month
            ? 'from '.\Illuminate\Support\Carbon::parse($this->from_month.'-01')->format('F Y')
            : '(first CTC)');
    }
}
