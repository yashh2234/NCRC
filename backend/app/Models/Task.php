<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Work one user gives another: with a remark, files, a priority and a date to finish by */
class Task extends Model
{
    public const PRIORITIES = ['low', 'normal', 'high', 'urgent'];

    public const STATUSES = ['open', 'in_progress', 'done', 'cancelled'];

    protected $fillable = ['title', 'details', 'priority', 'due_at', 'due_warned_at', 'overdue_sent_at', 'status', 'created_by', 'assigned_to', 'repeat_id', 'inquiry_id', 'involved', 'assignees', 'done_at'];

    protected $casts = ['due_at' => 'datetime', 'done_at' => 'datetime', 'involved' => 'array', 'assignees' => 'array', 'created_by' => 'integer', 'assigned_to' => 'integer'];

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_to');
    }

    public function events(): HasMany
    {
        return $this->hasMany(TaskEvent::class)->orderBy('created_at')->orderBy('id');
    }

    public function files(): HasMany
    {
        return $this->hasMany(TaskFile::class)->orderBy('id');
    }

    public function canSee(User $user): bool
    {
        return $user->isFullAdmin() || in_array($user->id, array_map('intval', $this->involved ?? []), true);
    }

    /** The one who gave it, and admins, change its title, remark, priority and date, or delete it */
    public function canManage(User $user): bool
    {
        return $user->isFullAdmin() || $this->created_by === $user->id;
    }

    /** The people doing it: several when given or handed over to more than one, else the one in assigned_to */
    public function doerIds(): array
    {
        $ids = array_map('intval', $this->assignees ?? []);

        return $ids ?: ($this->assigned_to ? [(int) $this->assigned_to] : []);
    }

    public function isDoer(User $user): bool
    {
        return in_array((int) $user->id, $this->doerIds(), true);
    }

    /** Tasks this user is doing (alone or with others) */
    public function scopeDoneBy(\Illuminate\Database\Eloquent\Builder $query, int $userId): \Illuminate\Database\Eloquent\Builder
    {
        return $query->where(fn ($q) => $q->where('assigned_to', $userId)->orWhereJsonContains('assignees', $userId));
    }

    public function isOpen(): bool
    {
        return in_array($this->status, ['open', 'in_progress'], true);
    }
}
