<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Client;
use App\Models\NdtChapter;
use App\Models\NdtReport;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Business → NDT Report (page key ndt_reports): short NDT reports and structural audits.
 * Photos and site plans are private files (storage/app/ndt/{id}); the page loads them with the login token.
 * The repair-chapter library can be changed by full admins.
 */
class NdtReportController extends Controller
{
    private const DISK = 'local';

    public function index(Request $request): JsonResponse
    {
        $this->allowed($request);

        return response()->json(['data' => NdtReport::query()->latest('id')->limit(500)->get()->map(fn (NdtReport $r) => $r->toApi(false))]);
    }

    public function show(Request $request, NdtReport $ndtReport): JsonResponse
    {
        $this->allowed($request);

        return response()->json(['data' => $ndtReport->toApi()]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $this->allowed($request);
        $values = $this->validated($request);
        $values['report_no'] = $values['report_no'] ?: $this->nextNo();
        $report = NdtReport::create($values + ['created_by' => $user->id, 'updated_by' => $user->id]);
        $this->claimFiles($report, $values['data']);

        return response()->json(['data' => $report->toApi()], 201);
    }

    public function update(Request $request, NdtReport $ndtReport): JsonResponse
    {
        $user = $this->allowed($request);
        $values = $this->validated($request);
        $values['report_no'] = $values['report_no'] ?: ($ndtReport->report_no ?: $this->nextNo());
        $before = $ndtReport->files();
        $ndtReport->update($values + ['updated_by' => $user->id]);
        $this->claimFiles($ndtReport, $values['data']);
        // Photos taken out of the report are deleted
        foreach (array_diff($before, $ndtReport->files()) as $gone) {
            Storage::disk(self::DISK)->delete($this->dir($ndtReport->id).'/'.$gone);
        }

        return response()->json(['data' => $ndtReport->toApi()]);
    }

    public function destroy(Request $request, NdtReport $ndtReport): JsonResponse
    {
        $this->allowed($request);
        Storage::disk(self::DISK)->deleteDirectory($this->dir($ndtReport->id));
        $ndtReport->delete();

        return response()->json(['message' => 'Report deleted']);
    }

    public function nextNumber(Request $request): JsonResponse
    {
        $this->allowed($request);

        return response()->json(['data' => $this->nextNo()]);
    }

    /** A photo or site plan (already made smaller in the browser). New reports keep it under "new" until saved. */
    public function upload(Request $request): JsonResponse
    {
        $this->allowed($request);
        $request->validate([
            'file' => ['required', 'file', 'mimes:jpg,jpeg,png,webp', 'max:8192'],
            'report_id' => ['nullable', 'integer'],
        ]);
        $reportId = (int) $request->input('report_id');
        $folder = $reportId && NdtReport::query()->whereKey($reportId)->exists() ? $this->dir($reportId) : 'ndt/new';
        $ext = strtolower($request->file('file')->getClientOriginalExtension() ?: 'jpg');
        $name = Str::random(24).'.'.(in_array($ext, ['jpg', 'jpeg', 'png', 'webp'], true) ? $ext : 'jpg');
        $request->file('file')->storeAs($folder, $name, self::DISK);

        return response()->json(['data' => ['file' => $name]], 201);
    }

    /** A photo of a report (or one uploaded for a report not saved yet) */
    public function file(Request $request, string $name): StreamedResponse
    {
        $this->allowed($request);
        abort_unless(preg_match('/^[A-Za-z0-9]{24}\.(jpg|jpeg|png|webp)$/', $name) === 1, 404);
        $reportId = (int) $request->query('report');
        $disk = Storage::disk(self::DISK);
        $path = $reportId && $disk->exists($this->dir($reportId).'/'.$name) ? $this->dir($reportId).'/'.$name : 'ndt/new/'.$name;
        abort_unless($disk->exists($path), 404);

        return $disk->response($path, null, ['Cache-Control' => 'private, max-age=86400']);
    }

    /** Clients to pick from (name and address) */
    public function clients(Request $request): JsonResponse
    {
        $this->allowed($request);
        $q = trim((string) $request->query('q', ''));
        if (mb_strlen($q) < 2) {
            return response()->json(['data' => []]);
        }
        $list = Client::query()->where('is_active', true)->where('company_name', 'like', '%'.$q.'%')->orderBy('company_name')->limit(15)
            ->get(['id', 'company_name', 'address', 'city', 'state'])
            ->map(fn (Client $c) => [
                'id' => $c->id, 'name' => $c->company_name,
                'address' => implode(', ', array_filter([trim((string) $c->address), trim((string) $c->city), trim((string) $c->state)])),
            ]);

        return response()->json(['data' => $list]);
    }

    public function chapters(Request $request): JsonResponse
    {
        $this->allowed($request);

        return response()->json(['data' => NdtChapter::query()->orderBy('group')->orderBy('sort')->orderBy('id')->get()->map(fn (NdtChapter $c) => $c->toApi())]);
    }

    public function saveChapter(Request $request, ?NdtChapter $ndtChapter = null): JsonResponse
    {
        $this->admin($request);
        $values = $request->validate([
            'group' => ['required', 'string', 'max:60'],
            'title' => ['required', 'string', 'max:300'],
            'body' => ['nullable', 'string', 'max:100000'],
        ]);
        if ($ndtChapter?->exists) {
            $ndtChapter->update($values);
        } else {
            $ndtChapter = NdtChapter::create($values + ['sort' => (int) NdtChapter::query()->max('sort') + 1]);
        }

        return response()->json(['data' => $ndtChapter->toApi()]);
    }

    public function deleteChapter(Request $request, NdtChapter $ndtChapter): JsonResponse
    {
        $this->admin($request);
        $ndtChapter->delete();

        return response()->json(['message' => 'Chapter deleted']);
    }

    /** NCS/NDT/2026/001: numbered within the calendar year */
    private function nextNo(): string
    {
        $prefix = 'NCS/NDT/'.now()->year.'/';
        $max = 0;
        $digits = 3;
        NdtReport::query()->where('report_no', 'like', $prefix.'%')->pluck('report_no')->each(function ($no) use ($prefix, &$max, &$digits): void {
            $tail = substr((string) $no, strlen($prefix));
            if (ctype_digit($tail) && (int) $tail >= $max) {
                $max = (int) $tail;
                $digits = max(3, strlen($tail));
            }
        });

        return $prefix.str_pad((string) ($max + 1), $digits, '0', STR_PAD_LEFT);
    }

    private function validated(Request $request): array
    {
        $values = $request->validate([
            'kind' => ['required', 'in:short,audit'],
            'report_no' => ['nullable', 'string', 'max:100'],
            'report_date' => ['nullable', 'date'],
            'client_id' => ['nullable', 'integer'],
            'client_name' => ['nullable', 'string', 'max:500'],
            'site_location' => ['nullable', 'string', 'max:2000'],
            'structure_details' => ['nullable', 'string', 'max:500'],
            'work_order' => ['nullable', 'string', 'max:500'],
            'data' => ['required', 'array'],
        ]);
        abort_if(strlen((string) json_encode($values['data'])) > 4_000_000, 422, 'The report is too large to save.');
        foreach (['report_no', 'client_name', 'site_location', 'structure_details', 'work_order'] as $key) {
            $values[$key] = isset($values[$key]) && trim((string) $values[$key]) !== '' ? trim((string) $values[$key]) : null;
        }
        $values['report_date'] = $values['report_date'] ?? null;
        $values['client_id'] = $values['client_id'] ?? null;

        return $values;
    }

    /** Photos uploaded before the report was saved move from ndt/new to the report's folder */
    private function claimFiles(NdtReport $report, array $data): void
    {
        $disk = Storage::disk(self::DISK);
        foreach ($report->files() as $name) {
            if (! $disk->exists($this->dir($report->id).'/'.$name) && $disk->exists('ndt/new/'.$name)) {
                $disk->move('ndt/new/'.$name, $this->dir($report->id).'/'.$name);
            }
        }
    }

    private function dir(int $id): string
    {
        return 'ndt/'.$id;
    }

    private function allowed(Request $request): User
    {
        $user = $request->user();
        abort_unless($user instanceof User && $user->canOpen('ndt_reports'), 403, 'You do not have access to NDT Reports.');

        return $user;
    }

    private function admin(Request $request): User
    {
        $user = $this->allowed($request);
        abort_unless($user->isFullAdmin(), 403, 'Only an admin can change the chapter library.');

        return $user;
    }
}
