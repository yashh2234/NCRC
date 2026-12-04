<?php

namespace App\Http\Middleware;

use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Job role "Staff": only their own attendance, leave and the holiday calendar (plus signing in and out, their
 * notifications and the phone app's alerts). Every other call is refused, whatever the page shows.
 */
class LimitAttendanceStaff
{
    /** method => path patterns (Request::is, without "api/") */
    private const ALLOWED = [
        '*' => [
            'me', 'bootstrap', 'logout', 'auth/change-password', 'sessions', 'sessions/*',
            'notifications', 'notifications/*', 'push/*', 'track/ping', 'track/page', 'mobile/prefs',
            'attendance/*',
        ],
        'GET' => ['leave', 'leave/preview', 'holidays', 'home-dashboard'],
        'POST' => ['leave', 'leave/*/cancel', 'holidays/*/pick'],
    ];

    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        if (! $user instanceof User || ! $user->isAttendanceStaff()) {
            return $next($request);
        }

        $patterns = [...self::ALLOWED['*'], ...(self::ALLOWED[$request->method()] ?? [])];
        $path = preg_replace('#^api/#', '', $request->path());
        foreach ($patterns as $pattern) {
            if (fnmatch($pattern, $path, FNM_PATHNAME)) {
                return $next($request);
            }
        }

        return response()->json(['message' => 'Staff can use attendance, leave and the holiday calendar only.'], 403);
    }
}
