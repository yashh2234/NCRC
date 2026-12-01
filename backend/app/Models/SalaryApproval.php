<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A month's salary sheet: approved (locked, the sheet kept as approved) or sent back for change with a reason */
class SalaryApproval extends Model
{
    protected $fillable = ['month', 'status', 'sheet', 'note', 'decided_by', 'decided_at'];

    protected $casts = ['sheet' => 'array', 'decided_at' => 'datetime'];

    public function decider(): BelongsTo
    {
        return $this->belongsTo(User::class, 'decided_by');
    }


    /** Aborts when a change would touch a month whose salary is approved */
    public static function ensureOpen(string $fromMonth, ?string $toMonth = null): void
    {
        $approved = self::query()->where('status', 'approved')->whereBetween('month', [$fromMonth, $toMonth ?? $fromMonth])->orderBy('month')->value('month');
        if ($approved === null) {
            return;
        }
        abort(422, 'The salary of '.\Illuminate\Support\Carbon::parse($approved.'-01')->format('F Y').' is approved. Send it back for change on the Salary Sheet first.');
    }
}
