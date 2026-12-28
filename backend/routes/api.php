<?php

use App\Http\Controllers\Api\AiProviderController;
use App\Http\Controllers\Api\AuditLogController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\PushController;
use App\Http\Controllers\Api\MobileController;
use App\Http\Controllers\Api\TimelineController;
use App\Http\Controllers\Api\SearchController;
use App\Http\Controllers\Api\BillingController;
use App\Http\Controllers\Api\InvoiceController;
use App\Http\Controllers\Api\DashboardController;
use App\Http\Controllers\Api\ExpenseController;
use App\Http\Controllers\Api\PurchaseOrderController;
use App\Http\Controllers\Api\ReportController;
use App\Http\Controllers\Api\RoleController;
use App\Http\Controllers\Api\RegistrationController;
use App\Http\Controllers\Api\SettingsController;
use App\Http\Controllers\Api\UserController;
use App\Http\Controllers\Api\DueReportsController;
use App\Http\Controllers\Api\FinalReportsController;
use App\Http\Controllers\Api\UlrLinkController;
use App\Http\Controllers\Api\StoreController;
use App\Http\Controllers\Api\PerformaInvoiceController;
use App\Http\Controllers\Api\TenderAnalysisController;
use App\Http\Controllers\Api\TenderController;
use App\Http\Controllers\Api\MailAccountController;
use App\Http\Controllers\Api\MailController;
use App\Http\Controllers\Api\WorkflowTemplateController;
use App\Http\Controllers\Api\WorkflowStageController;
use App\Http\Controllers\Api\WorkflowTransitionController;
use App\Http\Controllers\Api\JobController;
use App\Http\Controllers\Api\JobAssignmentController;
use App\Http\Controllers\Api\PermissionController;
use App\Http\Controllers\Api\DocumentCategoryController;
use App\Http\Controllers\Api\DocumentController;
use App\Http\Controllers\Api\ClientController;
use App\Http\Controllers\Api\AnalyticsController;
use App\Http\Controllers\Api\InquiryController;
use App\Http\Controllers\Api\QuotationController;
use App\Http\Controllers\Api\TaskController;
use App\Http\Controllers\Api\CheckinApprovalController;
use App\Http\Controllers\Api\WfhController;
use App\Http\Controllers\Api\ProposalController;
use App\Http\Controllers\Api\BillController;
use App\Http\Controllers\Api\WorkOrderController;
use App\Http\Controllers\Api\DispatchController;
use App\Http\Controllers\Api\OutsourceAssignmentController;
use App\Http\Controllers\Api\DepartmentController;
use App\Http\Controllers\Api\DesignationController;
use App\Http\Controllers\Api\TestCategoryController;
use App\Http\Controllers\Api\TestController;
use App\Http\Controllers\Api\TestStandardController;
use App\Http\Controllers\Api\TestMethodController;
use App\Http\Controllers\Api\VendorController;
use App\Http\Controllers\Api\EquipmentController;
use App\Http\Controllers\Api\HrLetterController;
use App\Http\Controllers\Api\VendorContactController;
use App\Http\Controllers\Api\VendorServiceController;
use App\Http\Controllers\Api\TechnicalReviewController;
use App\Http\Controllers\Api\ReportWorkflowController;
use App\Http\Controllers\Api\SampleController;
use App\Http\Controllers\Api\TestResultController;
use App\Http\Controllers\Api\ClientDocumentController;
use App\Http\Controllers\Api\ClientManagementController;
use App\Http\Controllers\Api\AttendanceController;
use App\Http\Controllers\Api\CompanyKnowledgeController;
use App\Http\Controllers\Api\HolidayController;
use App\Http\Controllers\Api\LeaveController;
use App\Http\Controllers\Api\SalaryController;
use App\Http\Controllers\Api\TeamController;
use Illuminate\Support\Facades\Route;

Route::get('/health', function () {
    return response()->json(['status' => 'ok']);
});

Route::post('/login', [AuthController::class, 'login']);
Route::post('/forgot-password', [AuthController::class, 'forgotPassword']);
Route::post('/reset-password', [AuthController::class, 'resetPassword']);

// Public report view (QR on the print -> reports.namotech.in/r/{token}); no login, token is the key
Route::get('/public/reports/{token}', [\App\Http\Controllers\Api\PublicReportController::class, 'show'])->middleware('throttle:60,1');
// PMC reports from the QR on their print: d daily, w weekly, v site visit, s schedule update
Route::get('/public/pmc/{kind}/{token}', [\App\Http\Controllers\Api\PublicPmcController::class, 'show'])->where('kind', '[dwvsmp]')->middleware('throttle:60,1');
Route::get('/public/pmc/{kind}/{token}/files/{name}', [\App\Http\Controllers\Api\PublicPmcController::class, 'file'])->where('kind', '[dwvsmp]')->middleware('throttle:240,1');
// Website contact form -> a New enquiry (source Website); the website's server sends the key WEBSITE_ENQUIRY_KEY
Route::post('/public/enquiries', [\App\Http\Controllers\Api\PublicInquiryController::class, 'store'])->middleware('throttle:10,1');

