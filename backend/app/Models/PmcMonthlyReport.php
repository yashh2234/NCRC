<?php

namespace App\Models;

use App\Models\Concerns\HasPublicToken;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/**
 * PMC: one Monthly Progress Report (format Monthly_Progress_Report Rev 1). A PMC month is 4 report weeks: month 1 =
 * weeks 1–4 from the project's start date (28 days), month 2 = weeks 5–8 … Filled from that period's DPRs, weekly
 * reports, project schedule, pour cards and last month's report (PmcMonthlyFill); checked like the weekly reports.
 */
class PmcMonthlyReport extends Model
{
    use HasPublicToken;

    public const STATUSES = ['draft', 'submitted', 'approved', 'returned'];

    /** Days in a PMC month (4 report weeks) */
    public const DAYS = 28;

    protected $fillable = [
        'project_id', 'report_no', 'month_no', 'period_start', 'period_end', 'status', 'return_reason', 'submitted_by', 'submitted_at',
        'approved_by', 'approved_at', 'data', 'created_by', 'updated_by',
    ];

    protected $casts = [
        'month_no' => 'integer',
        'period_start' => 'date',
        'period_end' => 'date',
        'submitted_at' => 'datetime',
        'approved_at' => 'datetime',
        'data' => 'array',
    ];

    public function project()
    {
        return $this->belongsTo(PmcProject::class, 'project_id');
    }

    /** The PMC month that has this date (1 = the first 28 days from the start date); null without a start date or before it */
    public static function monthNoFor(?PmcProject $project, \DateTimeInterface|string $date): ?int
    {
        $start = $project?->start_date?->copy()->startOfDay();
        if (! $start) {
            return null;
        }
        $diff = (int) $start->diffInDays(Carbon::parse($date)->startOfDay(), false);

        return $diff < 0 ? null : intdiv($diff, self::DAYS) + 1;
    }

    /** First and last day of a PMC month @return array{0: Carbon, 1: Carbon} */
    public static function periodOf(PmcProject $project, int $monthNo): array
    {
        $start = $project->start_date->copy()->startOfDay()->addDays(($monthNo - 1) * self::DAYS);

        return [$start, $start->copy()->addDays(self::DAYS - 1)];
    }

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
            'month_no' => (int) $this->month_no,
            'period_start' => $this->period_start?->format('Y-m-d') ?? '',
            'period_end' => $this->period_end?->format('Y-m-d') ?? '',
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
