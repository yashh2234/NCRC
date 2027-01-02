<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** An instrument of the lab: the equipment register, its log sheet and calibration history */
class Equipment extends Model
{
    protected $table = 'equipment';

    public const STATUSES = ['working', 'under_repair', 'out_of_service'];

    protected $fillable = [
        'code', 'name', 'qty', 'agency_name', 'mobile_no', 'out_date', 'in_date', 'make', 'model', 'serial_no', 'range_capacity', 'least_count', 'location', 'purchase_date',
        'calibration_agency', 'certificate_no', 'last_calibration_date', 'calibration_due_date', 'calibration_frequency_months',
        'status', 'remarks', 'due_reminded_on', 'created_by',
    ];

    protected $casts = [
        'purchase_date' => 'date:Y-m-d',
        'last_calibration_date' => 'date:Y-m-d',
        'calibration_due_date' => 'date:Y-m-d',
        'due_reminded_on' => 'date:Y-m-d',
        'calibration_frequency_months' => 'integer',
        'qty' => 'integer',
        'out_date' => 'date:Y-m-d',
        'in_date' => 'date:Y-m-d',
    ];

    public function logs(): HasMany
    {
        return $this->hasMany(EquipmentLog::class);
    }

    public function calibrations(): HasMany
    {
        return $this->hasMany(EquipmentCalibration::class);
    }
}
