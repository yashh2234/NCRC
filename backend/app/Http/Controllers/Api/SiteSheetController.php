<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\SiteSheet;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Reports → Site Data (page key site_data): the saved Rebound Hammer / UPV site data sheets.
 * Same access as NDT Reports. One request lists them all when the page opens.
 */
class SiteSheetController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $this->allowed($request);
        $sheets = SiteSheet::query()->orderByDesc('id')->get();
        $names = User::query()->whereIn('id', $sheets->pluck('created_by')->filter()->unique())->get()->mapWithKeys(fn (User $u) => [$u->id => $u->name])->all();

        return response()->json(['data' => $sheets->map(fn (SiteSheet $s) => $s->toApi($names))->values()]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $this->allowed($request);
        $sheet = SiteSheet::create($this->validated($request) + ['created_by' => $user->id, 'updated_by' => $user->id]);

        return response()->json(['data' => $sheet->toApi([$user->id => $user->name])], 201);
    }

    public function update(Request $request, SiteSheet $siteSheet): JsonResponse
    {
        $user = $this->allowed($request);
        $siteSheet->update($this->validated($request) + ['updated_by' => $user->id]);
        $by = $siteSheet->created_by ? User::query()->find($siteSheet->created_by) : null;

        return response()->json(['data' => $siteSheet->toApi($by ? [$by->id => $by->name] : [])]);
    }

    /** The one who saved it, or an admin */
    public function destroy(Request $request, SiteSheet $siteSheet): JsonResponse
    {
        $user = $this->allowed($request);
        abort_unless($user->isFullAdmin() || (int) $siteSheet->created_by === (int) $user->id, 403, 'Only the one who saved it or an admin can delete this sheet.');
        $siteSheet->delete();

        return response()->json(['message' => 'Deleted']);
    }

    private function validated(Request $request): array
    {
        $data = $request->validate([
            'kind' => ['required', 'in:'.implode(',', SiteSheet::KINDS)],
            'job_no' => ['nullable', 'string', 'max:255'],
            'location' => ['nullable', 'string', 'max:255'],
            'gps' => ['nullable', 'string', 'max:60'],
            'site_date' => ['nullable', 'date'],
            'office_date' => ['nullable', 'date'],
            'grade' => ['nullable', 'in:le25,gt25'],
            'rows' => ['present', 'array', 'max:200'],
            'rows.*' => ['array', 'max:12'],
            'rows.*.*' => ['nullable', 'string', 'max:500'],
            'tested_by' => ['nullable', 'string', 'max:255'],
            'verified_by' => ['nullable', 'string', 'max:255'],
        ]);
        // Empty rows are not kept
        $rows = array_values(array_filter(array_map(fn ($r) => array_map(fn ($v) => trim((string) $v), $r), $data['rows']), fn ($r) => implode('', $r) !== ''));

        return [
            'kind' => $data['kind'],
            'job_no' => trim((string) ($data['job_no'] ?? '')) ?: null,
            'location' => trim((string) ($data['location'] ?? '')) ?: null,
            'gps' => trim((string) ($data['gps'] ?? '')) ?: null,
            'site_date' => $data['site_date'] ?? null,
            'office_date' => $data['office_date'] ?? null,
            'grade' => $data['grade'] ?? 'gt25',
            'rows' => $rows,
            'tested_by' => trim((string) ($data['tested_by'] ?? '')) ?: null,
            'verified_by' => trim((string) ($data['verified_by'] ?? '')) ?: null,
        ];
    }

    private function allowed(Request $request): User
    {
        $user = $request->user();
        abort_unless($user instanceof User && $user->canOpen('ndt_reports'), 403, 'You do not have access to Site Data.');

        return $user;
    }
}
