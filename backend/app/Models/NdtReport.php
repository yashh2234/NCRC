<?php

namespace App\Models;

use App\Models\Concerns\RecordsTimeline;
use Illuminate\Database\Eloquent\Model;

/** Business → NDT Report: a short NDT report (RH + UPV) or a structural audit. Tables and texts live in `data`. */
class NdtReport extends Model
{
    use RecordsTimeline;

    protected $fillable = [
        'kind', 'report_no', 'report_date', 'client_id', 'client_name', 'site_location', 'structure_details', 'work_order',
        'data', 'created_by', 'updated_by',
    ];

    protected $casts = [
        'report_date' => 'date',
        'data' => 'array',
    ];

    /** Every photo / site plan file the report uses */
    public function files(): array
    {
        $data = is_array($this->data) ? $this->data : [];
        $names = [];
        foreach (['photos', 'site_plans'] as $list) {
            foreach ((array) ($data[$list] ?? []) as $p) {
                if (is_array($p) && is_string($p['file'] ?? null)) {
                    $names[] = $p['file'];
                }
            }
        }

        return array_values(array_unique($names));
    }

    public function toApi(bool $full = true): array
    {
        $row = [
            'id' => $this->id,
            'kind' => $this->kind === 'audit' ? 'audit' : 'short',
            'report_no' => $this->report_no ?? '',
            'report_date' => $this->report_date?->format('Y-m-d') ?? '',
            'client_id' => $this->client_id,
            'client_name' => $this->client_name ?? '',
            'site_location' => $this->site_location ?? '',
            'structure_details' => $this->structure_details ?? '',
            'work_order' => $this->work_order ?? '',
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
        if ($full) {
            $row['data'] = is_array($this->data) ? $this->data : (object) [];
        }

        return $row;
    }
}
