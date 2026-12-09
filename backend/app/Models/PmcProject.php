<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** PMC: a project Namotech manages for a client (header of its Daily Progress Reports, team, work packages) */
class PmcProject extends Model
{
    protected $fillable = [
        'short_name', 'project', 'client_name', 'pmc_name', 'start_date', 'site_hours', 'agreement_ref',
        'project_manager_id', 'site_engineer_id', 'senior_pm_id', 'client_rep', 'work_packages', 'is_active', 'created_by',
    ];

    protected $casts = [
        'start_date' => 'date',
        'work_packages' => 'array',
        'is_active' => 'boolean',
    ];

    /** @param array<int, string> $names user id => name */
    public function toApi(array $names = []): array
    {
        $name = fn ($id) => $id ? ($names[$id] ?? '') : '';

        return [
            'id' => $this->id,
            'short_name' => $this->short_name ?? '',
            'project' => $this->project ?? '',
            'client_name' => $this->client_name ?? '',
            'pmc_name' => $this->pmc_name ?? '',
            'start_date' => $this->start_date?->format('Y-m-d') ?? '',
            'site_hours' => $this->site_hours ?? '',
            'agreement_ref' => $this->agreement_ref ?? '',
            'project_manager_id' => $this->project_manager_id,
            'site_engineer_id' => $this->site_engineer_id,
            'senior_pm_id' => $this->senior_pm_id,
            'project_manager' => $name($this->project_manager_id),
            'site_engineer' => $name($this->site_engineer_id),
            'senior_pm' => $name($this->senior_pm_id),
            'client_rep' => $this->client_rep ?? '',
            'work_packages' => array_values(array_filter((array) ($this->work_packages ?? []), 'is_string')),
            'is_active' => (bool) $this->is_active,
        ];
    }
}
