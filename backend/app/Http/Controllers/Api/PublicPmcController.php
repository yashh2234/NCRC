<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\PmcMonthlyReport;
use App\Models\PmcPourCard;
use App\Models\PmcReport;
use App\Models\PmcScheduleUpdate;
use App\Models\PmcVisitReport;
use App\Models\PmcWeeklyReport;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Public view of an approved PMC report (final site visit report), opened from the QR code on its print:
 * reports.namotech.in/{d|w|v|s|m|p}/{token}. No login: the random token is the key. The same data the client portal
 * gives for the print (no comments, nothing about the team's own work), and the photos the sheet uses.
 */
class PublicPmcController extends Controller
{
    /** Link letter => model (d daily, w weekly, v site visit, s schedule update, m monthly, p pour card) */
    private const KINDS = [
        'd' => PmcReport::class,
        'w' => PmcWeeklyReport::class,
        'v' => PmcVisitReport::class,
        's' => PmcScheduleUpdate::class,
        'm' => PmcMonthlyReport::class,
        'p' => PmcPourCard::class,
    ];

    /** Project fields never shown (other clients' logins and mobiles, the site's location, the team) */
    private const HIDDEN_PROJECT = ['client_user_ids', 'client_mobiles', 'site_lat', 'site_lng', 'site_link', 'assigned_ids', 'work_packages'];

    public function show(string $kind, string $token): JsonResponse
    {
        $report = $this->find($kind, $token);
        $report->loadMissing('project');
        $p = $report->project;
        abort_unless($p, 404, 'Report not found or not valid');
        $names = $this->names([
            $report->submitted_by ?? null, $report->created_by ?? null, $report->approved_by ?? null, $report->finalised_by ?? null,
            $report->poured_by ?? null, $report->closed_by ?? null,
            ...$p->assignedIds(),
        ]);
        $row = $report->toApi($names);
        unset($row['return_reason'], $row['created_by'], $row['submitted_by']);
        $project = array_diff_key($p->toApi($names), array_flip(self::HIDDEN_PROJECT));
        if ($report instanceof PmcReport) {
            $row['pours'] = PmcPourCard::forDay($report->project_id, $report->report_date);
        }

        return response()->json(['data' => $row + ['project' => $project]])
            ->header('Cache-Control', 'no-store')
            ->header('X-Robots-Tag', 'noindex, nofollow');
    }

    /** A photo the report's sheet uses (a weekly report's come from its DPRs: ?report={dpr id}) */
    public function file(Request $request, string $kind, string $token, string $name): StreamedResponse
    {
        abort_unless(preg_match('/^[A-Za-z0-9]{24}\.(jpg|jpeg|png|webp)$/', $name) === 1, 404);
        $report = $this->find($kind, $token);
        $path = match (true) {
            $report instanceof PmcReport => in_array($name, $report->files(), true) ? 'pmc/'.$report->id.'/'.$name : null,
            $report instanceof PmcVisitReport => in_array($name, $report->files(), true) ? $report->dir().'/'.$name : null,
            $report instanceof PmcWeeklyReport => $this->weeklyPhoto($report, (int) $request->query('report'), $name),
            default => null,
        };
        $disk = Storage::disk('local');
        abort_unless($path && $disk->exists($path), 404);

        return $disk->response($path, null, ['Cache-Control' => 'private, max-age=86400', 'X-Robots-Tag' => 'noindex, nofollow']);
    }

    /** A DPR photo the weekly report uses, of an approved DPR of the same project */
    private function weeklyPhoto(PmcWeeklyReport $weekly, int $dprId, string $name): ?string
    {
        if ($dprId <= 0 || ! in_array($name, $weekly->photoRefs()[$dprId] ?? [], true)) {
            return null;
        }
        $ok = PmcReport::query()->whereKey($dprId)->where('project_id', $weekly->project_id)->where('status', 'approved')->exists();

        return $ok ? 'pmc/'.$dprId.'/'.$name : null;
    }

    private function find(string $kind, string $token): Model
    {
        $class = self::KINDS[$kind] ?? null;
        abort_unless($class && preg_match('/^[A-Za-z0-9]{16,40}$/', $token) === 1, 404);
        $report = $class::query()->where('public_token', $token)->first();
        abort_unless($report && $report->isPublic(), 404, 'Report not found or not valid');

        return $report;
    }

    /** @return array<int, string> */
    private function names(array $ids): array
    {
        $ids = array_values(array_unique(array_filter(array_map('intval', $ids))));

        return $ids ? User::query()->whereIn('id', $ids)->get()->mapWithKeys(fn (User $u) => [$u->id => $u->name])->all() : [];
    }
}
