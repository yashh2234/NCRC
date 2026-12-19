<?php

namespace App\Models;

use App\Models\Concerns\RecordsTimeline;
use App\Services\BillApproval;
use Illuminate\Database\Eloquent\Model;

/** Performa invoice of NCS LLP (GST always 18%) */
class PerformaInvoice extends Model
{
    use RecordsTimeline;

    private const DATES = ['invoice_date', 'uid_date', 'work_order_date', 'report_date'];

    protected $fillable = [
        'invoice_no', 'invoice_date', 'uid_no', 'uid_date', 'work_order_no', 'work_order_date', 'report_no', 'report_date',
        'terms_of_delivery', 'client_name', 'client_address', 'client_gstin', 'items', 'group_totals', 'gst_type',
        'subtotal', 'transport', 'cgst', 'sgst', 'igst', 'net_amount', 'remark', 'created_by', 'updated_by',
    ];

    protected $casts = [
        'items' => 'array',
        'group_totals' => 'boolean',
        'invoice_date' => 'date:Y-m-d',
        'uid_date' => 'date:Y-m-d',
        'work_order_date' => 'date:Y-m-d',
        'report_date' => 'date:Y-m-d',
        'subtotal' => 'float',
        'transport' => 'float',
        'cgst' => 'float',
        'sgst' => 'float',
        'igst' => 'float',
        'net_amount' => 'float',
        'approval_at' => 'datetime',
        'approval_requested_at' => 'datetime',
        'approved_content' => 'array',
    ];

    protected $hidden = ['approved_content'];

    /** NCS/PRF/2026/0001 (was PI/2026/0001): by calendar year, starting again at 0001 on 1 January */
    public static function nextNumber(?string $date = null): string
    {
        $ts = $date ? strtotime($date) : false;
        $year = date('Y', $ts ?: time());
        $prefix = 'NCS/PRF/'.$year.'/';
        $max = 0;
        // The year's older PI/… numbers count in the same series
        foreach ([$prefix, 'PI/'.$year.'/'] as $p) {
            self::query()->where('invoice_no', 'like', $p.'%')->pluck('invoice_no')
                ->each(function ($no) use (&$max, $p): void {
                    if (preg_match('#^'.preg_quote($p, '#').'(\d+)\s*$#', (string) $no, $m)) {
                        $max = max($max, (int) $m[1]);
                    }
                });
        }

        return $prefix.str_pad((string) ($max + 1), 4, '0', STR_PAD_LEFT);
    }

    public function toApi(): array
    {
        $data = $this->toArray();
        foreach (self::DATES as $key) {
            $data[$key] = $this->{$key}?->format('Y-m-d');
        }
        $data['items'] = $this->items ?? [];

        return array_merge($data, BillApproval::api($this));
    }

    /** What it prints; a change in it needs approval (the office remark does not print) */
    public function printedContent(): array
    {
        $data = $this->only(['invoice_no', 'uid_no', 'work_order_no', 'report_no', 'terms_of_delivery', 'client_name', 'client_address', 'client_gstin', 'gst_type', 'transport', 'net_amount']);
        foreach (self::DATES as $key) {
            $data[$key] = $this->{$key}?->format('Y-m-d');
        }

        // Only when chosen: documents approved before it existed still read the same
        return $data + ['items' => $this->items ?? []] + ($this->group_totals ? ['group_totals' => true] : []);
    }
}
