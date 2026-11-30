<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** A document attached to a task; kept private and given only to those who see the task */
class TaskFile extends Model
{
    public $timestamps = false;

    protected $fillable = ['task_id', 'event_id', 'name', 'path', 'mime', 'size', 'uploaded_by', 'created_at'];

    protected $casts = ['size' => 'integer', 'created_at' => 'datetime'];
}
