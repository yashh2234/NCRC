<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderList;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

class PurchaseOrderController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = PurchaseOrder::query()->with('items');

        if ($request->filled('start_date')) {
            $query->whereDate('date', '>=', $request->input('start_date'));
        }
        if ($request->filled('end_date')) {
            $query->whereDate('date', '<=', $request->input('end_date'));
        }

        $orders = $query->orderByDesc('date')->get();

        $orders->transform(function ($po) {
            $po->total_amount = (float) $po->total_amount;
            $po->total_discount = (float) $po->total_discount;
            $po->transportation = (float) $po->transportation;
            $po->gst_amount = (float) $po->gst_amount;
            $po->net_amount = (float) $po->net_amount;
            $po->advance_amount = (float) $po->advance_amount;
            return $po;
        });

        return response()->json(['data' => $orders]);
    }

    public function show($id): JsonResponse
    {
        $po = PurchaseOrder::with(['items', 'user'])->find((int) $id);

        if (!$po) {
            return response()->json(['message' => 'Purchase order not found'], 404);
        }

        return response()->json(['data' => $po]);
    }

    /** The number a new purchase order gets: NCS/PO/2026/0001, by calendar year */
    public function nextNumber(Request $request): JsonResponse
    {
        return response()->json(['number' => self::numberFor($request->query('date'))]);
    }

    public static function numberFor(?string $date = null): string
    {
        $ts = $date ? strtotime($date) : false;
        $prefix = 'NCS/PO/'.date('Y', $ts ?: time()).'/';
        $max = 0;
        PurchaseOrder::query()->where('purchase_order', 'like', $prefix.'%')->pluck('purchase_order')
            ->each(function ($no) use (&$max, $prefix): void {
                if (preg_match('#^'.preg_quote($prefix, '#').'(\d+)\s*$#', (string) $no, $m)) $max = max($max, (int) $m[1]);
            });

        return $prefix.str_pad((string) ($max + 1), 4, '0', STR_PAD_LEFT);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $this->validatePo($request);
        $validated['user_id'] = Auth::id();
        if (empty($validated['purchase_order'])) $validated['purchase_order'] = self::numberFor($validated['date']);

        $po = DB::transaction(function () use ($validated) {
            [$poData, $items] = $this->withTotals($validated);
            $po = PurchaseOrder::query()->create($poData);
            $this->saveItems($po, $items);

            return $po->fresh(['items']);
        });

        return response()->json(['message' => 'Purchase order created', 'data' => $po], 201);
    }

    public function update(Request $request, $id): JsonResponse
    {
        $po = PurchaseOrder::query()->find((int) $id);

        if (!$po) {
            return response()->json(['message' => 'Purchase order not found'], 404);
        }

        $validated = $this->validatePo($request);
        if (empty($validated['purchase_order'])) $validated['purchase_order'] = $po->purchase_order ?: self::numberFor($validated['date']);

        DB::transaction(function () use ($validated, $po) {
            [$poData, $items] = $this->withTotals($validated);
            $po->update($poData);
            $po->items()->delete();
            $this->saveItems($po, $items);
        });

        return response()->json(['message' => 'Purchase order updated', 'data' => $po->fresh(['items'])]);
    }

    private function validatePo(Request $request): array
    {
        return $request->validate([
            'date' => ['required', 'date'],
            'purchase_order' => ['nullable', 'string', 'max:222'],
            'vendor_id' => ['nullable', 'integer', 'exists:vendors,id'],
            'agency_name' => ['required', 'string', 'max:222'],
            'vendor_gst_no' => ['nullable', 'string', 'max:50'],
            'reporting_address' => ['nullable', 'string', 'max:222'],
            'vendor_ref_no' => ['nullable', 'string', 'max:222'],
            'vendor_ref_date' => ['nullable', 'date'],
            'transportation' => ['nullable', 'numeric', 'min:0'],
            'advance_amount' => ['nullable', 'numeric', 'min:0'],
            'gst_percent' => ['nullable', 'numeric', 'min:0', 'max:28'],
            'remark' => ['nullable', 'string', 'max:500'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.description' => ['required', 'string', 'max:222'],
            'items.*.unit' => ['nullable', 'string', 'max:222'],
            'items.*.qty' => ['nullable', 'numeric', 'min:0'],
            'items.*.rate' => ['nullable', 'numeric', 'min:0'],
            'items.*.discount' => ['nullable', 'numeric', 'min:0'],
        ], [
            'agency_name.required' => 'Enter the vendor / agency name.',
            'items.required' => 'Add at least one item.',
            'items.*.description.required' => 'Every item needs a description.',
        ]);
    }

    /**
     * Totals worked out here, so the saved PO always adds up:
     * item amount = qty × rate − discount; GST on (items + transportation); net = that + GST − advance.
     *
     * @return array{0: array, 1: array}
     */
    private function withTotals(array $v): array
    {
        $items = [];
        $total = 0.0;
        $discount = 0.0;
        foreach ($v['items'] as $item) {
            $qty = (float) ($item['qty'] ?? 1);
            $rate = (float) ($item['rate'] ?? 0);
            $disc = (float) ($item['discount'] ?? 0);
            $amount = max(0, round($qty * $rate - $disc, 2));
            $total += $amount;
            $discount += $disc;
            $items[] = ['description' => $item['description'], 'unit' => $item['unit'] ?? null, 'set_count' => (string) $qty, 'rate' => (string) $rate, 'discount' => (string) $disc, 'amount' => (string) $amount];
        }
        $transport = (float) ($v['transportation'] ?? 0);
        $advance = (float) ($v['advance_amount'] ?? 0);
        $gstPercent = array_key_exists('gst_percent', $v) && $v['gst_percent'] !== null ? (float) $v['gst_percent'] : 18.0;
        $gst = round(($total + $transport) * $gstPercent / 100, 2);
        $net = round($total + $transport + $gst - $advance, 2);

        $data = collect($v)->except('items')->toArray();
        $data['total_amount'] = (string) round($total, 2);
        $data['total_discount'] = (string) round($discount, 2);
        $data['transportation'] = (string) $transport;
        $data['advance_amount'] = (string) $advance;
        $data['gst_percent'] = $gstPercent;
        $data['gst_amount'] = (string) $gst;
        $data['net_amount'] = (string) $net;

        return [$data, $items];
    }

    private function saveItems(PurchaseOrder $po, array $items): void
    {
        if (! $items) return;
        PurchaseOrderList::query()->insert(array_map(fn ($item) => $item + ['iPurchaseorderId' => $po->iPurchaseorderId, 'create_date' => now()], $items));
    }

    public function destroy($id): JsonResponse
    {
        $po = PurchaseOrder::query()->find((int) $id);

        if (!$po) {
            return response()->json(['message' => 'Purchase order not found'], 404);
        }

        DB::transaction(function () use ($po) {
            $po->items()->delete();
            $po->delete();
        });

        return response()->json(['message' => 'Purchase order deleted']);
    }

    public function printDiv($id): JsonResponse
    {
        $po = PurchaseOrder::with('items')->find((int) $id);

        if (!$po) {
            return response()->json(['message' => 'Purchase order not found'], 404);
        }

        $company = Company::query()->first();
        $items = $po->items;
        $sn = 0;

        $rowHtml = '';
        foreach ($items as $item) {
            $sn++;
            $rowHtml .= '<tr>
                <td style="text-align:center;">'.$sn.'</td>
                <td>'.e($item->description ?? '').'</td>
                <td style="text-align:center;">'.e(rtrim(rtrim((string) ($item->set_count ?: 1), '0'), '.') ?: '1').'</td>
                <td style="text-align:center;">'.e($item->unit ?? '').'</td>
                <td style="text-align:right;">'.number_format((float) ($item->rate ?? 0), 2).'</td>
                <td style="text-align:right;">'.number_format((float) ($item->discount ?? 0), 2).'</td>
                <td style="text-align:right;">'.number_format((float) ($item->amount ?? 0), 2).'</td>
            </tr>';
        }

        $totalAmount = number_format((float) ($po->total_amount ?? 0), 2);
        $discount = number_format((float) ($po->total_discount ?? 0), 2);
        $transportation = number_format((float) ($po->transportation ?? 0), 2);
        $gst = number_format((float) ($po->gst_amount ?? 0), 2);
        $netAmount = number_format((float) ($po->net_amount ?? 0), 2);
        $advance = number_format((float) ($po->advance_amount ?? 0), 2);

        $numToWords = $this->getIndianCurrency((float) ($po->net_amount ?? 0));

        $html = '<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>Purchase Order - '.e($po->purchase_order ?? '').'</title>
<style>
body{font-family:Arial,Helvetica,sans-serif;font-size:12px;margin:0;padding:20px;color:#222;}
.po-box{max-width:800px;margin:0 auto;border:1px solid #ccc;padding:20px;}
h1{font-size:20px;margin:0 0 4px;text-align:center;}
.company-details{text-align:center;margin-bottom:16px;font-size:11px;color:#444;}
.po-info{display:flex;justify-content:space-between;margin-bottom:12px;border-bottom:1px solid #ddd;padding-bottom:8px;}
.po-info div{width:48%;}
.po-info table{width:100%;font-size:11px;}
.po-info td{padding:2px 4px;}
.customer-details{margin-bottom:12px;border-bottom:1px solid #ddd;padding-bottom:8px;}
.customer-details strong{font-size:13px;}
.customer-details p{margin:2px 0;font-size:11px;}
table.items{width:100%;border-collapse:collapse;margin-bottom:12px;}
table.items th,table.items td{border:1px solid #999;padding:5px 6px;font-size:11px;}
table.items th{background:#f0f0f0;font-weight:700;text-align:center;}
.totals{display:flex;justify-content:flex-end;margin-bottom:12px;}
.totals table{font-size:11px;width:280px;}
.totals td{padding:2px 6px;}
.totals .label{text-align:right;font-weight:600;}
.totals .value{text-align:right;}
.amount-words{margin-bottom:12px;font-size:11px;font-weight:600;}
.po-footer{margin-bottom:12px;border-top:1px solid #ddd;padding-top:8px;}
.po-footer table{width:100%;font-size:11px;}
.po-footer td{padding:1px 4px;}
.signature{text-align:right;margin-top:24px;font-size:12px;}
.signature p{margin:2px 0;}
.print-btn{text-align:center;margin-top:16px;}
@media print{.print-btn{display:none;}}
</style>
</head>
<body>
<div class="po-box">
<h1>'.e($company->company_name ?? 'Namotech Consultancy Services LLP').'</h1>
<div class="company-details">
'.nl2br(e($company->address ?? '')).'<br>
GST: '.e($company->gst_no ?? '').' | PAN: '.e($company->pan_no ?? '').' | Phone: '.e($company->phone ?? '').'
</div>

<div class="po-info">
<div>
<table>
<tr><td><strong>Purchase Order No:</strong></td><td>'.e($po->purchase_order ?? '').'</td></tr>
<tr><td><strong>Date:</strong></td><td>'.e($po->date ?? '').'</td></tr>
</table>
</div>
<div>
<table>
<tr><td><strong>Vendor Ref No:</strong></td><td>'.e($po->vendor_ref_no ?? '').'</td></tr>
<tr><td><strong>Vendor Ref Date:</strong></td><td>'.e($po->vendor_ref_date ?? '').'</td></tr>
</table>
</div>
</div>

<div class="customer-details">
<strong>To</strong>
<p><strong>'.e($po->agency_name ?? '').'</strong></p>
<p>'.nl2br(e($po->reporting_address ?? '')).'</p>
'.($po->vendor_gst_no ? '<p>GSTIN: '.e($po->vendor_gst_no).'</p>' : '').'
</div>

<table class="items">
<thead>
<tr><th style="width:30px;">S.N</th><th>Description</th><th style="width:45px;">Qty</th><th style="width:50px;">Unit</th><th style="width:70px;">Rate</th><th style="width:60px;">Discount</th><th style="width:70px;">Amount</th></tr>
</thead>
<tbody>
'.$rowHtml.'
</tbody>
</table>

<div class="totals">
<div>
<table>
<tr><td class="label">Total Amount:</td><td class="value">'.e($totalAmount).'</td></tr>
<tr><td class="label">Discount:</td><td class="value">'.e($discount).'</td></tr>
<tr><td class="label">Transportation:</td><td class="value">'.e($transportation).'</td></tr>
<tr><td class="label">GST @ '.e(rtrim(rtrim(number_format((float) ($po->gst_percent ?? 18), 2), '0'), '.')).'%:</td><td class="value">'.e($gst).'</td></tr>
<tr><td class="label">Advance Amount:</td><td class="value">'.e($advance).'</td></tr>
<tr><td class="label" style="font-size:13px;font-weight:700;">Net Payable:</td><td class="value" style="font-size:13px;font-weight:700;">'.e($netAmount).'</td></tr>
</table>
</div>
</div>

<div class="amount-words">Amount in words: '.$numToWords.'</div>

<div class="po-footer">
<strong>Details</strong>
<table>
<tr><td style="width:120px;">Payment Terms:</td><td>On Completion</td></tr>
<tr><td>GSTIN:</td><td>'.e($company->gst_no ?? '').'</td></tr>
<tr><td>PAN:</td><td>'.e($company->pan_no ?? '').'</td></tr>
<tr><td>Payment Mode:</td><td>NEFT / RTGS</td></tr>
<tr><td>HSN Code:</td><td>9983</td></tr>
<tr><td>Remark:</td><td>'.nl2br(e($po->remark ?? '')).'</td></tr>
</table>
</div>

<div class="signature">
<p><strong>For Namotech Consultancy Services LLP</strong></p>
<br><br>
<p>(Authorised Signatory)</p>
</div>
</div>

<div class="print-btn">
<button onclick="window.print()">Print</button>
</div>
</body>
</html>';

        return response()->json(['html' => $html]);
    }

    /** 123456.5 → "INR One Lakh Twenty Three Thousand Four Hundred Fifty Six and Fifty Paise Only" */
    private function getIndianCurrency(float $number): string
    {
        $ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
        $tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
        $two = fn (int $n): string => $n < 20 ? $ones[$n] : trim($tens[intdiv($n, 10)].' '.$ones[$n % 10]);
        $three = fn (int $n): string => trim(($n >= 100 ? $ones[intdiv($n, 100)].' Hundred ' : '').$two($n % 100));

        $number = round(max(0, $number), 2);
        $rupees = (int) floor($number);
        $paise = (int) round(($number - $rupees) * 100);

        $parts = [];
        foreach ([[10000000, 'Crore'], [100000, 'Lakh'], [1000, 'Thousand']] as [$size, $word]) {
            if ($rupees >= $size) {
                $count = intdiv($rupees, $size);
                $parts[] = ($count >= 100 ? $three($count) : $two($count)).' '.$word;
                $rupees %= $size;
            }
        }
        if ($rupees > 0) $parts[] = $three($rupees);

        $result = $parts ? implode(' ', $parts) : 'Zero';
        if ($paise > 0) $result .= ' and '.$two($paise).' Paise';

        return 'INR '.$result.' Only';
    }
}
