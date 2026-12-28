<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreUserRequest;
use App\Http\Requests\UpdateUserRequest;
use App\Models\LegacyGroup;
use App\Models\SalaryBankDetail;
use App\Models\User;
use App\Services\Payroll;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class UserController extends Controller
{
    /** Client logins' PMC projects for the list (one query), user id => project ids */
    private ?array $clientProjects = null;

    public function index(Request $request): JsonResponse
    {
        $this->authorizeLegacy($request, 'viewUser');

        $users = User::query()
            // The super admin (user 1) is listed only for full admins
            ->when(! $request->user()?->isFullAdmin(), fn ($query) => $query->where('id', '!=', 1))
            ->with('groups')
            ->orderBy('firstname')
            ->orderBy('lastname')
            ->get();
        $this->clientProjects = DB::table('pmc_project_clients')->whereIn('user_id', $users->filter(fn (User $u) => $u->isClient())->pluck('id'))->get()
            ->groupBy('user_id')->map(fn ($rows) => $rows->pluck('pmc_project_id')->map(fn ($id) => (int) $id)->values()->all())->all();
        $projects = $this->projectsByUser();

        return response()->json([
            'data' => $users->map(fn (User $user): array => $this->presentUser($user) + [
                // The PMC projects shown in the Clients / PMC lists: ticked for a client, assigned for staff (with their role)
                'projects' => $user->isClient()
                    ? array_values(array_filter(array_map(fn ($id) => $projects['all'][$id] ?? null, $this->clientProjects[$user->id] ?? [])))
                    : ($projects['team'][$user->id] ?? []),
            ]),
        ]);
    }

    /** PMC projects (one query): all by id, and each staff member's projects with their role on it */
    private function projectsByUser(): array
    {
        $all = [];
        $team = [];
        $list = \App\Models\PmcProject::query()->orderByDesc('is_active')->orderBy('short_name')
            ->get(['id', 'short_name', 'project', 'is_active', 'project_manager_id', 'checker_ids', 'site_engineer_ids', 'senior_pm_id', 'senior_se_id']);
        foreach ($list as $p) {
            $base = ['id' => $p->id, 'short_name' => $p->short_name ?? '', 'project' => $p->project ?? '', 'is_active' => (bool) $p->is_active];
            $all[$p->id] = $base;
            $checkers = array_map('intval', $p->checker_ids ?? []);
            $pm = (int) ($p->project_manager_id ?: ($checkers[0] ?? 0));
            // The highest role wins when a person has more than one on the same project
            $roles = [];
            foreach (array_map('intval', $p->site_engineer_ids ?? []) as $id) $roles[$id] = 'Site Engineer';
            foreach ($checkers as $id) $roles[$id] = 'Checks DPRs';
            if ($p->senior_se_id) $roles[(int) $p->senior_se_id] = 'Senior Site Engineer';
            if ($pm) $roles[$pm] = 'Project Manager';
            if ($p->senior_pm_id) $roles[(int) $p->senior_pm_id] = 'Senior PM';
            foreach ($roles as $id => $role) if ($id) $team[$id][] = $base + ['role' => $role];
        }

        return ['all' => $all, 'team' => $team];
    }

    /** Job role Client: the PMC projects to tick for them in the user form */
    public function clientProjects(Request $request): JsonResponse
    {
        $this->authorizeLegacy($request, 'viewUser');

        return response()->json(['data' => \App\Models\PmcProject::query()->orderByDesc('is_active')->orderBy('short_name')->get(['id', 'short_name', 'client_name', 'is_active'])
            ->map(fn ($p) => ['id' => $p->id, 'short_name' => $p->short_name ?? '', 'client_name' => $p->client_name ?? '', 'is_active' => (bool) $p->is_active])->values()]);
    }

    /**
     * Minimal list of active staff (id, name, role) for assignment dropdowns
     * such as "Currently With". Available to any signed-in user.
     */
    /**
     * Who cannot be given work: on leave, or (checkin=1, for tasks) not checked in yet today. With `to`, leave on
     * any day from date to to (a visit). Super admins may still pick them; the screen shows why they are greyed out.
     */
    public function availability(\Illuminate\Http\Request $request, \App\Services\Availability $availability): JsonResponse
    {
        $v = $request->validate([
            'date' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:date'],
            'checkin' => ['nullable', 'boolean'],
        ]);
        $date = $v['date'] ?? \App\Services\WorkCalendar::today();
        $blocked = isset($v['to']) && $v['to'] !== $date
            ? $availability->onLeaveBetween($date, $v['to'])
            : $availability->blocked($date, $request->boolean('checkin') && $date === \App\Services\WorkCalendar::today());

        return response()->json(['data' => (object) $blocked]);
    }

    /** tasks=1: for giving tasks, the only work job role PMC can be given here */
    public function assignable(Request $request): JsonResponse
    {
        $tasks = $request->boolean('tasks');
        $users = User::query()->staff()
            ->where(function ($query): void {
                $query->whereNull('is_active')->orWhere('is_active', true);
            })
            ->orderBy('firstname')
            ->orderBy('lastname')
            ->get()
            // Job role Staff only keeps attendance; no work is assigned or handed over to them
            ->reject(fn (User $user): bool => $user->isAttendanceStaff() || (! $tasks && $user->isPmc()))
            ->map(fn (User $user): array => [
                'id' => $user->id,
                'name' => $user->name,
                'tracker_role' => $user->tracker_role,
            ])
            ->filter(fn (array $user): bool => $user['name'] !== '')
            ->values();

        return response()->json([
            'data' => $users,
        ]);
    }

    public function store(StoreUserRequest $request): JsonResponse
    {
        $this->authorizeLegacy($request, 'createUser');

        $validated = $this->superLimits($request, $this->staffLimits($request->validated()), null);
        // A full admin adding a user may set the salary with it; left empty, it is set later on the Salary page
        $setsSalary = (bool) $request->user()?->isFullAdmin();

        $user = DB::transaction(function () use ($validated, $setsSalary, $request): User {
            $user = User::query()->create([
                'username' => $validated['username'],
                'email' => $validated['email'],
                'password' => $validated['password'],
                'firstname' => $validated['firstname'],
                'lastname' => $validated['lastname'] ?? '',
                'phone' => User::normalizePhone($validated['phone'] ?? null) ?? '',
                'gender' => (int) $validated['gender'],
                'date_of_birth' => $validated['date_of_birth'] ?? null,
                'is_admin' => (bool) ($validated['is_admin'] ?? false),
                'tracker_role' => $validated['tracker_role'] ?? null,
                'allowed_modules' => $this->normalizeModules($validated['allowed_modules'] ?? null, []),
            ]);

            if (! empty($validated['group_id'])) {
                DB::table('user_group')->updateOrInsert(
                    ['user_id' => $user->id],
                    ['group_id' => (int) $validated['group_id']],
                );
            }

            $this->syncClientProjects($user, $validated);

            if ($setsSalary && ! empty($validated['ctc'])) {
                // The super admin's is saved; anyone else's waits for the super admin's approval
                app(Payroll::class)->proposeCtc($user, (float) $validated['ctc'], null, $request->user());
            }
            if ($setsSalary && (! empty($validated['account_no']) || ! empty($validated['ifsc']) || ! empty($validated['bank_name']))) {
                SalaryBankDetail::query()->updateOrCreate(['user_id' => $user->id], [
                    'account_no' => $validated['account_no'] ?? null, 'ifsc' => isset($validated['ifsc']) ? strtoupper($validated['ifsc']) : null, 'bank_name' => $validated['bank_name'] ?? null,
                ]);
            }

            return $user->load('groups');
        });

        return response()->json([
            'message' => 'User created successfully',
            'user' => $this->presentUser($user),
        ], 201);
    }

    public function show(Request $request, User $user): JsonResponse
    {
        $this->authorizeLegacy($request, 'viewUser');
        $this->guardSuperAdmin($request, $user);

        $user->load('groups');

        return response()->json([
            'user' => $this->presentUser($user),
        ]);
    }

    public function update(UpdateUserRequest $request, User $user): JsonResponse
    {
        $this->authorizeLegacy($request, 'updateUser');
        $this->guardSuperAdmin($request, $user);

        $validated = $this->superLimits($request, $this->staffLimits($request->validated()), $user);

        // The super admin stays a full admin and stays active
        if ($user->isSuperAdmin()) {
            abort_if(array_key_exists('is_admin', $validated) && ! $validated['is_admin'], 422, 'The super admin always has full access.');
            abort_if(array_key_exists('is_active', $validated) && ! $validated['is_active'], 422, 'The super admin cannot be made inactive.');
        }

        // Nobody switches off their own account (they would be signed out at once)
        abort_if(array_key_exists('is_active', $validated) && ! $validated['is_active'] && $request->user()?->id === $user->id, 422, 'You cannot make your own account inactive.');

        // Don't let someone remove their own full-admin access and lock themselves out.
        if (array_key_exists('is_admin', $validated) && ! $validated['is_admin']
            && $request->user()?->id === $user->id && $user->isFullAdmin()) {
            abort(422, 'You cannot remove your own full admin access.');
        }

        $wasActive = (bool) ($user->is_active ?? true);
        $updatedUser = DB::transaction(function () use ($validated, $user): User {
            $payload = [
                'username' => $validated['username'],
                'email' => $validated['email'],
                'firstname' => $validated['firstname'],
                'lastname' => $validated['lastname'] ?? '',
                'phone' => User::normalizePhone($validated['phone'] ?? null) ?? '',
                'gender' => (int) $validated['gender'],
                'is_active' => (bool) ($validated['is_active'] ?? true),
            ];

            if (array_key_exists('date_of_birth', $validated)) {
                $payload['date_of_birth'] = $validated['date_of_birth'];
            }
            if (array_key_exists('is_admin', $validated)) {
                $payload['is_admin'] = (bool) $validated['is_admin'];
            }
            if (array_key_exists('tracker_role', $validated)) {
                // The super admin has no job role
                $payload['tracker_role'] = $user->isSuperAdmin() ? null : $validated['tracker_role'];
            }
            if (array_key_exists('allowed_modules', $validated)) {
                $payload['allowed_modules'] = $this->normalizeModules($validated['allowed_modules'], $user->fresh()?->allowed_modules ?? []);
            }
            // Staff and PMC keep no approval or mail boxes either
            if (in_array($payload['tracker_role'] ?? null, User::FIXED_ROLES, true)) {
                $payload['allowed_modules'] = [];
            }

            if (! empty($validated['password'])) {
                $payload['password'] = $validated['password'];
            }

            $user->update($payload);
            $this->syncClientProjects($user, $validated);

            if (! empty($validated['group_id'])) {
                DB::table('user_group')->updateOrInsert(
                    ['user_id' => $user->id],
                    ['group_id' => (int) $validated['group_id']],
                );
            }

            // Full admin switched off: also take the user out of the legacy Administrator group,
            // otherwise that group membership would keep granting full access.
            if (array_key_exists('is_admin', $validated) && ! $validated['is_admin']) {
                DB::table('user_group')->where('user_id', $user->id)->where('group_id', 1)->delete();
            }

            return $user->fresh('groups');
        });

        // Made inactive: signed out on every device at once (their next action goes to the sign-in page)
        if ($wasActive && ! $updatedUser->is_active) {
            $this->signOutEverywhere($updatedUser);
        }

        return response()->json([
            'message' => 'User updated successfully',
            'user' => $this->presentUser($updatedUser),
        ]);
    }

    public function destroy(Request $request, User $user): JsonResponse
    {
        $this->authorizeLegacy($request, 'deleteUser');

        abort_if((int) $request->user()?->id === (int) $user->id, 422, 'You cannot delete your own account.');
        abort_if($user->isSuperAdmin(), 422, 'The super admin cannot be deleted.');
        abort_if($user->isFullAdmin() && ! $request->user()?->isFullAdmin(), 403, 'Only a super admin can delete a super admin.');

        DB::transaction(function () use ($user): void {
            $user->tokens()->delete();
            DB::table('user_group')->where('user_id', $user->id)->delete();
            $user->delete();
        });

        return response()->json([
            'message' => 'User removed successfully',
        ]);
    }

    private function authorizeLegacy(Request $request, string $permission): void
    {
        $user = $request->user();

        abort_unless($user && ($user->canManageUsers() || in_array($permission, $user->legacyPermissions(), true)), 403, 'Unauthorized');
    }

    /**
     * Keep only known feature keys; null means "not configured, use job-role defaults".
     * What is switched on in "Access and approvals" stays as it is ($current).
     */
    private function normalizeModules(?array $modules, array $current): ?array
    {
        if ($modules === null) {
            return null;
        }

        $modules = [...array_diff($modules, User::BOX_KEYS), ...array_intersect($current, User::BOX_KEYS)];

        return array_values(array_intersect(User::FEATURE_KEYS, $modules));
    }

    /** Job roles Staff and PMC: never a full admin and no pages beyond the role's own */
    /**
     * Job role Client: the PMC projects ticked for them (the same link as "Client logins" on the project). Another job
     * role: no client links are kept.
     */
    private function syncClientProjects(User $user, array $validated): void
    {
        if (($user->getAttributes()['tracker_role'] ?? null) !== User::CLIENT_ROLE) {
            DB::table('pmc_project_clients')->where('user_id', $user->id)->delete();

            return;
        }
        if (! array_key_exists('pmc_project_ids', $validated)) {
            return;
        }
        DB::table('pmc_project_clients')->where('user_id', $user->id)->delete();
        DB::table('pmc_project_clients')->insert(collect($validated['pmc_project_ids'] ?? [])->map(fn ($id) => (int) $id)->unique()
            ->map(fn (int $id) => ['pmc_project_id' => $id, 'user_id' => $user->id])->values()->all());
    }

    private function staffLimits(array $validated): array
    {
        // A client logs in with the mobile number; it also links them to projects by their client mobiles
        abort_if(($validated['tracker_role'] ?? null) === User::CLIENT_ROLE && User::normalizePhone($validated['phone'] ?? null) === null, 422,
            'A Client logs in with the mobile number: write a 10 digit mobile in Phone.');
        if (in_array($validated['tracker_role'] ?? null, User::FIXED_ROLES, true)) {
            $validated['is_admin'] = false;
            $validated['allowed_modules'] = [];
            if ((int) ($validated['group_id'] ?? 0) === 1) {
                $validated['group_id'] = null;
            }
        }

        return $validated;
    }

    /**
     * Only a super admin makes or changes a super admin: anyone else managing users cannot tick "Super admin", put a
     * user in the old Administrator group, or change a super admin at all.
     */
    private function superLimits(Request $request, array $validated, ?User $target): array
    {
        if ($request->user()?->isFullAdmin()) {
            return $validated;
        }
        abort_if($target?->isFullAdmin(), 403, 'Only a super admin can change a super admin.');
        abort_if(! empty($validated['is_admin']), 403, 'Only a super admin can make a user super admin.');
        abort_if((int) ($validated['group_id'] ?? 0) === 1, 403, 'Only a super admin can put a user in the Administrator group.');
        unset($validated['is_admin']);

        return $validated;
    }

    /** Only full admins see or change the super admin (user 1) */
    private function guardSuperAdmin(Request $request, User $user): void
    {
        abort_if($user->isSuperAdmin() && ! $request->user()?->isFullAdmin(), 404);
    }

    /** Ends every sign-in of the user: the device list shows them signed out, and their tokens stop working */
    private function signOutEverywhere(User $user): void
    {
        \App\Models\LoginSession::query()->where('user_id', $user->id)->where('active', true)
            ->update(['logged_out_at' => now(), 'active' => false]);
        $user->tokens()->delete();
    }

    private function presentUser(User $user): array
    {
        $group = $user->groups->first();
        $permissions = $user->groups->flatMap(fn (LegacyGroup $legacyGroup): array => $legacyGroup->permissions)->unique()->values()->all();

        return [
            'id' => $user->id,
            'username' => $user->username,
            'email' => $user->email,
            'firstname' => $user->firstname,
            'lastname' => $user->lastname,
            'phone' => $user->phone,
            'gender' => (int) $user->gender,
            'date_of_birth' => $user->date_of_birth?->format('Y-m-d'),
            'is_admin' => $user->isFullAdmin(),
            'is_super_admin' => $user->isSuperAdmin(),
            'name' => $user->name,
            'is_active' => (bool) ($user->is_active ?? true),
            'tracker_role' => $user->tracker_role,
            'job_role' => $user->isSuperAdmin() ? null : ($user->getAttributes()['tracker_role'] ?? null),
            'allowed_modules' => $user->allowed_modules,
            'pmc_project_ids' => $user->isClient()
                ? ($this->clientProjects !== null ? ($this->clientProjects[$user->id] ?? []) : DB::table('pmc_project_clients')->where('user_id', $user->id)->pluck('pmc_project_id')->map(fn ($id) => (int) $id)->all())
                : [],
            'group' => $group ? [
                'id' => $group->id,
                'group_name' => $group->group_name,
                'permissions' => $group->permissions,
            ] : null,
            'groups' => $user->groups->map(fn (LegacyGroup $legacyGroup): array => [
                'id' => $legacyGroup->id,
                'group_name' => $legacyGroup->group_name,
            ])->values()->all(),
            'permissions' => $permissions,
            'last_login_at' => optional($user->last_login_at)->toDateTimeString(),
        ];
    }
}