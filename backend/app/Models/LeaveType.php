<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class LeaveType extends Model
{
    protected $table = 'leave_types';

    /** Codes the salary reads: their code cannot be changed on the Leave types page */
    public const FIXED = ['EL', 'HD', 'LWP', 'UL', 'OD'];

    /** Cannot be deleted: the salary counts these */
    public const KEEP = ['EL', 'HD', 'LWP', 'UL'];

    /** Unpaid leave (both spellings) */
    public const UNPAID = ['LWP', 'UL'];

    protected $fillable = ['name', 'code', 'color', 'yearly_days', 'monthly_days', 'granted', 'counts_present', 'active', 'sort_order'];

    protected $casts = ['yearly_days' => 'float', 'monthly_days' => 'float', 'granted' => 'boolean', 'counts_present' => 'boolean', 'active' => 'boolean'];
}
