<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Money given to a user ahead of salary; taken back month by month through SalaryDeduction */
class SalaryAdvance extends Model
{
    protected $fillable = ['user_id', 'date', 'amount', 'note', 'created_by'];

    protected $casts = ['user_id' => 'integer', 'date' => 'date:Y-m-d', 'amount' => 'float'];

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
