<?php

namespace App\Models;

use App\Models\Concerns\HasPublicToken;
use Illuminate\Database\Eloquent\Model;

/**
 * PMC: one Senior PM Site Visit Report (format Rev 1). Made by those who check the project's reports; a draft is seen
 * by them only, a final one by the team and the client. The sheet's boxes, tables and photos live in `data`.
 */
class PmcVisitReport extends Model
{
    use HasPublicToken;

    protected $fillable = [
        'project_id', 'report_no', 'visit_date', 'status', 'finalised_by', 'finalised_at', 'data', 'created_by', 'updated_by',
    ];

    protected $casts = [
        'visit_date' => 'date',
        'finalised_at' => 'datetime',
        'data' => 'array',
    ];

    public function project()
    {
        return $this->belongsTo(PmcProject::class, 'project_id');
    }

    public function isFinal(): bool
    {
        return $this->status === 'final';
    }

    /** Folder of its photos on the private disk */
    public function dir(): string
    {
        return 'pmc/visit-'.$this->id;
    }

    /** The photo files its sheet uses @return string[] */
    public function files(): array
    {
        $out = [];
        foreach ((array) ((is_array($this->data) ? $this->data : [])['photos'] ?? []) as $p) {
            $name = is_array($p) ? (string) ($p['file'] ?? '') : '';
            if (preg_match('/^[A-Za-z0-9]{24}\.(jpg|jpeg|png|webp)$/', $name) === 1) {
                $out[] = $name;
            }
        }

        return array_values(array_unique($out));
    }

    /** Open to its public link (QR on the print) */
    public function isPublic(): bool
    {
        return $this->isFinal();
    }

    /** @param array<int, string> $names user id => name */
    public function toApi(array $names = [], bool $full = true): array
    {
        $name = fn ($id) => $id ? ($names[$id] ?? '') : '';
        $row = [
            'id' => $this->id,
            'project_id' => $this->project_id,
            'report_no' => $this->report_no ?? '',
            'visit_date' => $this->visit_date?->format('Y-m-d') ?? '',
            'status' => $this->isFinal() ? 'final' : 'draft',
            'finalised_by_name' => $name($this->finalised_by),
            'finalised_at' => $this->finalised_at?->toIso8601String(),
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
