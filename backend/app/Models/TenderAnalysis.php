<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** A tender PDF (or the PDFs of one tender) read in the background: uploading → queued → running → done, or failed. */
class TenderAnalysis extends Model
{
    protected $fillable = [
        'user_id', 'tender_id', 'file_name', 'status', 'attempts', 'error', 'model',
        'summary', 'fields', 'next_try_at', 'finished_at', 'closed_at', 'file_names',
    ];

    protected $casts = [
        'user_id' => 'integer',
        'tender_id' => 'integer',
        'attempts' => 'integer',
        'summary' => 'array',
        'file_names' => 'array',
        'fields' => 'array',
        'next_try_at' => 'datetime',
        'finished_at' => 'datetime',
        'closed_at' => 'datetime',
    ];

    /** PDFs of one tender that can be read together */
    public const MAX_FILES = 5;

    /** The uploaded PDF (or its n-th part: 12.pdf, 12-2.pdf, 12-3.pdf …); moves to the tender once the summary is on it. */
    public function path(int $part = 0): string
    {
        return storage_path('app/private/tender-analyses/'.(int) $this->id.($part > 0 ? '-'.($part + 1) : '').'.pdf');
    }

    /** @return string[] the uploaded PDFs still on the server, in the order they were chosen */
    public function paths(): array
    {
        $paths = [];
        for ($part = 0; $part < self::MAX_FILES; $part++) {
            if (is_file($this->path($part))) {
                $paths[] = $this->path($part);
            }
        }

        return $paths;
    }

    public function deleteFile(): void
    {
        for ($part = 0; $part < self::MAX_FILES; $part++) {
            if (is_file($this->path($part))) {
                @unlink($this->path($part));
            }
        }
    }

    public function toApi(bool $withResult = false): array
    {
        $data = [
            'id' => $this->id,
            'tenderId' => $this->tender_id,
            'file' => $this->file_name,
            'status' => $this->status,
            'error' => $this->error,
            'retrying' => $this->status === 'queued' && $this->attempts > 0,
            // The browser starts it when nobody else has
            'due' => $this->status === 'queued' && ($this->next_try_at === null || $this->next_try_at->isPast()),
            'canRetry' => $this->status === 'failed' && $this->paths() !== [],
            'createdAt' => $this->created_at?->toIso8601String(),
            'finishedAt' => $this->finished_at?->toIso8601String(),
        ];
        if ($withResult) {
            $data['summary'] = $this->summary;
            $data['fields'] = (object) ($this->fields ?? []);
        }

        return $data;
    }
}
