<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Facade;
use Throwable;

/**
 * What the page needs when it opens, in one request instead of about ten at the same moment (each of those took a
 * process on the server, and the hosting allows 25 at once). Each part runs the same route as before, with the same
 * middleware and permission checks, inside this one process; a part the user may not see is not asked at all.
 */
class BootstrapController extends Controller
{
    /** name => path, as the page asked them one by one before */
    private const PARTS = [
        'me' => '/api/me',
        'summary' => '/api/dashboard/summary',
        'roles' => '/api/roles',
        'users' => '/api/users',
        'registrations' => '/api/registrations',
        'billing_due' => '/api/billing/due',
        'sessions' => '/api/sessions',
        'notifications' => '/api/notifications/feed',
        'attendance' => '/api/attendance/status',
        'push' => '/api/push/config',
        'my_tasks' => '/api/tasks?scope=mine&status=open',
    ];

    /** Job roles Staff and PMC have a few pages only (LimitAttendanceStaff refuses the rest) */
    private const NOT_FOR_STAFF = ['summary', 'roles', 'users', 'registrations', 'billing_due'];

    public function __invoke(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $refused = [
            ...($user->isAttendanceStaff() || $user->isPmc() ? self::NOT_FOR_STAFF : []),
            // Client portal: no attendance or tasks either
            ...($user->isClient() ? [...self::NOT_FOR_STAFF, 'attendance', 'my_tasks'] : []),
            ...($user->hasPermissionTo('view_roles') ? [] : ['roles']),
            ...($user->hasPermissionTo('view_users') ? [] : ['users']),
        ];

        $parts = [];
        foreach (self::PARTS as $name => $path) {
            $parts[$name] = in_array($name, $refused, true) ? ['status' => 403, 'body' => null] : $this->part($request, $path);
        }

        return response()->json(['parts' => $parts], 200, [], JSON_INVALID_UTF8_SUBSTITUTE);
    }

    /** @return array{status: int, body: mixed} */
    private function part(Request $request, string $path): array
    {
        $original = app('request');
        try {
            $query = [];
            parse_str((string) parse_url($path, PHP_URL_QUERY), $query);
            $sub = Request::create((string) parse_url($path, PHP_URL_PATH), 'GET', $query, $request->cookies->all(), [], $request->server->all());
            $sub->headers->replace($request->headers->all());
            $sub->headers->set('Accept', 'application/json');
            $response = app(Kernel::class)->handle($sub);
            $body = json_decode((string) $response->getContent(), true);

            return ['status' => $response->getStatusCode(), 'body' => $body];
        } catch (Throwable $e) {
            report($e);

            return ['status' => 500, 'body' => null];
        } finally {
            // Back to this request for whatever runs after
            app()->instance('request', $original);
            Facade::clearResolvedInstance('request');
        }
    }
}
