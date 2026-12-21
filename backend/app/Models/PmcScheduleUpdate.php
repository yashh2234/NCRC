<?php

namespace App\Models;

use App\Models\Concerns\HasPublicToken;
use Illuminate\Database\Eloquent\Model;

/**
 * PMC Weekly Project Schedule: one weekly update (data date) of a project's schedule. `data` holds the activities
 * (groups and activities with baseline, forecast / actual dates, quantities), the constraints of the look-ahead and the
 * update log's reason / recovery plan. Planned % and Actual % (overall) are kept in columns for the S-curve and the log.
 */
class PmcScheduleUpdate extends Model
{
    use HasPublicToken;

    public const STATUSES = ['draft', 'submitted', 'approved', 'returned'];

    protected $fillable = [
        'project_id', 'report_no', 'data_date', 'status', 'return_reason', 'submitted_by', 'submitted_at',
        'approved_by', 'approved_at', 'planned_pct', 'actual_pct', 'data', 'created_by', 'updated_by',
    ];

    protected $casts = [
        'data_date' => 'date',
        'submitted_at' => 'datetime',
        'approved_at' => 'datetime',
        'data' => 'array',
    ];

    public function project()
    {
        return $this->belongsTo(PmcProject::class, 'project_id');
    }

    /** Open to its public link (QR on the print) */
    public function isPublic(): bool
    {
        return $this->status === 'approved';
    }

    /** @param array<int, string> $names user id => name */
    public function toApi(array $names = [], bool $full = true): array
    {
        $name = fn ($id) => $id ? ($names[$id] ?? '') : '';
        $row = [
            'id' => $this->id,
            'project_id' => $this->project_id,
            'report_no' => $this->report_no ?? '',
            'data_date' => $this->data_date?->format('Y-m-d') ?? '',
            'status' => in_array($this->status, self::STATUSES, true) ? $this->status : 'draft',
            'return_reason' => $this->return_reason ?? '',
            'planned_pct' => $this->planned_pct === null ? null : (float) $this->planned_pct,
            'actual_pct' => $this->actual_pct === null ? null : (float) $this->actual_pct,
            'submitted_by' => $this->submitted_by,
            'submitted_by_name' => $name($this->submitted_by),
            'submitted_at' => $this->submitted_at?->toIso8601String(),
            'approved_by_name' => $name($this->approved_by),
            'approved_at' => $this->approved_at?->toIso8601String(),
            'created_by' => $this->created_by,
            'created_by_name' => $name($this->created_by),
            'updated_at' => $this->updated_at?->toIso8601String(),
            'public_token' => $this->publicTokenForApi(),
        ];
        if ($full) {
            $row['data'] = is_array($this->data) ? $this->data : (object) [];
        }

        return $row;
    }
}
