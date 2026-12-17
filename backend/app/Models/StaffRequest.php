<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A request someone raises to the manager or to whoever handles it */
class StaffRequest extends Model
{
    /** Keep in sync with REQUEST_CATEGORIES in frontend/src/lib/requests.ts */
    public const CATEGORIES = ['item' => 'Item / material', 'purchase' => 'Purchase', 'advance' => 'Salary advance / money', 'it' => 'Computer / IT', 'travel' => 'Travel / vehicle', 'document' => 'Document / letter', 'other' => 'Other'];

    public const STATUSES = ['pending', 'approved', 'rejected', 'done', 'cancelled'];

    protected $fillable = ['request_no', 'category', 'title', 'details', 'amount', 'needed_by', 'priority', 'raised_by', 'assigned_to', 'status', 'reply', 'decided_by', 'decided_at', 'attachments', 'history'];

    protected $casts = ['amount' => 'decimal:2', 'needed_by' => 'date:Y-m-d', 'decided_at' => 'datetime', 'attachments' => 'array', 'history' => 'array', 'raised_by' => 'integer', 'assigned_to' => 'integer'];

    public function raiser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'raised_by');
    }

    public function handler(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_to');
    }

    public function canSee(User $user): bool
    {
        return $user->isFullAdmin() || in_array((int) $user->id, [$this->raised_by, $this->assigned_to], true);
    }

    /** The one it is with (or an admin) approves, rejects or marks it done */
    public function canDecide(User $user): bool
    {
        return $user->isFullAdmin() || (int) $user->id === $this->assigned_to;
    }

    public static function nextNumber(): string
    {
        $prefix = 'REQ/'.now()->format('Y').'/';
        $last = self::query()->where('request_no', 'like', $prefix.'%')->orderByDesc('id')->value('request_no');

        return $prefix.str_pad((string) ((int) substr((string) $last, strlen($prefix)) + 1), 4, '0', STR_PAD_LEFT);
    }
}
