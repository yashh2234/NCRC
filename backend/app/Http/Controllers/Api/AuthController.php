<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\LoginSession;
use App\Models\LegacyGroup;
use App\Models\User;
use App\Models\UserActivity;
use App\Services\LoginSecurity;
use App\Services\PasswordReset;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\PersonalAccessToken;

class AuthController extends Controller
{
    public function login(Request $request, LoginSecurity $security): JsonResponse
    {
        $credentials = $request->validate([
            // Email, mobile number or username (the field keeps its old name for the apps already installed)
            'email' => ['required', 'string', 'max:255'],
            'password' => ['required', 'string'],
            'device_id' => ['nullable', 'string', 'max:64', 'regex:/^[A-Za-z0-9-]+$/'],
        ], ['email.required' => 'Enter your username, email or mobile number.']);
        $credentials['email'] = trim($credentials['email']);
        // One way of writing a mobile number, so the wrong-password count is the same however it is typed
        if (! str_contains($credentials['email'], '@')) {
            $credentials['email'] = User::normalizePhone($credentials['email']) ?? $credentials['email'];
        }

        if ($wait = $security->wait($credentials['email'], $request->ip())) {
            return $this->locked($wait);
        }

        if (str_contains($credentials['email'], '@')) {
            $user = User::query()->where('email', $credentials['email'])->first();
        } else {
            $same = User::withPhone($credentials['email']);
            // Two users with one number (saved before numbers had to differ): only the email or username can tell them apart
            abort_if($same->count() > 1, 422, 'More than one user has this mobile number. Log in with your username or email.');
            // Not a mobile number of anyone: the username
            $user = $same->first() ?? User::query()->where('username', $credentials['email'])->first();
        }

        if ($user && ! ($user->is_active ?? true)) {
            return response()->json(['message' => 'Your account has been deactivated. Contact administrator.'], 403);
        }

        if (! $user || ! Hash::check($credentials['password'], $user->password)) {
            $security->failed($credentials['email'], $user, $request->ip(), $request->userAgent());
            // The last try used up: wait now; 2 or fewer left: say how many
            if ($wait = $security->wait($credentials['email'], $request->ip())) {
                return $this->locked($wait);
            }
            $left = $security->triesLeft($credentials['email'], $request->ip());

            return response()->json([
                'message' => 'Incorrect username/password combination.'.($left <= 2 ? ' '.$left.' '.($left === 1 ? 'try' : 'tries').' left before a 5-minute wait.' : ''),
                'tries_left' => $left,
            ], 422);
        }

        $tokenResult = $user->createToken('web');
        $accessToken = $tokenResult->accessToken;
        $now = now();
        $loginSession = LoginSession::query()->create([
            'user_id' => $user->id,
            'personal_access_token_id' => $accessToken->id,
            'ip_address' => $request->ip(),
            'user_agent' => substr((string) $request->userAgent(), 0, 255),
            'device_id' => $credentials['device_id'] ?? null,
            'logged_in_at' => $now,
            'last_seen_at' => $now,
            'active' => true,
        ]);

        $security->loggedIn($user, $loginSession);

        $user->forceFill([
            'last_login_at' => $now,
            'last_login_ip' => $request->ip(),
            'last_login_user_agent' => substr((string) $request->userAgent(), 0, 255),
        ])->save();

        UserActivity::query()->create([
            'user_id' => $user->id,
            'action' => 'login',
            'module' => 'auth',
            'details' => 'User logged in',
            'ip_address' => $request->ip(),
            'created_at' => now(),
        ]);

        return response()->json([
            'token' => $tokenResult->plainTextToken,
            'user' => $this->presentUser($user),
            'session' => $this->presentSession($loginSession),
        ]);
    }

