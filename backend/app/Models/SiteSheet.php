<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Reports → Site Data: a filled Rebound Hammer or UPV site data sheet */
class SiteSheet extends Model
{
    public const KINDS = ['rebound', 'upv'];

    protected $fillable = [
        'kind', 'job_no', 'location', 'gps', 'site_date', 'office_date', 'grade', 'rows', 'tested_by', 'verified_by', 'created_by', 'updated_by',
    ];

    protected $casts = [
        'rows' => 'array',
        'site_date' => 'date:Y-m-d',
        'office_date' => 'date:Y-m-d',
    ];

    public function toApi(array $names = []): array
    {
        return [
            'id' => $this->id,
            'kind' => $this->kind,
            'job_no' => (string) $this->job_no,
            'location' => (string) $this->location,
            'gps' => (string) $this->gps,
            'site_date' => $this->site_date?->format('Y-m-d') ?? '',
            'office_date' => $this->office_date?->format('Y-m-d') ?? '',
            'grade' => $this->grade ?: 'gt25',
            'rows' => $this->rows ?? [],
            'tested_by' => (string) $this->tested_by,
            'verified_by' => (string) $this->verified_by,
            'created_by' => $this->created_by,
            'created_by_name' => $names[$this->created_by] ?? null,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
