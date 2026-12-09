<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Tender;
use App\Models\TenderAnalysis;
use App\Services\TenderAnalysisRunner;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;

/** Tender PDFs read in the background. Everyone sees only their own. */
class TenderAnalysisController extends Controller
{
    /** Waiting, running, and finished ones the user has not looked at yet */
    public function index(Request $request): JsonResponse
    {
        $rows = TenderAnalysis::query()->where('user_id', $request->user()->id)->whereNull('closed_at')->where('status', '!=', 'uploading')->orderBy('id')->get();

        return response()->json(['data' => $rows->map(fn (TenderAnalysis $row) => $row->toApi())]);
    }

    /**
     * Takes the PDF; the scheduler (tender:analyse, every minute) then reads it, one PDF at a time, so a long
     * reading never holds a web process. With a tender the result becomes its summary, without one a new tender.
     */
    public function store(Request $request): JsonResponse
    {
        // One PDF ("document") or the parts of one tender ("documents[]", e.g. the NIT and the bid document), read together
        $request->validate([
            'document' => ['required_without:documents', 'file', 'mimes:pdf', 'max:51200'],
            'documents' => ['required_without:document', 'array', 'min:1', 'max:'.TenderAnalysis::MAX_FILES],
            'documents.*' => ['file', 'mimes:pdf', 'max:51200'],
            'tender_id' => ['nullable', 'integer', 'exists:tenders,id'],
        ], [
            'document.mimes' => 'Upload the tender document as a PDF.',
            'documents.*.mimes' => 'Upload the tender documents as PDFs.',
            'document.max' => 'The PDF is larger than 50 MB.',
            'documents.*.max' => 'A PDF is larger than 50 MB.',
            'documents.max' => 'Choose at most '.TenderAnalysis::MAX_FILES.' PDFs for one tender.',
            'document.uploaded' => 'The PDF could not be uploaded. It may be larger than the server allows.',
            'documents.*.uploaded' => 'A PDF could not be uploaded. It may be larger than the server allows.',
        ]);

        $tenderId = $request->integer('tender_id') ?: null;
        abort_if($tenderId && TenderAnalysis::query()->where('tender_id', $tenderId)->whereIn('status', ['queued', 'running'])->exists(),
            422, 'A document of this tender is already being analysed.');

        $files = $request->hasFile('documents') ? array_values($request->file('documents')) : [$request->file('document')];
        $names = array_map(fn ($file) => $file->getClientOriginalName(), $files);
        // Saved as "uploading", so the scheduler does not start before every part is on the server
        $row = TenderAnalysis::create([
            'user_id' => $request->user()->id,
            'tender_id' => $tenderId,
            'file_name' => mb_strimwidth(implode(' + ', $names), 0, 250, '…'),
            'file_names' => array_map(fn ($n) => mb_substr((string) $n, 0, 200), $names),
            'status' => 'uploading',
        ]);
        try {
            File::ensureDirectoryExists(dirname($row->path()));
            foreach ($files as $i => $file) {
                $file->move(dirname($row->path($i)), basename($row->path($i)));
            }
            $row->update(['status' => 'queued']);
        } catch (\Throwable $e) {
            $row->deleteFile();
            $row->delete();
            throw $e;
        }
        $this->startLocally($row);

        return response()->json(['data' => $row->refresh()->toApi()], 201);
    }

    /**
     * Pages opened before the scheduler took over still call this. It no longer reads the PDF here (that held a
     * web process for many minutes); the scheduler does.
     */
    public function run(Request $request, TenderAnalysis $analysis): JsonResponse
    {
        $this->own($request, $analysis);

        return response()->json(['data' => $analysis->toApi()]);
    }

    /** The local development server has no scheduler running: read it in a separate process at once. */
    private function startLocally(TenderAnalysis $analysis): void
    {
        if (PHP_SAPI !== 'cli-server') {
            return;
        }
        $command = escapeshellarg(PHP_BINARY).' '.escapeshellarg(base_path('artisan')).' tender:analyse '.(int) $analysis->id;
        pclose(popen(PHP_OS_FAMILY === 'Windows' ? "start \"\" /B {$command} > NUL 2>&1" : "{$command} > /dev/null 2>&1 &", 'r'));
    }

    public function show(Request $request, TenderAnalysis $analysis): JsonResponse
    {
        $this->own($request, $analysis);

        return response()->json(['data' => $analysis->toApi(true)]);
    }

    public function retry(Request $request, TenderAnalysis $analysis): JsonResponse
    {
        $this->own($request, $analysis);
        abort_unless($analysis->status === 'failed' && $analysis->paths() !== [], 422, 'This PDF cannot be tried again. Please upload it again.');
        $analysis->update(['status' => 'queued', 'attempts' => 0, 'error' => null, 'next_try_at' => null, 'finished_at' => null, 'closed_at' => null]);
        $this->startLocally($analysis);

        return response()->json(['data' => $analysis->toApi()]);
    }

    /** For a PDF whose tender is already in the list: the result becomes the summary of that tender. */
    public function attach(Request $request, TenderAnalysis $analysis): JsonResponse
    {
        $this->own($request, $analysis);
        $data = $request->validate(['tender_id' => ['required', 'integer', 'exists:tenders,id']]);

        $tender = DB::transaction(function () use ($analysis, $data): Tender {
            $row = TenderAnalysis::query()->lockForUpdate()->findOrFail($analysis->id);
            abort_unless($row->status === 'done' && $row->tender_id === null, 422, 'This analysis is already saved.');
            $tender = Tender::query()->findOrFail($data['tender_id']);
            TenderAnalysisRunner::putOnTender($row, $tender);
            $row->update(['tender_id' => $tender->id, 'closed_at' => now()]);

            return $tender;
        });

        return response()->json(['data' => $tender->toApi()]);
    }

    /** Not shown any more; an unfinished one is stopped. The summary of a saved tender is not touched. */
    public function destroy(Request $request, TenderAnalysis $analysis): JsonResponse
    {
        $this->own($request, $analysis);
        if (in_array($analysis->status, ['queued', 'running'], true)) {
            $analysis->fill(['status' => 'failed', 'error' => 'Cancelled.']);
        }
        $analysis->fill(['closed_at' => now()])->save();
        $analysis->deleteFile();

        return response()->json(['message' => 'Closed']);
    }

    private function own(Request $request, TenderAnalysis $analysis): void
    {
        abort_unless($analysis->user_id === (int) $request->user()->id, 404);
    }
}
