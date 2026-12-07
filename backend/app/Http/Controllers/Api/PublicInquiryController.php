<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Inquiry;
use App\Models\InquiryActivity;
use App\Models\Notification;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Enquiries from the website's contact form (namotech.in). The website's server posts here with the secret key
 * WEBSITE_ENQUIRY_KEY (header X-Website-Key); each one becomes a New enquiry with source Website, and everyone
 * who can open Enquiries is told. No login.
 */
class PublicInquiryController extends Controller
{
    public function store(Request $request): JsonResponse
    {
        $key = (string) config('services.website.enquiry_key');
        abort_if($key === '', 503, 'Website enquiries are not switched on.');
        abort_unless(hash_equals($key, (string) ($request->header('X-Website-Key') ?? $request->input('key', ''))), 401, 'Wrong key.');

        // A form field people never see: filled in only by spam bots, which are told it worked
        if (trim((string) $request->input('website', '')) !== '') {
            return response()->json(['message' => 'Thank you, we will contact you soon.'], 201);
        }

        $v = $request->validate([
            'name' => 'required|string|max:222',
            'phone' => 'nullable|string|max:50|required_without:email',
            'email' => 'nullable|email|max:190|required_without:phone',
            'location' => 'nullable|string|max:222',
            'service' => 'nullable|string|max:100',
            'subject' => 'nullable|string|max:200',
            'message' => 'nullable|string|max:5000',
            'page' => 'nullable|string|max:200',
        ], ['phone.required_without' => 'Give a phone number or an email.', 'email.required_without' => 'Give a phone number or an email.']);

        $inquiry = Inquiry::create([
            'inquiry_no' => Inquiry::generateInquiryNo(),
            'client_name' => trim($v['name']),
            'mobile_no' => $v['phone'] ?? null,
            'email' => $v['email'] ?? null,
            'source' => 'Website',
            'source_detail' => mb_substr(implode(' · ', array_filter([$v['subject'] ?? null, $v['page'] ?? null])), 0, 200) ?: null,
            'source_location' => $v['location'] ?? null,
            'work_categories' => ! empty($v['service']) ? [trim($v['service'])] : [],
            'notes' => $v['message'] ?? null,
            'company' => 'llp',
            'gst' => 'excluded',
            'status' => 'new',
            'inquiry_type' => 'website',
            'priority' => 'normal',
            'received_date' => WorkCalendar::today(),
            'next_follow_up' => WorkCalendar::today(),
        ]);

        InquiryActivity::create([
            'inquiry_id' => $inquiry->id, 'user_id' => null, 'status' => 'new', 'next_follow_up' => $inquiry->next_follow_up,
            'remark' => 'Enquiry received from the website', 'created_at' => now(),
        ]);

        User::query()->where('is_active', true)->get()
            ->filter(fn (User $u) => ! $u->isAttendanceStaff() && $u->canOpen('inquiries'))
            ->each(fn (User $u) => Notification::create([
                'user_id' => $u->id, 'type' => 'inquiry_website',
                'title' => mb_strimwidth("New website enquiry {$inquiry->inquiry_no}", 0, 250, '…'),
                'message' => mb_strimwidth($inquiry->client_name.($inquiry->mobile_no ? " ({$inquiry->mobile_no})" : '').($inquiry->notes ? ' · '.$inquiry->notes : ''), 0, 400, '…'),
                'data' => ['inquiry_id' => $inquiry->id], 'created_at' => now(),
            ]));

        return response()->json(['message' => 'Thank you, we will contact you soon.', 'inquiry_no' => $inquiry->inquiry_no], 201);
    }
}
