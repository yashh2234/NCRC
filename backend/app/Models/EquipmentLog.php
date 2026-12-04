<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class EquipmentLog extends Model
{
    protected $fillable = [
        'equipment_id', 'log_date', 'start_time', 'end_time', 'used_by', 'used_by_name', 'uid_no', 'test_name',
        'condition_before', 'condition_after', 'remarks', 'created_by',
    ];

    protected $casts = ['log_date' => 'date:Y-m-d'];

    public function equipment(): BelongsTo
    {
        return $this->belongsTo(Equipment::class);
    }
}
