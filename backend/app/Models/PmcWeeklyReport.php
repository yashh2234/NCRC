<?php

namespace App\Models;

use App\Models\Concerns\HasPublicToken;
use Illuminate\Support\Carbon;
use Illuminate\Database\Eloquent\Model;

/**
 * PMC: one Weekly Progress Report (Monday to Sunday), filled from that week's approved DPRs and checked like them.
 * The sheet's boxes and tables live in `data`; its photos are the DPRs' own (file and DPR id).
 */
class PmcWeeklyReport extends Model
{
    use HasPublicToken;

    public const STATUSES = ['draft', 'submitted', 'approved', 'returned'];

    protected $fillable = [
        'project_id', 'report_no', 'week_start', 'status', 'return_reason', 'submitted_by', 'submitted_at',
        'approved_by', 'approved_at', 'data', 'created_by', 'updated_by',
    ];

    protected $casts = [
        'week_start' => 'date',
        'submitted_at' => 'datetime',
        'approved_at' => 'datetime',
        'data' => 'array',
    ];

    public function project()
    {
        return $this->belongsTo(PmcProject::class, 'project_id');
    }

    /**
     * The first day of the report week that has this date: weeks run from the project's start date (start date, +7, +14 …);
     * a project without a start date has Monday to Sunday weeks
     */
    public static function weekStartFor(?PmcProject $project, \DateTimeInterface|string $date): Carbon
    {
        $day = Carbon::parse($date)->startOfDay();
        $start = $project?->start_date?->copy()->startOfDay();
        if (! $start) {
            return $day->startOfWeek();
        }
        $diff = (int) $start->diffInDays($day, false);

        return $start->addDays((int) floor($diff / 7) * 7);
    }

    /** Week No. typed on the report, else from the project's commencement (the week starting on the start date is week 1) */
    public function weekNo(): ?int
    {
        $typed = trim((string) ((is_array($this->data) ? $this->data : [])['week_no'] ?? ''));
        if (preg_match('/^\d{1,4}$/', $typed)) {
            return (int) $typed;
        }
        $start = $this->project?->start_date;
        if (! $start || ! $this->week_start) {
            return null;
        }
        $diff = (int) $start->copy()->startOfDay()->diffInDays($this->week_start->copy()->startOfDay(), false);

        return (int) floor($diff / 7) + 1;
    }

    /** The DPRs whose photos the report uses: [dpr id => [file, …]] */
    public function photoRefs(): array
    {
        $out = [];
        foreach ((array) ((is_array($this->data) ? $this->data : [])['photos'] ?? []) as $p) {
            if (is_array($p) && is_string($p['file'] ?? null) && $p['file'] !== '' && (int) ($p['report_id'] ?? 0) > 0) {
                $out[(int) $p['report_id']][] = $p['file'];
            }
        }

        return $out;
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
            'week_start' => $this->week_start?->format('Y-m-d') ?? '',
            'week_end' => $this->week_start?->copy()->addDays(6)->format('Y-m-d') ?? '',
            'week_no' => $this->weekNo(),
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
