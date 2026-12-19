<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** A ready-made reply of one user */
class MailText extends Model
{
    public const MAX_PER_USER = 100;

    protected $fillable = ['user_id', 'name', 'html'];

    protected $casts = ['user_id' => 'integer'];
}
