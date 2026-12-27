<?php

namespace App\Models;

use App\Models\Concerns\HasPublicToken;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/**
 * PMC: one Concrete Pour Card (format Concrete_Pour_Card Rev 2), one per pour. Part A (pre-pour inspection) is sent for
 * pour approval: the hold point, no concrete before the PMC approves. Then Part B (pour record, truck by truck) is filled
 * and the card is marked Poured; Part C (cube results, curing) is filled when the results come and the Project Manager
 * closes the card. The sheet lives in `data`.
 *
 * Status: draft → submitted (waiting for approval) → approved (approved to pour) or rejected (not approved, re-inspect,
 * then sent again) → poured → closed.
 */
class PmcPourCard extends Model
{
    use HasPublicToken;

    public const STATUSES = ['draft', 'submitted', 'approved', 'rejected', 'poured', 'closed'];

    /** Approved to pour, or later: counted as a signed pour card; shown on the DPR, the client portal and the QR page */
    public const SIGNED = ['approved', 'poured', 'closed'];

    public const DECISIONS = ['approved', 'comments', 'not_approved'];

    protected $fillable = [
        'project_id', 'report_no', 'pour_date', 'status', 'decision', 'decision_note', 'submitted_by', 'submitted_at',
        'approved_by', 'approved_at', 'poured_by', 'poured_at', 'closed_by', 'closed_at', 'data', 'created_by', 'updated_by',
        'task7_id', 'task28_id',
    ];

    protected $casts = [
        'pour_date' => 'date',
        'submitted_at' => 'datetime',
        'approved_at' => 'datetime',
        'poured_at' => 'datetime',
        'closed_at' => 'datetime',
        'data' => 'array',
    ];

    public function project()
    {
        return $this->belongsTo(PmcProject::class, 'project_id');
    }

    public function isPublic(): bool
    {
        return in_array($this->status, self::SIGNED, true);
    }

    private function d(): array
    {
        return is_array($this->data) ? $this->data : [];
    }

    private static function number($v): ?float
    {
        $s = str_replace(',', '', trim(is_scalar($v) ? (string) $v : ''));

        return $s !== '' && is_numeric($s) ? (float) $s : null;
    }

    /** Concrete poured (cum): the total typed, else the trucks added up */
    public function pouredQty(): float
    {
        $typed = self::number($this->d()['total_poured'] ?? null);
        if ($typed !== null) {
            return $typed;
        }
        $sum = 0.0;
        foreach ((array) ($this->d()['trucks'] ?? []) as $t) {
            if (is_array($t)) {
                $sum += self::number($t['qty'] ?? null) ?? 0.0;
            }
        }

        return round($sum, 3);
    }

    /** Cube sets cast: the number typed, else the cube lines with an ID */
    public function cubeSets(): int
    {
        $typed = self::number($this->d()['cube_sets'] ?? null);
        if ($typed !== null) {
            return (int) $typed;
        }

        return count(array_filter($this->cubes(), fn ($c) => trim((string) ($c['id'] ?? '')) !== ''));
    }

    /** The cube lines that have something written @return array<int, array> */
    public function cubes(): array
    {
        return array_values(array_filter((array) ($this->d()['cubes'] ?? []), fn ($c) => is_array($c)
            && implode('', array_map(fn ($v) => trim(is_scalar($v) ? (string) $v : ''), $c)) !== ''));
    }

    /** Cube results: [pass, fail] */
    public function cubeResults(): array
    {
        $pass = 0;
        $fail = 0;
        foreach ($this->cubes() as $c) {
            $r = (string) ($c['result'] ?? '');
            $pass += $r === 'pass' ? 1 : 0;
            $fail += $r === 'fail' ? 1 : 0;
        }

        return [$pass, $fail];
    }

    /** Every cube line has its result of that age (7 or 28 days); false while no cube line is written */
    public function hasResults(int $days): bool
    {
        $key = $days === 7 ? 'd7' : 'd28';
        $cubes = $this->cubes();

        return $cubes !== [] && ! array_filter($cubes, fn ($c) => trim((string) ($c[$key] ?? '')) === '');
    }

    /** Element as printed: "Footing", or what was typed for Other */
    public function elementText(): string
    {
        $d = $this->d();
        $e = trim((string) ($d['element'] ?? ''));

        return $e === 'Other' ? (trim((string) ($d['element_other'] ?? '')) ?: 'Other') : $e;
    }

    public function gradeText(): string
    {
        $d = $this->d();
        $g = trim((string) ($d['grade'] ?? ''));

        return $g === 'Other' ? trim((string) ($d['grade_other'] ?? '')) : $g;
    }

    /** One line for the DPR of the pour date and the lists */
    public function summary(): array
    {
        $d = $this->d();
        $qty = $this->pouredQty();

        return [
            'id' => $this->id,
            'report_no' => $this->report_no ?? '',
            'status' => $this->status,
            'element' => $this->elementText(),
            'location' => trim((string) ($d['location'] ?? '')),
            'grade' => $this->gradeText(),
            'qty' => $qty > 0 ? rtrim(rtrim(number_format($qty, 3, '.', ''), '0'), '.') : trim((string) ($d['est_qty'] ?? '')),
            'poured' => $qty > 0,
        ];
    }

    /** The signed pour cards of a project on a day (the DPR of that date shows them) */
    public static function forDay(int $projectId, Carbon|string|null $date): array
    {
        if (! $date) {
            return [];
        }

        return self::query()->where('project_id', $projectId)->whereIn('status', self::SIGNED)
            ->whereDate('pour_date', Carbon::parse($date)->toDateString())->orderBy('id')->get()
            ->map(fn (PmcPourCard $c) => $c->summary())->values()->all();
    }

    /** @param array<int, string> $names user id => name */
    public function toApi(array $names = [], bool $full = true): array
    {
        $name = fn ($id) => $id ? ($names[$id] ?? '') : '';
        $row = [
            'id' => $this->id,
            'project_id' => $this->project_id,
            'report_no' => $this->report_no ?? '',
            'pour_date' => $this->pour_date?->format('Y-m-d') ?? '',
            'status' => in_array($this->status, self::STATUSES, true) ? $this->status : 'draft',
            'decision' => in_array($this->decision, self::DECISIONS, true) ? $this->decision : '',
            'decision_note' => $this->decision_note ?? '',
            'submitted_by' => $this->submitted_by,
            'submitted_by_name' => $name($this->submitted_by),
            'submitted_at' => $this->submitted_at?->toIso8601String(),
            'approved_by_name' => $name($this->approved_by),
            'approved_at' => $this->approved_at?->toIso8601String(),
            'poured_by_name' => $name($this->poured_by),
            'poured_at' => $this->poured_at?->toIso8601String(),
            'closed_by_name' => $name($this->closed_by),
            'closed_at' => $this->closed_at?->toIso8601String(),
            'created_by' => $this->created_by,
            'created_by_name' => $name($this->created_by),
            'updated_at' => $this->updated_at?->toIso8601String(),
            'public_token' => $this->publicTokenForApi(),
            'element' => $this->elementText(),
            'location' => trim((string) ($this->d()['location'] ?? '')),
            'grade' => $this->gradeText(),
            'qty' => $this->summary()['qty'],
            'cubes_done' => [7 => $this->hasResults(7), 28 => $this->hasResults(28)],
        ];
        if ($full) {
            $row['data'] = is_array($this->data) ? $this->data : (object) [];
        }

        return $row;
    }
}
