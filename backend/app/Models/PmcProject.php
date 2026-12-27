<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Collection;

/**
 * PMC: a project Namotech manages for a client (header of its Daily Progress Reports, the people assigned, work
 * packages, the site's location). The people assigned are kept in site_engineer_ids (any job role); those who check
 * the DPRs (checker_ids, one or more) are among them. project_manager_id is the first of them (shown as Project Manager).
 */
class PmcProject extends Model
{
    /** Manpower columns of a DPR unless the project has its own (PEB and other columns are added in the DPR) */
    public const MAN_COLUMNS = ['Civil', 'Road', 'Others'];

    protected $fillable = [
        'short_name', 'code', 'project', 'client_name', 'contractor_name', 'pmc_name', 'start_date', 'site_hours', 'agreement_ref',
        'project_manager_id', 'checker_ids', 'site_engineer_ids', 'senior_pm_id', 'senior_se_id', 'client_rep', 'work_packages', 'is_active', 'created_by',
        'site_lat', 'site_lng', 'site_radius', 'site_link', 'man_columns', 'client_mobiles', 'pmc_months', 'pmc_optional_months',
    ];

    protected $casts = [
        'start_date' => 'date',
        'work_packages' => 'array',
        'site_engineer_ids' => 'array',
        'checker_ids' => 'array',
        'man_columns' => 'array',
        'is_active' => 'boolean',
        'site_lat' => 'float',
        'site_lng' => 'float',
        'site_radius' => 'integer',
        'pmc_months' => 'integer',
        'pmc_optional_months' => 'integer',
    ];

    /** Everyone assigned (those who check the DPRs included) @return int[] */
    public function assignedIds(): array
    {
        return array_values(array_unique(array_filter([...$this->checkerIds(), ...array_map('intval', $this->site_engineer_ids ?? [])])));
    }

    /** Who checks (approves / sends back) the DPRs; none: an admin @return int[] */
    public function checkerIds(): array
    {
        $ids = array_map('intval', (array) ($this->checker_ids ?? []));
        if (! $ids && $this->project_manager_id) {
            $ids = [(int) $this->project_manager_id];
        }

        return array_values(array_unique(array_filter($ids)));
    }

    public function hasSite(): bool
    {
        return $this->site_lat !== null && $this->site_lng !== null;
    }

    /** @var array<int, Collection<int, PmcProject>> */
    private static array $sitesCache = [];

    /** @var int[]|null */
    private static ?array $teamCache = null;

    protected static function booted(): void
    {
        static::saved(function (): void { self::$sitesCache = []; self::$teamCache = null; });
        static::deleted(function (): void { self::$sitesCache = []; self::$teamCache = null; });
    }

    /**
     * Active projects with a site location, with whom they are assigned to (one small query per request). For a user:
     * only the projects they are assigned to.
     *
     * @return Collection<int, PmcProject>
     */
    public static function sites(?int $userId = null): Collection
    {
        $all = self::$sitesCache[0] ??= self::query()->where('is_active', true)->whereNotNull('site_lat')->whereNotNull('site_lng')
            ->get(['id', 'short_name', 'project_manager_id', 'checker_ids', 'site_engineer_ids', 'site_lat', 'site_lng', 'site_radius']);

        return $userId === null ? $all : $all->filter(fn (PmcProject $p) => in_array($userId, $p->assignedIds(), true))->values();
    }

    /**
     * The people on an active PMC project (Project Manager, Senior PM, Senior Site Engineer, those who check the DPRs
     * and those assigned): one small query per request. They use the PMC team mailbox (pmc@namotech.in).
     *
     * @return int[]
     */
    public static function teamIds(): array
    {
        return self::$teamCache ??= self::query()->where('is_active', true)
            ->get(['id', 'project_manager_id', 'checker_ids', 'site_engineer_ids', 'senior_pm_id', 'senior_se_id'])
            ->flatMap(fn (PmcProject $p) => [...$p->assignedIds(), (int) $p->project_manager_id, (int) $p->senior_pm_id, (int) $p->senior_se_id])
            ->filter()->unique()->values()->all();
    }

    /** Client logins ticked for this project (or the project ticked on the client's user) */
    public function clients()
    {
        return $this->belongsToMany(User::class, 'pmc_project_clients', 'pmc_project_id', 'user_id');
    }

    /** The client mobile numbers typed on the project, each as ten digits @return string[] */
    public function clientMobiles(): array
    {
        return self::mobiles((string) $this->client_mobiles);
    }

    /** "98290 12345, +91 9876543210" → the ten digit numbers in it, no repeats @return string[] */
    public static function mobiles(string $text): array
    {
        $out = [];
        foreach (preg_split('/[,;\/\n]+/', $text) ?: [] as $part) {
            $n = User::normalizePhone($part);
            if ($n !== null && ! in_array($n, $out, true)) {
                $out[] = $n;
            }
        }

        return array_slice($out, 0, 20);
    }

    /** The projects a client login sees: ticked for them, or their mobile is one of the project's client mobiles */
    public static function forClient(User $client)
    {
        $mobile = User::normalizePhone($client->phone);

        return self::query()->where(fn ($q) => $q
            ->whereIn('id', \Illuminate\Support\Facades\DB::table('pmc_project_clients')->where('user_id', $client->id)->select('pmc_project_id'))
            ->when($mobile, fn ($q) => $q->orWhere('client_mobiles', 'like', '%'.$mobile.'%')));
    }