// Job role Staff is held to attendance, leave and holidays by LimitAttendanceStaff
Route::middleware(['auth:sanctum', \App\Http\Middleware\LimitAttendanceStaff::class])->group(function (): void {
    Route::get('/me', [AuthController::class, 'me']);
    // Opening the page: me, lists, notifications and attendance in one request
    Route::get('/bootstrap', \App\Http\Controllers\Api\BootstrapController::class);
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::post('/auth/change-password', [AuthController::class, 'changePassword']);
    Route::get('/auth/profile', [AuthController::class, 'profile']);
    Route::put('/auth/profile', [AuthController::class, 'updateProfile']);
    Route::get('/sessions', [AuthController::class, 'sessions']);
    Route::post('/sessions/sign-out-others', [AuthController::class, 'revokeOtherSessions']);
    Route::delete('/sessions/{session}', [AuthController::class, 'revokeSession']);
    // Home dashboard: the user's own cards
    Route::get('/home-dashboard', [\App\Http\Controllers\Api\HomeDashboardController::class, 'show']);
    Route::put('/home-dashboard/layout', [\App\Http\Controllers\Api\HomeDashboardController::class, 'saveLayout']);
    Route::get('/dashboard/summary', [DashboardController::class, 'summary']);
    Route::get('/dashboard/trends', [DashboardController::class, 'trends']);
    Route::get('/dashboard/my-queue', [DashboardController::class, 'myQueue']);
    Route::prefix('roles')->middleware('permission:view_roles')->group(function (): void {
        Route::get('/', [RoleController::class, 'index']);
        Route::get('{role}', [RoleController::class, 'show']);
    });
    Route::post('/roles', [RoleController::class, 'store'])->middleware('permission:create_roles');
    Route::put('/roles/{role}', [RoleController::class, 'update'])->middleware('permission:update_roles');
    Route::delete('/roles/{role}', [RoleController::class, 'destroy'])->middleware('permission:delete_roles');
    Route::get('/users/assignable', [UserController::class, 'assignable']);
    Route::get('/users/availability', [UserController::class, 'availability']);
    Route::get('/users/client-projects', [UserController::class, 'clientProjects'])->middleware('permission:view_users');
    Route::get('/users', [UserController::class, 'index'])->middleware('permission:view_users');
    Route::get('/users/{user}', [UserController::class, 'show'])->middleware('permission:view_users');
    Route::post('/users', [UserController::class, 'store'])->middleware('permission:create_users');
    Route::put('/users/{user}', [UserController::class, 'update'])->middleware('permission:update_users');
    Route::delete('/users/{user}', [UserController::class, 'destroy'])->middleware('permission:delete_users');
    Route::get('/registrations', [RegistrationController::class, 'index']);
    Route::post('/registrations', [RegistrationController::class, 'store']);
    Route::put('/registrations/{registrationId}', [RegistrationController::class, 'update']);
    Route::delete('/registrations/{registrationId}', [RegistrationController::class, 'destroy']);
    Route::get('/registrations/generate-uid', [RegistrationController::class, 'generateUid']);
    Route::get('/registrations/export', [RegistrationController::class, 'export']);
    Route::post('/registrations/upload-scan', [RegistrationController::class, 'uploadScan']);
    Route::delete('/registrations/{registrationId}/attachments/{field}', [RegistrationController::class, 'removeScan']);
    Route::get('/registrations/search-customers', [RegistrationController::class, 'searchCustomers']);
    Route::get('registrations/{registration}/history', [RegistrationController::class, 'history']);
    Route::post('/registrations/{uidNo}/photos', [RegistrationController::class, 'uploadPhotos']);
        Route::get('/billing', [BillingController::class, 'index']);
        Route::get('/billing/due', [BillingController::class, 'due']);
        Route::get('/billing/due-attached', [BillingController::class, 'dueAttached']);
        Route::get('/billing/not-updated', [BillingController::class, 'notUpdated']);
        Route::get('/billing/payment-not-updated', [BillingController::class, 'notUpdated']);
        Route::get('/billing/export', [BillingController::class, 'export']);
        Route::get('/billing/sms-log', [BillingController::class, 'smsLog']);
        Route::get('/billing/{id}', [BillingController::class, 'show']);
        Route::post('/billing', [BillingController::class, 'store']);
        Route::post('/billing/send-sms', [BillingController::class, 'sendSms']);
        Route::post('/billing/send-all-sms', [BillingController::class, 'sendAllSms']);
        Route::put('/billing/{id}', [BillingController::class, 'update']);
        Route::put('/billing/registration/{id}', [BillingController::class, 'updateRegistration']);
        Route::delete('/billing/{id}', [BillingController::class, 'destroy']);
    // The record a page address names (/reports/NCS-LAB-2026-109211): its id
    Route::get('/locate/{kind}/{slug}', [\App\Http\Controllers\Api\RecordLocateController::class, 'show'])->where('slug', '.*');
    Route::get('/reports/types', [ReportController::class, 'types']);
    Route::get('/reports/{type}', [ReportController::class, 'index']);
    Route::get('/reports/{type}/{reportId}', [ReportController::class, 'show']);
    Route::get('/reports/{type}/{reportId}/versions', [ReportController::class, 'versions']);
    Route::post('/reports/cube', [ReportController::class, 'createCube']);
    Route::post('/reports/{type}/create', [ReportController::class, 'createReport']);
    Route::put('/reports/{type}/{reportId}', [ReportController::class, 'update']);
    Route::delete('/reports/{type}/{reportId}', [ReportController::class, 'destroy']);
    Route::post('/reports/{reportId}/approve', [ReportController::class, 'approve']);
    Route::post('/reports/{reportId}/cancel', [ReportController::class, 'cancel']);
    Route::post('/reports/{reportId}/assign', [ReportController::class, 'assign']);
    Route::post('/reports/{reportId}/start-testing', [ReportController::class, 'startTesting']);
    Route::post('/reports/{reportId}/generate-report', [ReportController::class, 'generateReport']);
    Route::get('/reports/{reportId}/timeline', [ReportController::class, 'timeline']);
    Route::post('reports/{reportId}/reapprove', [ReportController::class, 'reapprove']);
    Route::post('reports/{type}/{reportId}/observations', [ReportController::class, 'saveObservations']);
    Route::get('/lab/assigned', [ReportController::class, 'myAssigned']);

    Route::get('/settings/company', [SettingsController::class, 'company']);
    Route::put('/settings/company', [SettingsController::class, 'updateCompany'])->middleware('permission:update_settings');

    Route::get('/expenses', [ExpenseController::class, 'index']);
    Route::post('/expenses', [ExpenseController::class, 'store']);
    Route::get('/expenses/export', [ExpenseController::class, 'export']);
    Route::get('/expenses/monthly-summary', [ExpenseController::class, 'monthlySummary']);
    Route::put('/expenses/{id}', [ExpenseController::class, 'update']);
    Route::delete('/expenses/{id}', [ExpenseController::class, 'destroy']);

    Route::get('/purchase-orders/next-number', [PurchaseOrderController::class, 'nextNumber']);
    Route::apiResource('purchase-orders', PurchaseOrderController::class);
    Route::get('/purchase-orders/{id}/print', [PurchaseOrderController::class, 'printDiv']);

    Route::get('/audit-logs', [AuditLogController::class, 'index']);
    Route::get('/search', [SearchController::class, 'search']);

    Route::get('/notifications', [NotificationController::class, 'index']);
    Route::get('/notifications/unread-count', [NotificationController::class, 'unreadCount']);
    Route::get('/notifications/feed', [NotificationController::class, 'feed']);
    Route::get('/notifications/state', [NotificationController::class, 'state']);
    Route::post('/notifications/{notification}/read', [NotificationController::class, 'markRead']);
    Route::post('/notifications/read-all', [NotificationController::class, 'markAllRead']);
    Route::post('/notifications/{notification}/spam', [NotificationController::class, 'spam']);

    // Phone app: notifications on the device, and what waits for approval
    Route::get('push/config', [PushController::class, 'config']);
    Route::post('push/subscribe', [PushController::class, 'subscribe'])->middleware('throttle:20,1');
    Route::post('push/unsubscribe', [PushController::class, 'unsubscribe']);
    Route::put('push/prefs', [PushController::class, 'savePrefs']);
    Route::post('push/test', [PushController::class, 'test'])->middleware('throttle:5,1');
    Route::get('mobile/approvals', [MobileController::class, 'approvals']);
    Route::get('mobile/prefs', [MobileController::class, 'prefs']);
    Route::get('timeline/{type}/{id}', [TimelineController::class, 'show'])->where(['type' => '[A-Za-z]+', 'id' => '[0-9]+']);
    Route::put('mobile/prefs', [MobileController::class, 'savePrefs']);
    Route::put('me/menu-order', [MobileController::class, 'saveMenu']);

    Route::apiResource('invoices', InvoiceController::class);
    Route::get('/invoices/{id}/print', [InvoiceController::class, 'printDiv']);

    Route::apiResource('invoices', \App\Http\Controllers\Api\InvoiceController::class)->only(['index', 'show', 'store', 'update', 'destroy']);
    Route::get('invoices/{id}/print', [\App\Http\Controllers\Api\InvoiceController::class, 'printInvoice']);

    // Attendance, leave and holidays: everyone's own; what is for admins / approvers is checked in the controllers
    Route::get('attendance/status', [AttendanceController::class, 'status']);
    Route::post('attendance/punch', [AttendanceController::class, 'punch']);
    Route::post('attendance/wfh', [WfhController::class, 'ask']);
    Route::delete('attendance/wfh/{wfh}', [WfhController::class, 'cancel']);
    Route::get('team/wfh', [WfhController::class, 'index']);
    Route::post('team/wfh/{wfh}', [WfhController::class, 'decide']);
    Route::get('team/checkins', [CheckinApprovalController::class, 'index']);
    Route::post('team/checkins/{attendance}', [CheckinApprovalController::class, 'decide']);
    Route::get('attendance/{attendance}/selfie/{side}', [AttendanceController::class, 'selfie'])->whereNumber('attendance');
    Route::get('attendance/month', [AttendanceController::class, 'month']);
    Route::post('attendance/corrections', [AttendanceController::class, 'requestCorrection']);
    Route::delete('attendance/corrections/{correction}', [AttendanceController::class, 'withdrawCorrection']);
    Route::get('leave', [LeaveController::class, 'mine']);
    Route::post('leave', [LeaveController::class, 'store']);
    Route::get('leave/preview', [LeaveController::class, 'preview']);
    Route::get('leave/team', [LeaveController::class, 'team']);
    Route::get('leave/team-balances', [LeaveController::class, 'teamBalances']);
    Route::put('leave/quota', [LeaveController::class, 'setQuota']);
    Route::post('leave/types', [LeaveController::class, 'storeType']);
    Route::put('leave/types/{type}', [LeaveController::class, 'updateType']);
    Route::delete('leave/types/{type}', [LeaveController::class, 'destroyType']);
    Route::post('leave/{leave}/cancel', [LeaveController::class, 'cancel'])->whereNumber('leave');
    Route::post('leave/{leave}/decide', [LeaveController::class, 'decide'])->whereNumber('leave');
    Route::get('holidays', [HolidayController::class, 'year']);
    Route::post('holidays', [HolidayController::class, 'store']);
    Route::put('holidays/{holiday}', [HolidayController::class, 'update']);
    Route::delete('holidays/{holiday}', [HolidayController::class, 'destroy']);
    Route::post('holidays/{holiday}/pick', [HolidayController::class, 'pick']);
    Route::prefix('attendance-edit')->group(function (): void {
        Route::get('month', [\App\Http\Controllers\Api\AttendanceEditController::class, 'month']);
        Route::get('{user}/history', [\App\Http\Controllers\Api\AttendanceEditController::class, 'history']);
        Route::post('{user}/mark', [\App\Http\Controllers\Api\AttendanceEditController::class, 'mark']);
        Route::post('{user}/times', [\App\Http\Controllers\Api\AttendanceEditController::class, 'times']);
        Route::post('{user}/leave', [\App\Http\Controllers\Api\AttendanceEditController::class, 'leave']);
    });
    Route::prefix('salary')->group(function (): void {
        Route::get('month', [SalaryController::class, 'month']);
        Route::get('structures', [SalaryController::class, 'structures']);
        Route::get('user/{user}', [SalaryController::class, 'forUser']);
        Route::put('ctc/{user}', [SalaryController::class, 'setCtc']);
        Route::get('ctc-requests', [SalaryController::class, 'ctcRequests']);
        Route::post('ctc-requests/{ctcRequest}', [SalaryController::class, 'decideCtc']);
        Route::put('bank/{user}', [SalaryController::class, 'saveBank']);
        Route::get('advances', [SalaryController::class, 'advances']);
        Route::post('advances', [SalaryController::class, 'addAdvance']);
        Route::delete('advances/{advance}', [SalaryController::class, 'removeAdvance']);
        Route::put('cuts', [SalaryController::class, 'setCut']);
        Route::post('approve', [SalaryController::class, 'approve']);
        Route::post('send-back', [SalaryController::class, 'sendBack']);
    });
    Route::prefix('team')->group(function (): void {
        Route::get('today', [TeamController::class, 'today']);
        Route::get('register', [TeamController::class, 'register']);
        Route::get('work', [TeamController::class, 'work']);
        Route::get('logins', [TeamController::class, 'logins']);
        Route::post('sessions/{session}/sign-out', [TeamController::class, 'signOut']);
        Route::post('users/{user}/sign-out', [TeamController::class, 'signOutUser']);
        Route::get('users/{user}/devices', [TeamController::class, 'devices']);
        Route::get('users/{user}/login-lock', [TeamController::class, 'loginLock']);
        Route::post('users/{user}/unlock-login', [TeamController::class, 'unlockLogin']);
        Route::get('users/{user}', [TeamController::class, 'user']);
        Route::get('corrections', [TeamController::class, 'corrections']);
        Route::post('corrections/{correction}', [TeamController::class, 'decideCorrection']);
        Route::get('settings', [TeamController::class, 'settings']);
        Route::put('settings', [TeamController::class, 'saveSettings']);
    });


    Route::get('reports/{type}/{id}/print', [ReportController::class, 'printReport']);
    Route::get('due-reports', [DueReportsController::class, 'index']);
    Route::get('final-reports', [FinalReportsController::class, 'index']);
    Route::get('final-reports/export', [FinalReportsController::class, 'export']);
    Route::delete('final-reports/{id}', [FinalReportsController::class, 'destroy']);

    Route::get('ulr-links/dropdown', [UlrLinkController::class, 'dropdown']);
    Route::apiResource('ulr-links', UlrLinkController::class)->only(['index', 'store', 'update', 'destroy']);
    Route::get('ulr-links/export', [UlrLinkController::class, 'export']);
    Route::get('ulr-links/register', [UlrLinkController::class, 'register']);
    Route::post('ulr-links/client-details', [UlrLinkController::class, 'getClientDetails']);
    Route::post('ulr-links/import', [UlrLinkController::class, 'importPool']);

    Route::apiResource('stores', StoreController::class)->only(['index', 'store', 'update', 'destroy']);

    Route::get('address-book', [MailController::class, 'addressBook'])->middleware('throttle:30,1');
    Route::prefix('mail')->group(function (): void {
        Route::get('unread', [MailController::class, 'unread']);
        Route::get('access', [MailController::class, 'access']);
        Route::put('access/{user}', [MailController::class, 'setAccess'])->whereNumber('user');
        Route::get('accounts', [MailAccountController::class, 'index']);
        Route::post('accounts', [MailAccountController::class, 'store'])->middleware('throttle:20,1');
        Route::get('accounts/{account}', [MailAccountController::class, 'show'])->whereNumber('account');
        Route::put('accounts/{account}', [MailAccountController::class, 'update'])->whereNumber('account')->middleware('throttle:20,1');
        Route::delete('accounts/{account}', [MailAccountController::class, 'destroy'])->whereNumber('account');
        Route::get('folders', [MailController::class, 'folders']);
        Route::get('messages', [MailController::class, 'messages']);
        Route::get('messages/{uid}', [MailController::class, 'show'])->whereNumber('uid');
        Route::get('messages/{uid}/attachments/{part}', [MailController::class, 'attachment'])->whereNumber('uid')->where('part', '[0-9.]+');
        Route::delete('messages/{uid}', [MailController::class, 'destroy'])->whereNumber('uid');
        Route::post('messages/{uid}/flags', [MailController::class, 'flags'])->whereNumber('uid');
        Route::post('messages/{uid}/move', [MailController::class, 'move'])->whereNumber('uid');
        Route::post('send', [MailController::class, 'send']);
        Route::post('drafts', [MailController::class, 'saveDraft']);
        Route::get('outbox/{outbox}', [MailController::class, 'outbox'])->whereNumber('outbox');
        Route::post('outbox/{outbox}/run', [MailController::class, 'runOutbox'])->whereNumber('outbox');
        Route::delete('outbox/{outbox}', [MailController::class, 'cancelOutbox'])->whereNumber('outbox');
        Route::get('texts', [MailController::class, 'texts']);
        Route::post('texts', [MailController::class, 'saveText']);
        Route::delete('texts/{text}', [MailController::class, 'deleteText'])->whereNumber('text');
        Route::get('for-document', [MailController::class, 'forDocument']);
        Route::get('document-counts', [MailController::class, 'documentCounts']);
        Route::get('locate', [MailController::class, 'locate']);
    });
    Route::post('tenders/import', [TenderController::class, 'import']);
    Route::get('tenders/{tender}/summary', [TenderController::class, 'summary']);
    Route::get('tenders/{tender}/documents/{n}', [TenderController::class, 'document'])->whereNumber('n');
    Route::post('tenders/{tender}/checklist', [TenderController::class, 'checkDocument']);
    Route::prefix('tender-analyses')->group(function (): void {
        Route::get('/', [TenderAnalysisController::class, 'index']);
        Route::post('/', [TenderAnalysisController::class, 'store'])->middleware('throttle:20,1');
        Route::get('{analysis}', [TenderAnalysisController::class, 'show'])->whereNumber('analysis');
        Route::post('{analysis}/run', [TenderAnalysisController::class, 'run'])->whereNumber('analysis');
        Route::post('{analysis}/retry', [TenderAnalysisController::class, 'retry'])->whereNumber('analysis');
        Route::post('{analysis}/attach', [TenderAnalysisController::class, 'attach'])->whereNumber('analysis');
        Route::delete('{analysis}', [TenderAnalysisController::class, 'destroy'])->whereNumber('analysis');
    });
    Route::apiResource('tenders', TenderController::class)->only(['index', 'store', 'update', 'destroy']);

    Route::get('reports/{type}/export', [ReportController::class, 'export']);

    Route::get('dashboard/cash-summary', [DashboardController::class, 'cashSummary']);
    Route::get('dashboard/yearly-report', [DashboardController::class, 'yearlyReport']);

    Route::prefix('workflow')->middleware('permission:manage_workflows')->group(function (): void {
        Route::post('seed', [WorkflowTemplateController::class, 'seed']);
        Route::apiResource('templates', WorkflowTemplateController::class)->only(['index', 'store', 'show', 'update', 'destroy']);

        Route::get('templates/{workflowTemplate}/stages', [WorkflowStageController::class, 'index']);
        Route::post('templates/{workflowTemplate}/stages', [WorkflowStageController::class, 'store']);
        Route::get('stages/{workflowStage}', [WorkflowStageController::class, 'show']);
        Route::put('stages/{workflowStage}', [WorkflowStageController::class, 'update']);
        Route::delete('stages/{workflowStage}', [WorkflowStageController::class, 'destroy']);

        Route::get('templates/{workflowTemplate}/transitions', [WorkflowTransitionController::class, 'index']);
        Route::post('templates/{workflowTemplate}/transitions', [WorkflowTransitionController::class, 'store']);
        Route::get('transitions/{workflowTransition}', [WorkflowTransitionController::class, 'show']);
        Route::put('transitions/{workflowTransition}', [WorkflowTransitionController::class, 'update']);
        Route::delete('transitions/{workflowTransition}', [WorkflowTransitionController::class, 'destroy']);
    });

    Route::prefix('jobs')->group(function (): void {
        Route::get('/', [JobController::class, 'index']);
        Route::post('/', [JobController::class, 'store']);
        Route::get('sla-summary', [JobController::class, 'slaSummary']);
        Route::post('link-registration', [JobController::class, 'linkRegistration']);
        Route::get('{job}', [JobController::class, 'show']);
        Route::put('{job}', [JobController::class, 'update']);
        Route::delete('{job}', [JobController::class, 'destroy']);
        Route::post('{job}/transition', [JobController::class, 'transition']);
        Route::get('{job}/allowed-transitions', [JobController::class, 'allowedTransitions']);
        Route::post('{job}/return-to-stage', [JobController::class, 'returnToStage']);
        Route::post('{job}/assign', [JobController::class, 'assign']);
        Route::post('{job}/cancel', [JobController::class, 'cancel']);
        Route::get('{job}/timeline', [JobController::class, 'timeline']);
        Route::get('{job}/assignments', [JobAssignmentController::class, 'index']);
        Route::post('{job}/assignments', [JobAssignmentController::class, 'store']);
        Route::put('assignments/{jobAssignment}', [JobAssignmentController::class, 'update']);
        Route::delete('assignments/{jobAssignment}', [JobAssignmentController::class, 'destroy']);
        Route::get('{job}/reports', [ReportWorkflowController::class, 'jobReports']);
        Route::post('{job}/reports/draft', [ReportWorkflowController::class, 'createDraft'])->middleware('stage.permission:stage.report-draft');
        Route::get('{job}/samples', [SampleController::class, 'index']);
        Route::post('{job}/samples', [SampleController::class, 'store'])->middleware('stage.permission:stage.sample-received');
        Route::get('{job}/billing', [BillingController::class, 'jobBilling']);
        Route::get('{job}/invoices', [InvoiceController::class, 'jobInvoices']);
        Route::get('{job}/dispatches', [DispatchController::class, 'jobDispatches']);
        Route::get('{job}/test-results', [TestResultController::class, 'index']);
        Route::post('{job}/test-results', [TestResultController::class, 'store']);
        Route::post('{job}/test-results/batch', [TestResultController::class, 'batchStore']);
    });

    Route::put('samples/{sample}', [SampleController::class, 'update']);
    Route::delete('samples/{sample}', [SampleController::class, 'destroy']);
    Route::put('test-results/{testResult}', [TestResultController::class, 'update']);
    Route::delete('test-results/{testResult}', [TestResultController::class, 'destroy']);

    Route::prefix('report-workflow')->group(function (): void {
        Route::post('{report}/observations', [ReportWorkflowController::class, 'saveObservations']);
        Route::post('{report}/submit', [ReportWorkflowController::class, 'submitForReview']);
        Route::post('{report}/approve', [ReportWorkflowController::class, 'approve']);
        Route::post('{report}/request-correction', [ReportWorkflowController::class, 'requestCorrection']);
        Route::post('{report}/lock', [ReportWorkflowController::class, 'lock']);
        Route::get('{report}/review-history', [ReportWorkflowController::class, 'reviewHistory']);
    });

    Route::prefix('permissions')->middleware('permission:manage_permissions')->group(function (): void {
        Route::get('/', [PermissionController::class, 'index']);
        Route::post('seed', [PermissionController::class, 'seed']);
        Route::get('roles/{role}', [PermissionController::class, 'rolePermissions']);
        Route::post('roles/{role}/sync', [PermissionController::class, 'syncRolePermissions']);
        Route::post('users/assign', [PermissionController::class, 'assignToUser']);
        Route::get('users/{userId}', [PermissionController::class, 'userPermissions']);
    });

    Route::prefix('documents')->group(function (): void {
        Route::get('/', [DocumentController::class, 'index']);
        Route::post('/', [DocumentController::class, 'store']);
        Route::post('bulk', [DocumentController::class, 'bulkStore']);
        Route::get('search', [DocumentController::class, 'search']);
        Route::get('categories/tree', [DocumentCategoryController::class, 'tree']);
        Route::get('categories', [DocumentCategoryController::class, 'index']);
        Route::post('categories', [DocumentCategoryController::class, 'store']);
        Route::get('categories/{documentCategory}', [DocumentCategoryController::class, 'show']);
        Route::put('categories/{documentCategory}', [DocumentCategoryController::class, 'update']);
        Route::delete('categories/{documentCategory}', [DocumentCategoryController::class, 'destroy']);
        Route::get('{document}', [DocumentController::class, 'show']);
        Route::put('{document}', [DocumentController::class, 'update']);
        Route::delete('{document}', [DocumentController::class, 'destroy']);
        Route::post('{document}/versions', [DocumentController::class, 'uploadVersion']);
        Route::get('{document}/download/{versionId?}', [DocumentController::class, 'download']);
        Route::get('{document}/preview', [DocumentController::class, 'preview']);
        Route::get('{document}/downloads', [DocumentController::class, 'downloadHistory']);
    });

    Route::prefix('clients')->group(function (): void {
        Route::get('/', [ClientController::class, 'index']);
        Route::post('/', [ClientController::class, 'store']);
        Route::get('search', [ClientController::class, 'search']);
        Route::get('list', [ClientController::class, 'list']);
        Route::get('analytics', [ClientController::class, 'analytics']);
        Route::post('migrate', [ClientController::class, 'migrateFromRegistrations']);
        Route::get('{client}', [ClientController::class, 'show']);
        Route::put('{client}', [ClientController::class, 'update']);
        Route::delete('{client}', [ClientController::class, 'destroy']);

        Route::post('{client}/contacts', [ClientController::class, 'storeContact']);
        Route::put('{client}/contacts/{contact}', [ClientController::class, 'updateContact']);
        Route::delete('{client}/contacts/{contact}', [ClientController::class, 'destroyContact']);

        Route::post('{client}/communications', [ClientController::class, 'storeCommunication']);
        Route::get('{client}/communications', [ClientController::class, 'communications']);
    });

    Route::prefix('departments')->group(function (): void {
        Route::get('/', [DepartmentController::class, 'index']); Route::post('/', [DepartmentController::class, 'store']);
        Route::get('list', [DepartmentController::class, 'list']); Route::get('{department}', [DepartmentController::class, 'show']);
        Route::put('{department}', [DepartmentController::class, 'update']); Route::delete('{department}', [DepartmentController::class, 'destroy']);
    });
    Route::prefix('designations')->group(function (): void {
        Route::get('/', [DesignationController::class, 'index']); Route::post('/', [DesignationController::class, 'store']);
        Route::get('list', [DesignationController::class, 'list']); Route::get('{designation}', [DesignationController::class, 'show']);
        Route::put('{designation}', [DesignationController::class, 'update']); Route::delete('{designation}', [DesignationController::class, 'destroy']);
    });
    Route::prefix('test-categories')->group(function (): void {
        Route::get('/', [TestCategoryController::class, 'index']); Route::post('/', [TestCategoryController::class, 'store']);
        Route::get('list', [TestCategoryController::class, 'list']); Route::get('{testCategory}', [TestCategoryController::class, 'show']);
        Route::put('{testCategory}', [TestCategoryController::class, 'update']); Route::delete('{testCategory}', [TestCategoryController::class, 'destroy']);
    });
    Route::prefix('tests')->group(function (): void {
        Route::get('/', [TestController::class, 'index']); Route::post('/', [TestController::class, 'store']);
        Route::get('list', [TestController::class, 'list']); Route::get('{test}', [TestController::class, 'show']);
        Route::put('{test}', [TestController::class, 'update']); Route::delete('{test}', [TestController::class, 'destroy']);
    });
    Route::prefix('test-standards')->group(function (): void {
        Route::get('/', [TestStandardController::class, 'index']); Route::post('/', [TestStandardController::class, 'store']);
        Route::put('{testStandard}', [TestStandardController::class, 'update']); Route::delete('{testStandard}', [TestStandardController::class, 'destroy']);
    });
    Route::prefix('test-methods')->group(function (): void {
        Route::get('/', [TestMethodController::class, 'index']); Route::post('/', [TestMethodController::class, 'store']);
        Route::put('{testMethod}', [TestMethodController::class, 'update']); Route::delete('{testMethod}', [TestMethodController::class, 'destroy']);
    });
    // Equipment register, log sheets, calibration
    Route::prefix('equipment')->group(function (): void {
        Route::get('/', [EquipmentController::class, 'index']);
        Route::post('/', [EquipmentController::class, 'store']);
        Route::put('logs/{log}', [EquipmentController::class, 'updateLog']);
        Route::delete('logs/{log}', [EquipmentController::class, 'deleteLog']);
        Route::delete('calibrations/{calibration}', [EquipmentController::class, 'deleteCalibration']);
        Route::put('{equipment}', [EquipmentController::class, 'update']);
        Route::delete('{equipment}', [EquipmentController::class, 'destroy']);
        Route::get('{equipment}/logs', [EquipmentController::class, 'logs']);
        Route::post('{equipment}/logs', [EquipmentController::class, 'addLog']);
        Route::get('{equipment}/calibrations', [EquipmentController::class, 'calibrations']);
        Route::post('{equipment}/calibrations', [EquipmentController::class, 'addCalibration']);
    });
    // HR letters and salary slips
    Route::prefix('hr-letters')->group(function (): void {
        Route::get('/', [HrLetterController::class, 'index']);
        Route::post('/', [HrLetterController::class, 'store']);
        Route::get('salary-slips', [HrLetterController::class, 'salarySlips']);
        Route::put('{letter}', [HrLetterController::class, 'update']);
        Route::delete('{letter}', [HrLetterController::class, 'destroy']);
    });
    Route::prefix('vendors')->group(function (): void {
        Route::get('/', [VendorController::class, 'index']); Route::post('/', [VendorController::class, 'store']);
        Route::get('list', [VendorController::class, 'list']); Route::get('{vendor}', [VendorController::class, 'show']);
        Route::put('{vendor}', [VendorController::class, 'update']); Route::delete('{vendor}', [VendorController::class, 'destroy']);
        Route::post('{vendor}/approve', [VendorController::class, 'approve']);
    });
    Route::prefix('vendor-contacts')->group(function (): void {
        Route::get('/', [VendorContactController::class, 'index']); Route::post('/', [VendorContactController::class, 'store']);
        Route::put('{vendorContact}', [VendorContactController::class, 'update']); Route::delete('{vendorContact}', [VendorContactController::class, 'destroy']);
    });
    Route::prefix('vendor-services')->group(function (): void {
        Route::get('/', [VendorServiceController::class, 'index']); Route::post('/', [VendorServiceController::class, 'store']);
        Route::put('{vendorService}', [VendorServiceController::class, 'update']); Route::delete('{vendorService}', [VendorServiceController::class, 'destroy']);
    });
    Route::prefix('technical-reviews')->group(function (): void {
        Route::get('/', [TechnicalReviewController::class, 'index']); Route::post('/', [TechnicalReviewController::class, 'store']);
        Route::get('{technicalReview}', [TechnicalReviewController::class, 'show']);
        Route::put('{technicalReview}', [TechnicalReviewController::class, 'update']); Route::delete('{technicalReview}', [TechnicalReviewController::class, 'destroy']);
    });
    Route::prefix('client-documents')->group(function (): void {
        Route::get('/', [ClientDocumentController::class, 'index']); Route::post('/', [ClientDocumentController::class, 'store']);
        Route::delete('{clientDocument}', [ClientDocumentController::class, 'destroy']);
    });
    Route::prefix('client-management')->group(function (): void {
        Route::put('{client}/addresses', [ClientManagementController::class, 'updateAddresses']);
    });

    Route::get('ai-providers', [AiProviderController::class, 'index']);
    Route::put('ai-providers', [AiProviderController::class, 'update']);
    Route::post('ai-providers/{provider}/test', [AiProviderController::class, 'test'])->middleware('throttle:20,1');

    Route::prefix('inquiries')->group(function (): void {
        Route::get('/', [InquiryController::class, 'index']);
        Route::post('/', [InquiryController::class, 'store']);
        Route::get('{inquiry}', [InquiryController::class, 'show']);
        Route::put('{inquiry}', [InquiryController::class, 'update']);
        Route::delete('{inquiry}', [InquiryController::class, 'destroy']);
        Route::post('{inquiry}/activities', [InquiryController::class, 'logActivity']);
        Route::post('{inquiry}/files', [InquiryController::class, 'addFile'])->middleware('throttle:60,1');
        Route::get('{inquiry}/files/{file}', [InquiryController::class, 'file']);
        Route::delete('{inquiry}/files/{file}', [InquiryController::class, 'removeFile']);
    });

    Route::post('proposals/questions', [ProposalController::class, 'questions'])->middleware('throttle:20,1');
    Route::post('proposals/generate', [ProposalController::class, 'generate'])->middleware('throttle:20,1');
    Route::get('company-knowledge', [CompanyKnowledgeController::class, 'index']);
    Route::post('company-knowledge', [CompanyKnowledgeController::class, 'store']);
    Route::post('company-knowledge/refresh', [CompanyKnowledgeController::class, 'refresh'])->middleware('throttle:5,1');
    Route::put('company-knowledge/{knowledge}', [CompanyKnowledgeController::class, 'update']);
    Route::post('company-knowledge/{knowledge}/decide', [CompanyKnowledgeController::class, 'decide']);
    Route::delete('company-knowledge/{knowledge}', [CompanyKnowledgeController::class, 'destroy']);
    Route::apiResource('proposals', ProposalController::class);

    // PMC (below Tenders): PMC projects and their Daily Progress Reports
    Route::get('pmc', [\App\Http\Controllers\Api\PmcController::class, 'index']);
    Route::get('pmc/home', [\App\Http\Controllers\Api\PmcController::class, 'home']);
    Route::post('pmc/geo-link', [\App\Http\Controllers\Api\PmcController::class, 'geoLink'])->middleware('throttle:20,1');
    Route::post('pmc/projects', [\App\Http\Controllers\Api\PmcController::class, 'saveProject']);
    Route::put('pmc/projects/{pmcProject}', [\App\Http\Controllers\Api\PmcController::class, 'saveProject']);
    Route::delete('pmc/projects/{pmcProject}', [\App\Http\Controllers\Api\PmcController::class, 'destroyProject']);
    Route::get('pmc/projects/{pmcProject}/reports', [\App\Http\Controllers\Api\PmcController::class, 'reports']);
    Route::get('pmc/projects/{pmcProject}/materials', [\App\Http\Controllers\Api\PmcController::class, 'materials']);
    Route::get('pmc/projects/{pmcProject}/present', [\App\Http\Controllers\Api\PmcController::class, 'present']);
    // Weekly Progress Reports (Monday to Sunday), filled from the week's approved DPRs
    Route::get('pmc/projects/{pmcProject}/weekly', [\App\Http\Controllers\Api\PmcWeeklyController::class, 'index']);
    Route::get('pmc/projects/{pmcProject}/week-dprs', [\App\Http\Controllers\Api\PmcWeeklyController::class, 'weekDprs']);
    Route::post('pmc/projects/{pmcProject}/weekly-fill', [\App\Http\Controllers\Api\PmcWeeklyController::class, 'fill']);
    Route::post('pmc/weekly', [\App\Http\Controllers\Api\PmcWeeklyController::class, 'store']);
    Route::get('pmc/weekly/{pmcWeeklyReport}', [\App\Http\Controllers\Api\PmcWeeklyController::class, 'show']);
    Route::put('pmc/weekly/{pmcWeeklyReport}', [\App\Http\Controllers\Api\PmcWeeklyController::class, 'update']);
    Route::delete('pmc/weekly/{pmcWeeklyReport}', [\App\Http\Controllers\Api\PmcWeeklyController::class, 'destroy']);
    Route::post('pmc/weekly/{pmcWeeklyReport}/submit', [\App\Http\Controllers\Api\PmcWeeklyController::class, 'submit']);
    Route::post('pmc/weekly/{pmcWeeklyReport}/approve', [\App\Http\Controllers\Api\PmcWeeklyController::class, 'approve']);
    Route::post('pmc/weekly/{pmcWeeklyReport}/send-back', [\App\Http\Controllers\Api\PmcWeeklyController::class, 'sendBack']);
    // Senior PM Site Visit Reports: made and finalised by those who check the project's reports
    Route::get('pmc/projects/{pmcProject}/monthly', [\App\Http\Controllers\Api\PmcMonthlyController::class, 'index']);
    Route::post('pmc/projects/{pmcProject}/monthly-fill', [\App\Http\Controllers\Api\PmcMonthlyController::class, 'fill']);
    Route::post('pmc/monthly', [\App\Http\Controllers\Api\PmcMonthlyController::class, 'store']);
    Route::get('pmc/monthly/{pmcMonthlyReport}', [\App\Http\Controllers\Api\PmcMonthlyController::class, 'show']);
    Route::put('pmc/monthly/{pmcMonthlyReport}', [\App\Http\Controllers\Api\PmcMonthlyController::class, 'update']);
    Route::delete('pmc/monthly/{pmcMonthlyReport}', [\App\Http\Controllers\Api\PmcMonthlyController::class, 'destroy']);
    Route::post('pmc/monthly/{pmcMonthlyReport}/submit', [\App\Http\Controllers\Api\PmcMonthlyController::class, 'submit']);
    Route::post('pmc/monthly/{pmcMonthlyReport}/approve', [\App\Http\Controllers\Api\PmcMonthlyController::class, 'approve']);
    Route::post('pmc/monthly/{pmcMonthlyReport}/send-back', [\App\Http\Controllers\Api\PmcMonthlyController::class, 'sendBack']);
    Route::get('pmc/projects/{pmcProject}/pour-cards', [\App\Http\Controllers\Api\PmcPourCardController::class, 'index']);
    Route::post('pmc/pour-cards', [\App\Http\Controllers\Api\PmcPourCardController::class, 'store']);
    Route::get('pmc/pour-cards/{pmcPourCard}', [\App\Http\Controllers\Api\PmcPourCardController::class, 'show']);
    Route::put('pmc/pour-cards/{pmcPourCard}', [\App\Http\Controllers\Api\PmcPourCardController::class, 'update']);
    Route::delete('pmc/pour-cards/{pmcPourCard}', [\App\Http\Controllers\Api\PmcPourCardController::class, 'destroy']);
    Route::post('pmc/pour-cards/{pmcPourCard}/submit', [\App\Http\Controllers\Api\PmcPourCardController::class, 'submit']);
    Route::post('pmc/pour-cards/{pmcPourCard}/decide', [\App\Http\Controllers\Api\PmcPourCardController::class, 'decide']);
    Route::post('pmc/pour-cards/{pmcPourCard}/poured', [\App\Http\Controllers\Api\PmcPourCardController::class, 'poured']);
    Route::post('pmc/pour-cards/{pmcPourCard}/close', [\App\Http\Controllers\Api\PmcPourCardController::class, 'close']);
    Route::get('pmc/projects/{pmcProject}/visits', [\App\Http\Controllers\Api\PmcVisitController::class, 'index']);
    Route::get('pmc/projects/{pmcProject}/visit-start', [\App\Http\Controllers\Api\PmcVisitController::class, 'start']);
    Route::post('pmc/visits', [\App\Http\Controllers\Api\PmcVisitController::class, 'store']);
    Route::get('pmc/visits/{pmcVisitReport}', [\App\Http\Controllers\Api\PmcVisitController::class, 'show']);
    Route::put('pmc/visits/{pmcVisitReport}', [\App\Http\Controllers\Api\PmcVisitController::class, 'update']);
    Route::delete('pmc/visits/{pmcVisitReport}', [\App\Http\Controllers\Api\PmcVisitController::class, 'destroy']);
    Route::post('pmc/visits/{pmcVisitReport}/finalise', [\App\Http\Controllers\Api\PmcVisitController::class, 'finalise']);
    Route::get('pmc/visits/{pmcVisitReport}/files/{name}', [\App\Http\Controllers\Api\PmcVisitController::class, 'file']);
    Route::get('pmc/projects/{pmcProject}/schedule', [\App\Http\Controllers\Api\PmcScheduleController::class, 'index']);
    Route::get('pmc/projects/{pmcProject}/schedule-activities', [\App\Http\Controllers\Api\PmcScheduleController::class, 'activities']);
    Route::get('pmc/projects/{pmcProject}/schedule-actuals', [\App\Http\Controllers\Api\PmcScheduleController::class, 'actuals']);
    Route::post('pmc/projects/{pmcProject}/schedule-import', [\App\Http\Controllers\Api\PmcScheduleController::class, 'import']);
    Route::post('pmc/schedule', [\App\Http\Controllers\Api\PmcScheduleController::class, 'store']);
    Route::get('pmc/schedule/{pmcScheduleUpdate}', [\App\Http\Controllers\Api\PmcScheduleController::class, 'show']);
    Route::put('pmc/schedule/{pmcScheduleUpdate}', [\App\Http\Controllers\Api\PmcScheduleController::class, 'update']);
    Route::delete('pmc/schedule/{pmcScheduleUpdate}', [\App\Http\Controllers\Api\PmcScheduleController::class, 'destroy']);
    Route::post('pmc/schedule/{pmcScheduleUpdate}/submit', [\App\Http\Controllers\Api\PmcScheduleController::class, 'submit']);
    Route::post('pmc/schedule/{pmcScheduleUpdate}/approve', [\App\Http\Controllers\Api\PmcScheduleController::class, 'approve']);
    Route::post('pmc/schedule/{pmcScheduleUpdate}/send-back', [\App\Http\Controllers\Api\PmcScheduleController::class, 'sendBack']);
    Route::post('pmc/files', [\App\Http\Controllers\Api\PmcController::class, 'upload'])->middleware('throttle:60,1');
    Route::get('pmc/files/{name}', [\App\Http\Controllers\Api\PmcController::class, 'file']);
    Route::post('pmc/reports/{pmcReport}/submit', [\App\Http\Controllers\Api\PmcController::class, 'submit']);
    Route::post('pmc/reports/{pmcReport}/approve', [\App\Http\Controllers\Api\PmcController::class, 'approve']);
    Route::post('pmc/reports/{pmcReport}/send-back', [\App\Http\Controllers\Api\PmcController::class, 'sendBack']);
    Route::post('pmc/reports/{pmcReport}/unapprove', [\App\Http\Controllers\Api\PmcController::class, 'unapprove']);
    Route::post('pmc/reports/{pmcReport}/comments', [\App\Http\Controllers\Api\PmcController::class, 'comment'])->middleware('throttle:30,1');
    // Client portal (job role Client): their PMC projects' approved DPRs
    Route::get('client/home', [\App\Http\Controllers\Api\ClientPortalController::class, 'home']);
    Route::get('client/reports/{pmcReport}', [\App\Http\Controllers\Api\ClientPortalController::class, 'show']);
    Route::get('client/projects/{pmcProject}/photos', [\App\Http\Controllers\Api\ClientPortalController::class, 'photos']);
    Route::get('client/weekly/{pmcWeeklyReport}', [\App\Http\Controllers\Api\ClientPortalController::class, 'weekly']);
    Route::get('client/visits/{pmcVisitReport}', [\App\Http\Controllers\Api\ClientPortalController::class, 'visit']);
    Route::get('client/visits/{pmcVisitReport}/files/{name}', [\App\Http\Controllers\Api\ClientPortalController::class, 'visitFile']);
    Route::get('client/monthly/{pmcMonthlyReport}', [\App\Http\Controllers\Api\ClientPortalController::class, 'monthly']);
    Route::get('client/pour-cards/{pmcPourCard}', [\App\Http\Controllers\Api\ClientPortalController::class, 'pourCard']);
    Route::get('client/schedule/{pmcScheduleUpdate}', [\App\Http\Controllers\Api\ClientPortalController::class, 'schedule']);
    Route::post('client/reports/{pmcReport}/comments', [\App\Http\Controllers\Api\ClientPortalController::class, 'comment'])->middleware('throttle:30,1');
    Route::get('client/reports/{pmcReport}/files/{name}', [\App\Http\Controllers\Api\ClientPortalController::class, 'file']);
    Route::apiResource('pmc/reports', \App\Http\Controllers\Api\PmcController::class)->except(['index'])->parameters(['reports' => 'pmcReport'])->names('pmc.reports');

    // Business → NDT Report (short NDT reports and structural audits)
    Route::get('ndt-reports/next-number', [\App\Http\Controllers\Api\NdtReportController::class, 'nextNumber']);
    Route::get('ndt-reports/clients', [\App\Http\Controllers\Api\NdtReportController::class, 'clients']);
    Route::post('ndt-reports/files', [\App\Http\Controllers\Api\NdtReportController::class, 'upload'])->middleware('throttle:60,1');
    Route::get('ndt-reports/files/{name}', [\App\Http\Controllers\Api\NdtReportController::class, 'file']);
    Route::get('ndt-chapters', [\App\Http\Controllers\Api\NdtReportController::class, 'chapters']);
    // Reports → Site Data: saved Rebound Hammer / UPV site data sheets (same access as NDT Reports)
    Route::apiResource('site-sheets', \App\Http\Controllers\Api\SiteSheetController::class)->only(['index', 'store', 'update', 'destroy']);
    Route::post('ndt-chapters', [\App\Http\Controllers\Api\NdtReportController::class, 'saveChapter']);
    Route::put('ndt-chapters/{ndtChapter}', [\App\Http\Controllers\Api\NdtReportController::class, 'saveChapter']);
    Route::delete('ndt-chapters/{ndtChapter}', [\App\Http\Controllers\Api\NdtReportController::class, 'deleteChapter']);
    Route::apiResource('ndt-reports', \App\Http\Controllers\Api\NdtReportController::class)->parameters(['ndt-reports' => 'ndtReport']);

    // Business → Dispatch Letter (vetting of structural designs)
    Route::get('vetting-letters/next-number', [\App\Http\Controllers\Api\VettingLetterController::class, 'nextNumber']);
    Route::apiResource('vetting-letters', \App\Http\Controllers\Api\VettingLetterController::class)->parameters(['vetting-letters' => 'vettingLetter']);

    Route::get('bills/next-number', [BillController::class, 'nextNumber']);
    Route::get('bills/quotations', [BillController::class, 'quotations']);
    Route::get('bills/quotations/{quotation}', [BillController::class, 'fromQuotation']);
    Route::get('bills/billed-uids', [BillController::class, 'billedUids']);
    Route::get('bills/registration/{uid}', [BillController::class, 'fromRegistration'])->where('uid', '.*');
    Route::post('bills/{bill}/cancel', [BillController::class, 'cancel']);
    Route::post('bills/{bill}/restore', [BillController::class, 'restore']);
    Route::put('bills/{bill}/credit-note', [BillController::class, 'saveCreditNote']);
    Route::post('bills/credit-notes', [BillController::class, 'createCreditNote']);
    Route::post('bills/{bill}/approval', [BillController::class, 'decide']);
    Route::apiResource('bills', BillController::class);
    Route::get('performa-invoices/next-number', [PerformaInvoiceController::class, 'nextNumber']);
    Route::post('performa-invoices/{performa}/approval', [PerformaInvoiceController::class, 'decide']);
    Route::apiResource('performa-invoices', PerformaInvoiceController::class)->parameters(['performa-invoices' => 'performa']);

    Route::prefix('my-list')->group(function (): void {
        Route::get('/', [\App\Http\Controllers\Api\MyListController::class, 'index']);
        Route::post('/', [\App\Http\Controllers\Api\MyListController::class, 'store']);
        Route::get('month', [\App\Http\Controllers\Api\MyListController::class, 'month']);
        Route::post('reorder', [\App\Http\Controllers\Api\MyListController::class, 'reorder']);
        Route::put('{item}', [\App\Http\Controllers\Api\MyListController::class, 'update']);
        Route::delete('{item}', [\App\Http\Controllers\Api\MyListController::class, 'destroy']);
    });

    Route::prefix('meetings')->group(function (): void {
        Route::get('/', [\App\Http\Controllers\Api\MeetingController::class, 'index']);
        Route::post('/', [\App\Http\Controllers\Api\MeetingController::class, 'store']);
        Route::get('link-options', [\App\Http\Controllers\Api\MeetingController::class, 'linkOptions']);
        Route::get('{meeting}', [\App\Http\Controllers\Api\MeetingController::class, 'show']);
        Route::put('{meeting}', [\App\Http\Controllers\Api\MeetingController::class, 'update']);
        Route::delete('{meeting}', [\App\Http\Controllers\Api\MeetingController::class, 'destroy']);
        Route::get('{meeting}/mails', [\App\Http\Controllers\Api\MeetingController::class, 'mails']);
        Route::post('{meeting}/respond', [\App\Http\Controllers\Api\MeetingController::class, 'respond']);
        Route::post('{meeting}/attachments', [\App\Http\Controllers\Api\MeetingController::class, 'addAttachment'])->middleware('throttle:30,1');
        Route::get('{meeting}/attachments/{file}', [\App\Http\Controllers\Api\MeetingController::class, 'attachment']);
        Route::delete('{meeting}/attachments/{file}', [\App\Http\Controllers\Api\MeetingController::class, 'removeAttachment']);
    });

    Route::prefix('requests')->group(function (): void {
        Route::get('/', [\App\Http\Controllers\Api\StaffRequestController::class, 'index']);
        Route::post('/', [\App\Http\Controllers\Api\StaffRequestController::class, 'store'])->middleware('throttle:30,1');
        Route::post('{staffRequest}/decide', [\App\Http\Controllers\Api\StaffRequestController::class, 'decide']);
        Route::post('{staffRequest}/files', [\App\Http\Controllers\Api\StaffRequestController::class, 'addFile'])->middleware('throttle:30,1');
        Route::get('{staffRequest}/files/{file}', [\App\Http\Controllers\Api\StaffRequestController::class, 'file']);
    });

    Route::prefix('tasks')->group(function (): void {
        Route::get('/', [TaskController::class, 'index']);
        Route::post('/', [TaskController::class, 'store']);
        Route::get('repeats', [\App\Http\Controllers\Api\TaskRepeatController::class, 'index']);
        Route::post('repeats', [\App\Http\Controllers\Api\TaskRepeatController::class, 'store']);
        Route::put('repeats/{repeat}', [\App\Http\Controllers\Api\TaskRepeatController::class, 'update']);
        Route::delete('repeats/{repeat}', [\App\Http\Controllers\Api\TaskRepeatController::class, 'destroy']);
        Route::get('files/{file}', [TaskController::class, 'file']);
        Route::get('{task}', [TaskController::class, 'show']);
        Route::put('{task}', [TaskController::class, 'update']);
        Route::post('{task}/act', [TaskController::class, 'act']);
        Route::delete('{task}', [TaskController::class, 'destroy']);
    });

    Route::prefix('quotations')->group(function (): void {
        Route::get('/', [QuotationController::class, 'index']);
        Route::post('/', [QuotationController::class, 'store']);
        Route::get('next-number', [QuotationController::class, 'nextNumber']);
        Route::get('{quotation}', [QuotationController::class, 'show']);
        Route::put('{quotation}/status', [QuotationController::class, 'setStatus']);
        Route::post('{quotation}/approve', [QuotationController::class, 'approve']);
        Route::post('{quotation}/send-back', [QuotationController::class, 'sendBack']);
        Route::put('{quotation}', [QuotationController::class, 'update']);
        Route::delete('{quotation}', [QuotationController::class, 'destroy']);
        Route::get('{quotation}/print', [QuotationController::class, 'printDiv']);
        Route::post('{quotation}/convert-to-work-order', [QuotationController::class, 'convertToWorkOrder']);
        Route::post('{quotation}/convert-to-registration', [QuotationController::class, 'convertToRegistration']);
    });

    Route::prefix('work-orders')->group(function (): void {
        Route::get('/', [WorkOrderController::class, 'index']);
        Route::post('/', [WorkOrderController::class, 'store']);
        Route::get('{workOrder}', [WorkOrderController::class, 'show']);
        Route::put('{workOrder}', [WorkOrderController::class, 'update']);
        Route::delete('{workOrder}', [WorkOrderController::class, 'destroy']);
        Route::get('{workOrder}/print', [WorkOrderController::class, 'printDiv']);
    });

    Route::prefix('dispatches')->group(function (): void {
        Route::get('/', [DispatchController::class, 'index']);
        Route::post('/', [DispatchController::class, 'store']);
        Route::get('{dispatch}', [DispatchController::class, 'show']);
        Route::put('{dispatch}', [DispatchController::class, 'update']);
        Route::delete('{dispatch}', [DispatchController::class, 'destroy']);
    });

    Route::prefix('outsource')->group(function (): void {
        Route::get('/', [OutsourceAssignmentController::class, 'index']);
        Route::post('/', [OutsourceAssignmentController::class, 'store']);
        Route::get('{outsourceAssignment}', [OutsourceAssignmentController::class, 'show']);
        Route::put('{outsourceAssignment}', [OutsourceAssignmentController::class, 'update']);
        Route::delete('{outsourceAssignment}', [OutsourceAssignmentController::class, 'destroy']);
        Route::post('{outsourceAssignment}/upload-vendor-report', [OutsourceAssignmentController::class, 'uploadVendorReport']);
    });

    Route::prefix('analytics')->group(function (): void {
        Route::get('summary', [AnalyticsController::class, 'summary']);
        Route::get('export/{type}', [AnalyticsController::class, 'exportCsv']);
    });
});
