<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class EquipmentCalibration extends Model
{
    protected $fillable = [
        'equipment_id', 'kind', 'done_on', 'next_due_on', 'agency', 'certificate_no', 'result', 'cost', 'remarks', 'created_by',
    ];

    protected $casts = ['done_on' => 'date:Y-m-d', 'next_due_on' => 'date:Y-m-d', 'cost' => 'float'];

    public function equipment(): BelongsTo
    {
        return $this->belongsTo(Equipment::class);
    }
}