    /** Every active client login who sees this project (ticked or by mobile): they get its notices @return int[] */
    public function clientUserIds(): array
    {
        $ids = $this->clients()->pluck('users.id')->map(fn ($id) => (int) $id)->all();
        foreach ($this->clientMobiles() as $mobile) {
            $ids = [...$ids, ...User::withPhone($mobile)->filter(fn (User $u) => $u->isClient())->pluck('id')->map(fn ($id) => (int) $id)->all()];
        }

        return User::query()->whereIn('id', array_unique($ids))->where(fn ($q) => $q->whereNull('is_active')->orWhere('is_active', true))
            ->get()->filter(fn (User $u) => $u->isClient())->pluck('id')->map(fn ($id) => (int) $id)->values()->all();
    }

    /** Report kinds and their tables, for the numbers PMC/<code>/<kind>/001 */
    public const NUMBERED = [
        'DPR' => 'pmc_reports', 'WPR' => 'pmc_weekly_reports', 'SCH' => 'pmc_schedule_updates', 'SPM' => 'pmc_visit_reports',
        'MPR' => 'pmc_monthly_reports', 'PC' => 'pmc_pour_cards',
    ];

    /**
     * The next number of a report kind in a project: PMC/KLR/DPR/001 (DPR/001 while the project has no code).
     * The running number goes on from the highest one so far, whatever its old form.
     */
    public static function nextReportNo(int $projectId, string $kind): string
    {
        $max = 0;
        \Illuminate\Support\Facades\DB::table(self::NUMBERED[$kind])->where('project_id', $projectId)->pluck('report_no')->each(function ($no) use (&$max): void {
            if (preg_match('/(\d+)\s*$/', (string) $no, $m) && (int) $m[1] > $max) {
                $max = (int) $m[1];
            }
        });

        return self::reportNo(self::query()->whereKey($projectId)->value('code'), $kind, $max + 1);
    }

    public static function reportNo(?string $code, string $kind, int $n): string
    {
        $code = trim((string) $code);

        return ($code !== '' ? "PMC/{$code}/" : '').$kind.'/'.str_pad((string) $n, 3, '0', STR_PAD_LEFT);
    }

    /** After the code is set or changed: every report of the project gets the new form, keeping its running number */
    public function renumber(): void
    {
        foreach (self::NUMBERED as $kind => $table) {
            \Illuminate\Support\Facades\DB::table($table)->where('project_id', $this->id)->get(['id', 'report_no'])->each(function ($r) use ($kind, $table): void {
                if (preg_match('/(\d+)\s*$/', (string) $r->report_no, $m)) {
                    $no = self::reportNo($this->code, $kind, (int) $m[1]);
                    if ($no !== $r->report_no) {
                        \Illuminate\Support\Facades\DB::table($table)->where('id', $r->id)->update(['report_no' => $no]);
                    }
                }
            });
        }
    }

    /** @param array<int, string> $names user id => name */
    public function toApi(array $names = []): array
    {
        $name = fn ($id) => $id ? ($names[$id] ?? '') : '';

        return [
            'id' => $this->id,
            'short_name' => $this->short_name ?? '',
            'code' => $this->code ?? '',
            'project' => $this->project ?? '',
            'client_name' => $this->client_name ?? '',
            'contractor_name' => $this->contractor_name ?? '',
            'pmc_name' => $this->pmc_name ?? '',
            'start_date' => $this->start_date?->format('Y-m-d') ?? '',
            'site_hours' => $this->site_hours ?? '',
            'agreement_ref' => $this->agreement_ref ?? '',
            'project_manager_id' => $this->project_manager_id,
            'project_manager' => $name($this->project_manager_id),
            'checker_ids' => $this->checkerIds(),
            'checkers' => array_values(array_filter(array_map($name, $this->checkerIds()))),
            'assigned_ids' => $this->assignedIds(),
            'assigned' => array_values(array_filter(array_map($name, $this->assignedIds()))),
            // Senior Site Engineer: new DPRs start with them picked
            'senior_se_id' => $this->senior_se_id ? (int) $this->senior_se_id : null,
            'senior_se' => $name($this->senior_se_id),
            'client_rep' => $this->client_rep ?? '',
            'work_packages' => array_values(array_filter((array) ($this->work_packages ?? []), 'is_string')),
            'is_active' => (bool) $this->is_active,
            'site_lat' => $this->site_lat,
            'site_lng' => $this->site_lng,
            'site_radius' => (int) ($this->site_radius ?: 200),
            'site_link' => $this->site_link ?? '',
            'man_columns' => array_values(array_filter((array) ($this->man_columns ?? []), 'is_string')) ?: self::MAN_COLUMNS,
            // Client portal: logins ticked for the project, and the client mobiles typed on it
            'client_user_ids' => $this->relationLoaded('clients') ? $this->clients->pluck('id')->map(fn ($id) => (int) $id)->values()->all() : [],
            'client_mobiles' => implode(', ', $this->clientMobiles()),
            // PMC months of the agreement (Monthly report: "PMC Month 2 of 3 (+2 optional)")
            'pmc_months' => $this->pmc_months ? (int) $this->pmc_months : null,
            'pmc_optional_months' => $this->pmc_optional_months ? (int) $this->pmc_optional_months : null,
        ];
    }
}
