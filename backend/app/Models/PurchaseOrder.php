<?php

namespace App\Models;

use App\Models\Concerns\RecordsTimeline;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PurchaseOrder extends Model
{
    use RecordsTimeline;

    protected $table = 'purchaseorder';
    protected $primaryKey = 'iPurchaseorderId';
    protected $keyType = 'int';
    public $timestamps = false;

    protected $fillable = [
        'iPurchaseorderId', 'date', 'purchase_order', 'agency_name', 'vendor_id', 'vendor_gst_no', 'gst_percent',
        'reporting_address', 'vendor_ref_no', 'vendor_ref_date',
        'total_amount', 'total_discount', 'transportation',
        'advance_amount', 'gst_amount', 'net_amount', 'remark', 'user_id',
    ];

    public function items(): HasMany
    {
        return $this->hasMany(PurchaseOrderList::class, 'iPurchaseorderId', 'iPurchaseorderId');
    }

    public function user()
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}
