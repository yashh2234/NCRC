<?php

namespace App\Models;

use App\Models\Concerns\HasPublicToken;
use App\Models\Concerns\RecordsTimeline;
use Illuminate\Database\Eloquent\Model;

/** PMC: one Daily Progress Report (format NCS/PMC/F-01). The sheet's boxes and tables live in `data`. */
class PmcReport extends Model
{
    use RecordsTimeline, HasPublicToken;

    public const STATUSES = ['draft', 'submitted', 'approved', 'returned'];

    protected $fillable = [
        'project_id', 'report_no', 'report_date', 'status', 'return_reason', 'submitted_by', 'submitted_at',
        'approved_by', 'approved_at', 'data', 'created_by', 'updated_by',
    ];

    protected $casts = [
        'report_date' => 'date',
        'submitted_at' => 'datetime',
        'approved_at' => 'datetime',
        'data' => 'array',
    ];

    public function project()
    {
        return $this->belongsTo(PmcProject::class, 'project_id');
    }

    /** Every photo file the report uses */
    public function files(): array
    {
        $names = [];
        foreach ((array) ((is_array($this->data) ? $this->data : [])['photos'] ?? []) as $p) {
            if (is_array($p) && is_string($p['file'] ?? null) && $p['file'] !== '') {
                $names[] = $p['file'];
            }
        }

        return array_values(array_unique($names));
    }

    /** Day No. typed on the DPR, else from the project's commencement (the start date is day 1) */
    public function dayNo(): ?int
    {
        $typed = trim((string) ((is_array($this->data) ? $this->data : [])['day_no'] ?? ''));
        if (preg_match('/^\d{1,5}$/', $typed)) {
            return (int) $typed;
        }
        $start = $this->project?->start_date;
        if (! $start || ! $this->report_date) {
            return null;
        }

        return (int) $start->copy()->startOfDay()->diffInDays($this->report_date->copy()->startOfDay(), false) + 1;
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
            'report_date' => $this->report_date?->format('Y-m-d') ?? '',
            'day_no' => $this->dayNo(),
            'status' => in_array($this->status, self::STATUSES, true) ? $this->status : 'draft',
            'return_reason' => $this->return_reason ?? '',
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
