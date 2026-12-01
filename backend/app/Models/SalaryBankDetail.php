<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Where a user's salary is sent */
class SalaryBankDetail extends Model
{
    protected $fillable = ['user_id', 'account_no', 'ifsc', 'bank_name'];

    protected $casts = ['user_id' => 'integer'];
}