    public function me(Request $request): JsonResponse
    {
        $user = $request->user();

        return response()->json([
            'user' => $user ? $this->presentUser($user) : null,
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $user = $request->user();
        $currentAccessToken = $user?->currentAccessToken();

        if ($user && $currentAccessToken) {
            LoginSession::query()
                ->where('personal_access_token_id', $currentAccessToken->id)
                ->where('user_id', $user->id)
                ->update([
                    'logged_out_at' => now(),
                    'last_seen_at' => now(),
                    'active' => false,
                ]);

            $currentAccessToken->delete();
        }

        if ($user) {
            UserActivity::query()->create([
                'user_id' => $user->id,
                'action' => 'logout',
                'module' => 'auth',
                'details' => 'User logged out',
                'ip_address' => $request->ip(),
                'created_at' => now(),
            ]);
        }

        return response()->json(['message' => 'Logged out']);
    }

    public function sessions(Request $request): JsonResponse
    {
        $user = $request->user();

        $sessions = LoginSession::query()
            ->where('user_id', $user?->id)
            ->orderByDesc('logged_in_at')
            ->limit(10)
            ->get();
        // Still signed in: the login is open and its token is there
        $tokens = PersonalAccessToken::query()->whereIn('id', $sessions->pluck('personal_access_token_id')->filter())->pluck('id')->flip();
        $sessions = $sessions->map(fn (LoginSession $session): array => $this->presentSession($session) + [
            'current' => (int) $session->personal_access_token_id === (int) $user?->currentAccessToken()?->id,
            'signed_in' => $session->active && isset($tokens[$session->personal_access_token_id]),
        ]);

        return response()->json([
            'data' => $sessions,
            'active_count' => $sessions->where('active', true)->count(),
        ]);
    }

    public function changePassword(Request $request): JsonResponse
    {
        $validated = $request->validate([
            // Not asked on My profile; when sent (old Settings form) it must be right
            'current_password' => ['nullable', 'string', 'current_password'],
            'new_password' => ['required', 'string', 'min:8', 'confirmed'],
        ]);

        $request->user()->forceFill([
            'password' => Hash::make($validated['new_password']),
        ])->save();

        return response()->json(['message' => 'Password changed successfully']);
    }

    /** My profile, opened: this month so far and the user's own bank account */
    public function profile(Request $request, \App\Services\Payroll $payroll, \App\Services\AttendanceBook $book): JsonResponse
    {
        $user = $request->user();
        $kept = $book->people()->contains('id', $user->id);
        $bank = \App\Models\SalaryBankDetail::query()->where('user_id', $user->id)->first();

        return response()->json(['data' => [
            'month' => $kept ? $payroll->myMonth($user->id) : null,
            'bank' => $bank && ($bank->account_no || $bank->bank_name) ? ['bank_name' => $bank->bank_name, 'account_no' => $bank->account_no, 'ifsc' => $bank->ifsc] : null,
            'kept' => $kept,
        ]]);
    }

    /** My profile: the user changes their own name, email, mobile, gender and date of birth (the job role is set by an admin) */
    public function updateProfile(Request $request): JsonResponse
    {
        $user = $request->user();
        $values = $request->validate([
            'firstname' => ['required', 'string', 'max:255'],
            'lastname' => ['nullable', 'string', 'max:255'],
            // A user needs an email or a mobile number to log in
            'email' => ['nullable', 'required_without:phone', 'string', 'email', 'max:255', \Illuminate\Validation\Rule::unique('users', 'email')->ignore($user->id)],
            'phone' => ['nullable', 'string', 'max:20', function (string $attribute, mixed $value, \Closure $fail) use ($user): void {
                if (trim((string) $value) === '') {
                    return;
                }
                if (User::normalizePhone((string) $value) === null) {
                    $fail('Enter a 10 digit mobile number starting with 6, 7, 8 or 9 (for example 9829012345).');
                } elseif (User::withPhone((string) $value, $user->id)->isNotEmpty()) {
                    $fail('Another user already has this mobile number. It is used to log in, so it must be different for each user.');
                }
            }],
            'gender' => ['required', 'integer', \Illuminate\Validation\Rule::in([1, 2])],
            'date_of_birth' => ['nullable', 'date_format:Y-m-d', 'before:today'],
        ], ['email.required_without' => 'Enter an email or a mobile number. One of them is needed to log in.']);

        $user->forceFill([
            'firstname' => trim($values['firstname']),
            'lastname' => trim((string) ($values['lastname'] ?? '')),
            'email' => $values['email'] ?? null,
            'phone' => User::normalizePhone($values['phone'] ?? null) ?? '',
            'gender' => (int) $values['gender'],
            'date_of_birth' => $values['date_of_birth'] ?? null,
        ])->save();

        return response()->json(['message' => 'Profile saved', 'user' => $this->presentUser($user->fresh())]);
    }

    /** Mails a code; the answer is the same for addresses that belong to nobody. */
    public function forgotPassword(Request $request, PasswordReset $reset): JsonResponse
    {
        $values = $request->validate(['email' => ['required', 'email', 'max:255']]);
        $reset->send($values['email'], $request->ip());

        return response()->json(['message' => 'If this email belongs to a user, a 6-digit code was sent to it. It is valid for '.PasswordReset::MINUTES.' minutes. Look in Spam too.']);
    }

    public function resetPassword(Request $request, PasswordReset $reset): JsonResponse
    {
        $values = $request->validate([
            'email' => ['required', 'email', 'max:255'],
            'code' => ['required', 'digits:6'],
            'password' => ['required', 'string', 'min:8', 'max:200', 'confirmed'],
        ], ['code.digits' => 'The code has 6 digits.', 'password.confirmed' => 'The two passwords are not the same.']);
        $reset->reset($values['email'], $values['code'], $values['password'], $request->ip());

        return response()->json(['message' => 'Your new password is set. Sign in with it; you were signed out everywhere else.']);
    }

    /** My profile → Your devices: sign out every other device of mine (this one stays) */
    public function revokeOtherSessions(Request $request, LoginSecurity $security): JsonResponse
    {
        $user = $request->user();
        $current = $user->currentAccessToken()?->id;
        LoginSession::query()->where('user_id', $user->id)->where('active', true)->get()
            ->reject(fn (LoginSession $s) => $current !== null && (int) $s->personal_access_token_id === (int) $current)
            ->each(fn (LoginSession $s) => $security->signOut($s));
        $user->tokens()->when($current, fn ($q) => $q->where('id', '!=', $current))->delete();

        return response()->json(['message' => 'Signed out of the other devices']);
    }

    public function revokeSession(Request $request, LoginSession $session): JsonResponse
    {
        $user = $request->user();

        abort_unless($user && ($user->is_admin || $session->user_id === $user->id), 403);

        $token = PersonalAccessToken::query()->find($session->personal_access_token_id);

        if ($token) {
            $token->delete();
        }

        $session->forceFill([
            'logged_out_at' => now(),
            'last_seen_at' => now(),
            'active' => false,
        ])->save();

        return response()->json(['message' => 'Session revoked']);
    }

    private function presentUser(User $user): array
    {
        $groups = $user->groups()->get();
        $isAdmin = $user->isFullAdmin();

        // Detect tracker role from group names (aligned with Namotech Job Tracker)
        $trackerRole = 'staff';
        $jobRole = $user->getAttributes()['tracker_role'] ?? null;
        if ($isAdmin) {
            $trackerRole = 'admin';
        } elseif (! empty($jobRole)) {
            // Set per user in Manage Users.
            $trackerRole = $jobRole;
        } else {
            $roleMap = [
                // Lab & Report is one job role
                'technical'    => 'lab',
                'report staff' => 'lab',
                'lab employee' => 'lab',
                'lab'          => 'lab',
                'registerar'   => 'registration',
                'registration' => 'registration',
                'hr group'     => 'manager',
                'manager'      => 'manager',
                'accounts'     => 'accounts',
            ];
            foreach ($groups as $group) {
                $name = strtolower(trim($group->group_name));
                if (isset($roleMap[$name])) {
                    $trackerRole = $roleMap[$name];
                    break;
                }
            }
        }

        return [
            'id' => $user->id,
            'username' => $user->username,
            'email' => $user->email,
            'firstname' => $user->firstname,
            'lastname' => $user->lastname,
            'phone' => $user->phone,
            'gender' => $user->gender,
            'date_of_birth' => $user->date_of_birth?->format('Y-m-d'),
            'is_admin' => $isAdmin,
            'is_super_admin' => $user->isSuperAdmin(),
            'name' => $user->name,
            'is_active' => (bool) ($user->is_active ?? true),
            'tracker_role' => $trackerRole,
            // The Admin job role gets its pages and approvals without them being ticked
            'allowed_modules' => $user->effectiveModules(),
            'groups' => $groups->map(fn (LegacyGroup $group): array => [
                'id' => $group->id,
                'group_name' => $group->group_name,
            ])->values()->all(),
            'permissions' => $user->groups->flatMap(fn (LegacyGroup $group): array => $group->permissions)->unique()->values()->all(),
            // The user's own order of the sidebar blocks (Tenders, PMC, Business …); null = the normal order
            'menu_order' => is_array($user->app_prefs['menu'] ?? null) ? $user->app_prefs['menu'] : null,
        ];
    }

    private function presentSession(LoginSession $session): array
    {
        return [
            'id' => $session->id,
            'user_id' => $session->user_id,
            'ip_address' => $session->ip_address,
            'user_agent' => $session->user_agent,
            // "Chrome on Windows", "Safari on iPhone"
            'device' => LoginSecurity::device($session->user_agent),
            'logged_in_at' => optional($session->logged_in_at)->toIso8601String(),
            'logged_out_at' => optional($session->logged_out_at)->toIso8601String(),
            'last_seen_at' => optional($session->last_seen_at)->toIso8601String(),
            'active' => (bool) $session->active,
        ];
    }

    /** Too many wrong passwords: the page counts down from wait_seconds */
    private function locked(int $wait): JsonResponse
    {
        $time = sprintf('%d:%02d', intdiv($wait, 60), $wait % 60);

        return response()->json(['message' => "Too many wrong passwords. Try again in {$time}.", 'wait_seconds' => $wait], 429);
    }
}
