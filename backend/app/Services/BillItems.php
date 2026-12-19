<?php

namespace App\Services;

use App\Models\Quotation;
use App\Models\QuotationItem;
use Illuminate\Validation\Rule;

/** The particulars of invoices, credit notes and performa invoices: items, and the rows over them (work title, headings). */
class BillItems
{
    /** Validation rules of the rows */
    public static function rules(): array
    {
        return [
            'items.*.kind' => ['nullable', Rule::in(QuotationItem::KINDS)],
            'items.*.unit' => ['nullable', 'string', 'max:50'],
            'group_totals' => ['nullable', 'boolean'],
        ];
    }

    /**
     * The rows as they are saved: amount = qty × rate, less discount %; a title or heading has no amount.
     * `kind` and `unit` are only kept when they say something, so a bill without them stays exactly as it was
     * (a save without a change must not ask for a new approval).
     */
    public static function clean(array $rows, string $hsn): array
    {
        // The validator puts rows that miss a field after the others: back in the order of the form
        ksort($rows);
        $items = [];
        foreach ($rows as $it) {
            $description = trim((string) ($it['description'] ?? ''));
            $kind = $it['kind'] ?? 'item';
            if ($kind !== 'item') {
                if ($description !== '') {
                    $items[] = ['description' => $description, 'qty' => 0.0, 'hsn' => '', 'rate' => 0.0, 'discount' => 0.0, 'amount' => 0.0, 'kind' => $kind];
                }
                continue;
            }
            [$qty, $rate, $discount] = [(float) ($it['qty'] ?? 0), (float) ($it['rate'] ?? 0), (float) ($it['discount'] ?? 0)];
            if ($description === '' && $rate == 0.0) {
                continue;
            }
            $unit = trim((string) ($it['unit'] ?? ''));
            $items[] = [
                'description' => $description, 'qty' => $qty, 'hsn' => $hsn, 'rate' => $rate, 'discount' => $discount,
                'amount' => round($qty * $rate * (1 - $discount / 100), 2),
            ] + ($unit === '' ? [] : ['unit' => $unit]);
        }

        return $items;
    }

    /** At least one row that is billed, not only a title or headings */
    public static function hasItem(array $items): bool
    {
        return collect($items)->contains(fn (array $it) => ($it['kind'] ?? 'item') === 'item');
    }

    /** What an approved quotation puts in a new bill */
    public static function fromQuotation(Quotation $q): array
    {
        $items = $q->items->map(function (QuotationItem $it): array {
            $parts = [[$it->description, $it->details], ...array_map(fn ($p) => [$p['title'] ?? '', $p['details'] ?? ''], $it->extra ?? [])];
            $lines = array_filter(array_map(fn ($t) => trim((string) $t), array_merge(...$parts)), fn ($t) => $t !== '');
            if ($it->included) {
                $lines[] = '(Included)';
            }

            return [
                'kind' => $it->kind ?: 'item', 'description' => implode("\n", $lines), 'qty' => $it->quantity,
                'unit' => (string) $it->unit, 'rate' => $it->included ? 0 : $it->rate, 'discount' => 0,
            ];
        })->values()->all();
        // No title row in the quotation: its subject is the work title
        $subject = trim((string) $q->subject);
        if ($subject !== '' && ! in_array('title', array_column($items, 'kind'), true)) {
            array_unshift($items, ['kind' => 'title', 'description' => $subject, 'qty' => 0, 'unit' => '', 'rate' => 0, 'discount' => 0]);
        }

        return [
            'id' => $q->id, 'quotation_no' => $q->quotation_no,
            'client_name' => (string) $q->client_name, 'client_address' => (string) $q->client_address, 'client_gstin' => (string) $q->client_gstin,
            'items' => $items, 'group_totals' => (bool) $q->group_totals, 'transport' => (float) $q->transport,
            // These two cannot be carried over: a bill has its discount per row, and its transport comes after GST
            'discount' => (float) $q->discount, 'transport_gst' => (bool) $q->transport_gst,
        ];
    }
}
