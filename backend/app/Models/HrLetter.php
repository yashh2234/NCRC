<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** A letter given to an employee or intern (experience, internship, relieving) or a resignation on record */
class HrLetter extends Model
{
    /** type => 3-letter code in the number: NCS/EXP/2026/0001 */
    public const TYPES = [
        'experience' => 'EXP',
        'internship_offer' => 'INO',
        'internship_certificate' => 'INC',
        'resignation' => 'RES',
        'relieving' => 'REL',
        'offer' => 'OFR',
        'appointment' => 'APT',
        'salary_certificate' => 'SAL',
        'increment' => 'INR',
        'warning' => 'WRN',
        'termination' => 'TER',
        'settlement' => 'FNF',
    ];

    protected $fillable = ['type', 'ref_no', 'user_id', 'person_name', 'issued_on', 'fields', 'status', 'created_by'];

    protected $casts = ['issued_on' => 'date:Y-m-d', 'fields' => 'array'];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public static function nextNumber(string $type, ?string $date = null): string
    {
        $ts = $date ? strtotime($date) : false;
        $prefix = 'NCS/'.self::TYPES[$type].'/'.date('Y', $ts ?: time()).'/';
        $max = 0;
        self::query()->where('ref_no', 'like', $prefix.'%')->pluck('ref_no')->each(function ($no) use (&$max, $prefix): void {
            if (preg_match('#^'.preg_quote($prefix, '#').'(\d+)$#', (string) $no, $m)) $max = max($max, (int) $m[1]);
        });

        return $prefix.str_pad((string) ($max + 1), 4, '0', STR_PAD_LEFT);
    }
}
