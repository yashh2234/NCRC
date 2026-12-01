<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** A day's salary code set by hand, in place of what the app works out */
class AttendanceOverride extends Model
{
    protected $fillable = ['user_id', 'date', 'code', 'reason', 'created_by'];

    protected $casts = ['user_id' => 'integer', 'date' => 'date:Y-m-d'];
}
