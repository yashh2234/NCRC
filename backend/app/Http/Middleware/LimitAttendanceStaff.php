<?php

namespace App\Http\Middleware;

use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Job role "Staff": only their own attendance, leave and the holiday calendar (plus signing in and out, their
 * notifications and the phone app's alerts). Job role "PMC": check in / out, tasks and PMC instead. Job role
 * "Client": the client portal only (client/*).
 * Every other call is refused, whatever the page shows.
 */
class LimitAttendanceStaff
{
    /** Signing in and out, the profile, notifications and alerts: both roles */
    private const BASIC = [
        'me', 'bootstrap', 'logout', 'auth/change-password', 'auth/profile', 'sessions', 'sessions/*',
        'notifications', 'notifications/*', 'push/*', 'mobile/prefs',
    ];

    /** Job role Staff. method => path patterns (without "api/"; * stops at a slash) */
    private const STAFF = [
        '*' => ['attendance/*'],
        'GET' => ['leave', 'leave/preview', 'holidays', 'home-dashboard'],
        'POST' => ['leave', 'leave/*/cancel', 'holidays/*/pick'],
    ];

    /** Job role PMC */
    private const PMC = [
        // Mail: the PMC team mailbox (pmc@namotech.in), checked again in MailController
        '*' => ['tasks', 'tasks/*', 'tasks/*/*', 'pmc', 'pmc/*', 'pmc/*/*', 'pmc/*/*/*', 'pmc/*/*/*/*', 'mail/*', 'mail/*/*', 'mail/*/*/*', 'mail/*/*/*/*'],
        'GET' => ['attendance/status', 'users/assignable', 'users/availability'],
        'POST' => ['attendance/punch'],
    ];

    /** Job role Client: the client portal */
    private const CLIENT = [
        '*' => ['client/*', 'client/*/*', 'client/*/*/*', 'client/*/*/*/*'],
    ];

    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        $allowed = match (true) {
            ! $user instanceof User => null,
            $user->isAttendanceStaff() => self::STAFF,
            $user->isPmc() => self::PMC,
            $user->isClient() => self::CLIENT,
            default => null,
        };
        if ($allowed === null) {
            return $next($request);
        }

        $patterns = [...self::BASIC, ...$allowed['*'], ...($allowed[$request->method()] ?? [])];
        $path = preg_replace('#^api/#', '', $request->path());
        foreach ($patterns as $pattern) {
            if (fnmatch($pattern, $path, FNM_PATHNAME)) {
                return $next($request);
            }
        }

        return response()->json(['message' => match (true) {
            $user->isPmc() => 'PMC users can use the dashboard, tasks, PMC and the PMC mailbox only.',
            $user->isClient() => 'Client logins can use the client portal only.',
            default => 'Staff can use attendance, leave and the holiday calendar only.',
        }], 403);
    }
}
