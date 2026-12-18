<?php

namespace App\Models;

use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\MorphToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Laravel\Sanctum\HasApiTokens;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use App\Services\PermissionRegistrar;

class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, Notifiable;

    /**
     * The attributes that are mass assignable.
     *
     * @var array<int, string>
     */
    protected $fillable = [
        'username',
        'email',
        'password',
        'firstname',
        'lastname',
        'phone',
        'gender',
        'is_admin',
        'is_active',
        'tracker_role',
        'allowed_modules',
        'date_of_birth',
    ];

    /** Sidebar features that can be switched on per user (must match the frontend FEATURES list). */
    public const FEATURE_KEYS = [
        'tenders', 'pmc', 'inquiries', 'registrations', 'quotations', 'proposals', 'ndt_reports', 'dispatch_letter', 'work_orders', 'outsource', 'reports',
        'ulr_add', 'ulr_register', 'final_reports', 'billing', 'due_reports', 'expenses',
        'purchase_orders', 'documents', 'equipment', 'hr_letters', 'admin', 'mail', 'documents_site', 'quotation_approve', 'report_approve', 'bill_approve', 'leave_approve', 'attendance_edit', 'salary_approve', 'attendance_view', 'website_cms',
    ];

    /** Of the FEATURE_KEYS: switched on in "Access and approvals", not in the user form */
    public const BOX_KEYS = ['mail', 'documents_site', 'quotation_approve', 'report_approve', 'bill_approve', 'leave_approve', 'attendance_edit', 'salary_approve', 'attendance_view', 'website_cms'];

    /** Job roles that drive the dashboard and the job queues. */
    /** Job roles (only a label). No role = null */
    public const JOB_ROLES = [self::OFFICE_ADMIN_ROLE, 'registration', 'lab', 'accounts', 'manager', self::PMC_ROLE, self::STAFF_ROLE, self::CLIENT_ROLE];

    /**
     * Job role "Admin": every page and every approval, but not Administration (users and access) or Salary.
     * Full access (the "Super admin" tick, is_admin) is above it: only that one also deletes, sees salary and manages users.
     */
    public const OFFICE_ADMIN_ROLE = 'office_admin';

    /** Of the FEATURE_KEYS: what the Admin job role does not get by itself */
    private const OFFICE_ADMIN_WITHOUT = ['admin', 'salary_approve'];

    /** Job role "Staff": attendance, leave and the holiday calendar only; no other page can be given */
    public const STAFF_ROLE = 'attendance_staff';

    /**
     * Job role "PMC" (site people): Dashboard, Tasks and PMC only; no other page can be given. They check in and out
     * from any place with the location; a check in is a full paid day (no late, early, hours or approval).
     */
    public const PMC_ROLE = 'pmc';

    /**
     * Job role "Client" (client portal): not staff. Logs in with the mobile number and a password and sees only the
     * approved DPRs of the PMC projects linked to them (ticked on the project or the user, or their mobile is one of
     * the project's client mobiles), with comments to the team. No attendance, tasks or staff lists.
     */
    public const CLIENT_ROLE = 'client';

    /** Job roles with fixed pages: nothing is ticked for them, and they are never a full admin */
    public const FIXED_ROLES = [self::STAFF_ROLE, self::PMC_ROLE, self::CLIENT_ROLE];

    /** Permissions granted by the "Administration" feature (manage users). */
    private const USER_ADMIN_PERMISSIONS = ['view_users', 'create_users', 'update_users', 'delete_users', 'view_roles'];

    /**
     * The attributes that should be hidden for serialization.
     *
     * @var array<int, string>
     */
    protected $hidden = [
        'password',
        'remember_token',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'password' => 'hashed',
            'is_admin' => 'boolean',
            'is_active' => 'boolean',
            'allowed_modules' => 'array',
            'push_prefs' => 'array',
            'app_prefs' => 'array',
            'date_of_birth' => 'date:Y-m-d',
            'last_login_at' => 'datetime',
        ];
    }

    /** The system's own account: not in the user list, without attendance and leave of its own */
    public function isSuperAdmin(): bool
    {
        return (int) $this->id === 1;
    }

    public function isAttendanceStaff(): bool
    {
        return ($this->attributes['tracker_role'] ?? null) === self::STAFF_ROLE && ! $this->isFullAdmin();
    }

    public function isPmc(): bool
    {
        return ($this->attributes['tracker_role'] ?? null) === self::PMC_ROLE && ! $this->isFullAdmin();
    }

    public function isClient(): bool
    {
        return ($this->attributes['tracker_role'] ?? null) === self::CLIENT_ROLE && ! $this->isFullAdmin();
    }

    /** Staff only: client logins are left out of every staff list (attendance, salary, people pickers) */
    public function scopeStaff($query)
    {
        return $query->where(fn ($q) => $q->whereNull('tracker_role')->orWhere('tracker_role', '!=', self::CLIENT_ROLE));
    }

    /** 98290 12345, +91-9829012345, 09829012345 → 9829012345; null when it is not a 10 digit mobile number */
    public static function normalizePhone(?string $phone): ?string
    {
        $digits = preg_replace('/\D+/', '', (string) $phone);
        if (strlen($digits) === 12 && str_starts_with($digits, '91')) {
            $digits = substr($digits, 2);
        } elseif (strlen($digits) === 11 && str_starts_with($digits, '0')) {
            $digits = substr($digits, 1);
        }

        return preg_match('/^[6-9]\d{9}$/', $digits) ? $digits : null;
    }

    /** Users whose phone is this mobile number (however it was typed) */
    public static function withPhone(string $phone, ?int $except = null): \Illuminate\Support\Collection
    {
        $wanted = self::normalizePhone($phone);
        if ($wanted === null) {
            return collect();
        }

        return self::query()->where('phone', 'like', '%'.substr($wanted, -4))->when($except, fn ($q) => $q->whereKeyNot($except))->get()
            ->filter(fn (User $u) => self::normalizePhone($u->phone) === $wanted)->values();
    }

    /** Job role Admin (and not a Super admin) */
    public function isOfficeAdmin(): bool
    {
        return ($this->attributes['tracker_role'] ?? null) === self::OFFICE_ADMIN_ROLE && ! $this->isFullAdmin();
    }

    /** The pages and approvals the user has: the ticked ones; for the Admin job role, all but Administration and Salary */
    public function effectiveModules(): array
    {
        $modules = $this->ownModules();
        // The PMC team (job role PMC and the people on a PMC project) opens Mail for the PMC team mailbox
        if (! in_array('mail', $modules, true) && $this->inPmcTeam() && MailAccount::hasTeamBox(MailAccount::PMC_TEAM)) {
            $modules[] = 'mail';
        }

        return $modules;
    }

    /** Job role PMC, or on an active PMC project (never a client login) */
    public function inPmcTeam(): bool
    {
        return $this->isPmc() || (! $this->isClient() && in_array((int) $this->id, PmcProject::teamIds(), true));
    }

    /** Pages ticked for the user (or given by the job role), without the PMC team's Mail */
    public function ownModules(): array
    {
        if ($this->isPmc()) {
            return ['pmc'];
        }
        if ($this->isClient()) {
            return [];
        }
        $ticked = $this->allowed_modules ?? [];
        if (! $this->isOfficeAdmin()) {
            return $ticked;
        }

        return array_values(array_unique([...$ticked, ...array_diff(self::FEATURE_KEYS, self::OFFICE_ADMIN_WITHOUT)]));
    }

    /** Super admin: only the "Super admin" tick on the user (the old Administrator group no longer gives it) */
    public function isFullAdmin(): bool
    {
        return (bool) $this->is_admin;
    }

    /**
     * The user can open this page (same rule as canUserAccess in the app): full admins everything, others the pages
     * ticked for them. The job role is only a label. The dashboard shows only what the user can open.
     */
    public function canOpen(string $page): bool
    {
        $page = in_array($page, ['credit_notes', 'performa'], true) ? 'billing' : $page;

        return $this->isFullAdmin() || in_array($page, $this->effectiveModules(), true);
    }

    /** Full admins, or users given the "Administration" feature, can manage users. */
    public function canManageUsers(): bool
    {
        return $this->isFullAdmin() || in_array('admin', $this->effectiveModules(), true);
    }

    /** Full admins, and users given "Approve Quotations" */
    public function canApproveQuotations(): bool
    {
        return $this->isFullAdmin() || in_array('quotation_approve', $this->effectiveModules(), true);
    }

    /** Full admins, and users given "Approve Reports" */
    public function canApproveReports(): bool
    {
        return $this->isFullAdmin() || in_array('report_approve', $this->effectiveModules(), true);
    }

    /** Full admins, and users given "Approve Invoices" (invoices, performa invoices, credit notes) */
    public function canApproveBills(): bool
    {
        return $this->isFullAdmin() || in_array('bill_approve', $this->effectiveModules(), true);
    }

    /** Full admins, and users given "Approve Leave" */
    public function canApproveLeave(): bool
    {
        return $this->isFullAdmin() || in_array('leave_approve', $this->effectiveModules(), true);
    }

    /** Full admins, and users given "Salary" approval: see the month's salary sheet, approve it or send it back */
    public function canApproveSalary(): bool
    {
        return $this->isFullAdmin() || (! $this->isAttendanceStaff() && in_array('salary_approve', $this->effectiveModules(), true));
    }

    /** Full admins, and users given "Attendance": change other people's attendance (never their own) */
    /** Sees everyone's attendance (Team Attendance: Today and the monthly register), without changing it */
    public function canWatchAttendance(): bool
    {
        return $this->isFullAdmin() || (! $this->isAttendanceStaff() && in_array('attendance_view', $this->effectiveModules(), true));
    }

    public function canEditAttendance(): bool
    {
        return $this->isFullAdmin() || (! $this->isAttendanceStaff() && in_array('attendance_edit', $this->effectiveModules(), true));
    }

    public function getNameAttribute(): string
    {
        return trim($this->firstname.' '.$this->lastname);
    }

    public function getGroupAttribute()
    {
        return $this->groups->first();
    }

    public function getTrackerRoleAttribute(): string
    {
        if (!empty($this->attributes['tracker_role'])) {
            return $this->attributes['tracker_role'];
        }

        $groupName = strtolower($this->group->group_name ?? '');
        if ($this->is_admin || str_contains($groupName, 'admin')) {
            return 'admin';
        }
        if (str_contains($groupName, 'register')) {
            return 'registration';
        }
        // Lab & Report is one job role
        if (str_contains($groupName, 'lab') || str_contains($groupName, 'report') || str_contains($groupName, 'technical')) {
            return 'lab';
        }
        if (str_contains($groupName, 'account')) {
            return 'accounts';
        }
        if (str_contains($groupName, 'hr') || str_contains($groupName, 'manager')) {
            return 'manager';
        }

        return 'staff';
    }

    public function loginSessions(): HasMany
    {
        return $this->hasMany(LoginSession::class);
    }

    public function activities(): HasMany
    {
        return $this->hasMany(UserActivity::class);
    }

    public function groups(): BelongsToMany
    {
        return $this->belongsToMany(LegacyGroup::class, 'user_group', 'user_id', 'group_id');
    }

    public function legacyPermissions(): array
    {
        return $this->groups
            ->flatMap(fn (LegacyGroup $group): array => $group->permissions)
            ->unique()
            ->values()
            ->all();
    }

    /** Older checks: now the same as isFullAdmin (the old Administrator group no longer makes a super admin) */
    public function isLegacyAdmin(): bool
    {
        return $this->isFullAdmin();
    }

    // === Enterprise RBAC Methods ===

    public function roles(): MorphToMany
    {
        return $this->morphToMany(LegacyGroup::class, 'model', 'model_has_roles', 'model_id', 'role_id');
    }

    public function directPermissions(): MorphToMany
    {
        return $this->morphToMany(Permission::class, 'model', 'model_has_permissions', 'model_id', 'permission_id');
    }

    public function allPermissions(): array
    {
        return app(PermissionRegistrar::class)->getPermissions($this);
    }

    /**
     * Check whether the user has a given RBAC permission.
     *
     * Named hasPermissionTo() rather than can() because Laravel's own
     * Authorizable trait (used by gates/policies) already declares
     * can(iterable|string $abilities, array|mixed $arguments = []) on
     * every Authenticatable model. Overriding it with an incompatible
     * signature causes a fatal "Declaration must be compatible" error
     * on class load.
     */
    public function hasPermissionTo(string $permission): bool
    {
        if ($this->is_admin || $this->isLegacyAdmin()) return true;
        if (in_array($permission, self::USER_ADMIN_PERMISSIONS, true) && $this->canManageUsers()) return true;
        return app(PermissionRegistrar::class)->hasPermission($this, $permission);
    }

    /**
     * Check whether the user has any of the given RBAC permissions.
     *
     * Named hasAnyPermissionTo() for the same reason as hasPermissionTo():
     * canAny(iterable|string $abilities, array|mixed $arguments = []) is
     * already declared by Laravel's Authorizable trait.
     */
    public function hasAnyPermissionTo(array $permissions): bool
    {
        if ($this->is_admin || $this->isLegacyAdmin()) return true;
        return app(PermissionRegistrar::class)->hasAnyPermission($this, $permissions);
    }

    /**
     * Check whether the user has all of the given RBAC permissions.
     */
    public function hasAllPermissionsTo(array $permissions): bool
    {
        if ($this->is_admin || $this->isLegacyAdmin()) return true;
        return app(PermissionRegistrar::class)->hasAllPermissions($this, $permissions);
    }

    /** For HR letters: the user's designation and department from the masters */
    public function designationRef(): \Illuminate\Database\Eloquent\Relations\BelongsTo
    {
        return $this->belongsTo(Designation::class, 'designation_id');
    }

    public function departmentRef(): \Illuminate\Database\Eloquent\Relations\BelongsTo
    {
        return $this->belongsTo(Department::class, 'department_id');
    }
}
