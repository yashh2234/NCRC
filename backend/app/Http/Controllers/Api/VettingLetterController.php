<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Models\VettingLetter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Business → Dispatch Letter: vetting letters to a college, and standard letters. Page key dispatch_letter. */
class VettingLetterController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $this->allowed($request);

        return response()->json(['data' => VettingLetter::query()->latest('id')->get()->map(fn (VettingLetter $l) => $l->toApi())]);
    }

    public function show(Request $request, VettingLetter $vettingLetter): JsonResponse
    {
        $this->allowed($request);

        return response()->json(['data' => $vettingLetter->toApi()]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $this->allowed($request);
        $values = $this->validated($request);
        $values['ref_no'] = $values['ref_no'] ?: $this->nextRef();
        $letter = VettingLetter::create($values + ['created_by' => $user->id, 'updated_by' => $user->id]);

        return response()->json(['data' => $letter->toApi()], 201);
    }

    public function update(Request $request, VettingLetter $vettingLetter): JsonResponse
    {
        $user = $this->allowed($request);
        $values = $this->validated($request);
        $values['ref_no'] = $values['ref_no'] ?: ($vettingLetter->ref_no ?: $this->nextRef());
        $vettingLetter->update($values + ['updated_by' => $user->id]);

        return response()->json(['data' => $vettingLetter->toApi()]);
    }

    public function destroy(Request $request, VettingLetter $vettingLetter): JsonResponse
    {
        $this->allowed($request);
        $vettingLetter->delete();

        return response()->json(['message' => 'Letter deleted']);
    }

    /** The next Ref. No. of this financial year: NCS/LLP/DL/2026-27/001 (DL = Dispatch Letter) */
    public function nextNumber(Request $request): JsonResponse
    {
        $this->allowed($request);

        return response()->json(['data' => $this->nextRef()]);
    }

    private function nextRef(): string
    {
        $now = now();
        $start = $now->month >= 4 ? $now->year : $now->year - 1;
        $prefix = sprintf('NCS/LLP/DL/%d-%02d/', $start, ($start + 1) % 100);
        $max = 0;
        $digits = 3;
        VettingLetter::query()->where('ref_no', 'like', $prefix.'%')->pluck('ref_no')->each(function ($ref) use ($prefix, &$max, &$digits): void {
            $tail = substr((string) $ref, strlen($prefix));
            if (ctype_digit($tail) && (int) $tail >= $max) {
                $max = (int) $tail;
                $digits = max(3, strlen($tail));
            }
        });

        return $prefix.str_pad((string) ($max + 1), $digits, '0', STR_PAD_LEFT);
    }

    private function validated(Request $request): array
    {
        $standard = $request->input('kind') === 'standard';
        $values = $request->validate([
            'kind' => ['nullable', 'in:vetting,standard'],
            'reference' => ['nullable', 'string', 'max:2000'],
            'salutation' => ['nullable', 'string', 'max:150'],
            'body' => [$standard ? 'required' : 'nullable', 'string', 'max:20000'],
            'ref_no' => ['nullable', 'string', 'max:100'],
            'letter_date' => ['nullable', 'date'],
            'to_address' => ['nullable', 'string', 'max:2000'],
            'kind_attn' => ['nullable', 'string', 'max:500'],
            'subject' => ['nullable', 'string', 'max:1000'],
            'projects' => [$standard ? 'nullable' : 'required', 'array', $standard ? 'min:0' : 'min:1', 'max:50'],
            'projects.*.name' => ['nullable', 'string', 'max:1000'],
            'projects.*.contractor' => ['nullable', 'string', 'max:500'],
            'projects.*.department' => ['nullable', 'string', 'max:500'],
            'projects.*.structure' => ['nullable', 'string', 'max:500'],
            'projects.*.hidden' => ['nullable', 'array', 'max:3'],
            'projects.*.hidden.*' => ['string', 'in:contractor,department,structure'],
            'enclosures' => ['nullable', 'array', 'max:30'],
            'enclosures.*.text' => ['nullable', 'string', 'max:500'],
            'enclosures.*.on' => ['nullable', 'boolean'],
            'signatory_name' => ['nullable', 'string', 'max:150'],
            'signatory_designation' => ['nullable', 'string', 'max:150'],
            'signatory_mobile' => ['nullable', 'string', 'max:30'],
            'show_mobile' => ['nullable', 'boolean'],
        ], [
            'projects.required' => 'Add at least one project.',
            'body.required' => 'Write the body of the letter.',
        ]);
        $values['kind'] = $standard ? 'standard' : 'vetting';
        foreach (['reference', 'salutation', 'body'] as $key) {
            $values[$key] = isset($values[$key]) && trim((string) $values[$key]) !== '' ? rtrim((string) $values[$key]) : null;
        }
        if ($standard) {
            // A standard letter has no projects or enclosures; its signature is fixed
            $values['projects'] = [];
            $values['enclosures'] = [];

            return $this->common($values);
        }

        $values['projects'] = array_values(array_filter(array_map(fn ($p) => [
            'name' => trim((string) ($p['name'] ?? '')),
            'contractor' => trim((string) ($p['contractor'] ?? '')),
            'department' => trim((string) ($p['department'] ?? '')),
            'structure' => trim((string) ($p['structure'] ?? '')),
            // Lines taken out of this project (not printed)
            'hidden' => array_values(array_intersect(['contractor', 'department', 'structure'], is_array($p['hidden'] ?? null) ? $p['hidden'] : [])),
        ], $values['projects'] ?? []), fn ($p) => $p['name'].$p['contractor'].$p['department'].$p['structure'] !== ''));
        abort_if($values['projects'] === [], 422, 'Enter the name of work of at least one project.');

        $values['enclosures'] = array_values(array_filter(array_map(fn ($e) => [
            'text' => trim((string) ($e['text'] ?? '')),
            'on' => (bool) ($e['on'] ?? false),
        ], $values['enclosures'] ?? []), fn ($e) => $e['text'] !== ''));

        return $this->common($values);
    }

    private function common(array $values): array
    {
        foreach (['ref_no', 'letter_date', 'to_address', 'kind_attn', 'subject', 'signatory_name', 'signatory_designation', 'signatory_mobile'] as $key) {
            $values[$key] = isset($values[$key]) && trim((string) $values[$key]) !== '' ? trim((string) $values[$key]) : null;
        }

        $values['show_mobile'] = (bool) ($values['show_mobile'] ?? true);

        return $values;
    }

    private function allowed(Request $request): User
    {
        $user = $request->user();
        abort_unless($user instanceof User && $user->canOpen('dispatch_letter'), 403, 'You do not have access to Dispatch Letters.');

        return $user;
    }
}
