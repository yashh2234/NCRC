<?php

namespace App\Models;

use App\Models\Concerns\RecordsTimeline;
use Illuminate\Database\Eloquent\Model;

/**
 * A dispatch letter: kind 'vetting' asks a college to vet structural designs and drawings (one or more projects);
 * kind 'standard' is a plain letter on the letterhead (subject, reference, salutation, body).
 */
class VettingLetter extends Model
{
    use RecordsTimeline;

    protected $fillable = [
        'kind', 'reference', 'salutation', 'body',
        'ref_no', 'letter_date', 'to_address', 'kind_attn', 'subject', 'projects', 'enclosures',
        'signatory_name', 'signatory_designation', 'signatory_mobile', 'show_mobile',
        'created_by', 'updated_by',
    ];

    protected $casts = [
        'letter_date' => 'date',
        'projects' => 'array',
        'enclosures' => 'array',
        'show_mobile' => 'boolean',
    ];

    public function toApi(): array
    {
        $projects = is_array($this->projects) ? $this->projects : [];

        return [
            'id' => $this->id,
            'kind' => $this->kind ?: 'vetting',
            'reference' => $this->reference ?? '',
            'salutation' => $this->salutation ?? '',
            'body' => $this->body ?? '',
            'ref_no' => $this->ref_no ?? '',
            'letter_date' => $this->letter_date?->format('Y-m-d') ?? '',
            'to_address' => $this->to_address ?? '',
            'kind_attn' => $this->kind_attn ?? '',
            'subject' => $this->subject ?? '',
            'projects' => $projects,
            'enclosures' => is_array($this->enclosures) ? $this->enclosures : [],
            'signatory_name' => $this->signatory_name ?? '',
            'signatory_designation' => $this->signatory_designation ?? '',
            'signatory_mobile' => $this->signatory_mobile ?? '',
            'show_mobile' => $this->show_mobile ?? true,
            'updated_at' => $this->updated_at?->toIso8601String(),
            'updated_by' => $this->updated_by ? User::find($this->updated_by)?->name : null,
        ];
    }
}
