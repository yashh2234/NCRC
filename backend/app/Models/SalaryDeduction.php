<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** The advance taken back from one month's salary */
class SalaryDeduction extends Model
{
    protected $fillable = ['user_id', 'month', 'amount', 'created_by'];

    protected $casts = ['user_id' => 'integer', 'amount' => 'float'];
}
