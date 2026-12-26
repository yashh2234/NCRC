<?php

namespace App\Console\Commands;

use App\Models\PmcProject;
use App\Models\PmcWeeklyReport;
use App\Services\PmcWeeklyFill;
use Illuminate\Console\Command;
use Illuminate\Support\Carbon;

/**
 * Weekly reports the DPR approval did not make (the last day's DPR was never approved): made 2 days after the week
 * ended, when the week has at least one approved DPR. Only weeks that ended in the last 14 days, so old weeks are not
 * filled in all at once.
 */
class PmcWeeklyAutoCommand extends Command
{
    protected $signature = 'pmc:weekly-auto';

    protected $description = 'Make the weekly reports of weeks that ended 2+ days ago and have approved DPRs';

    public function handle(PmcWeeklyFill $filler): int
    {
        $today = Carbon::today('Asia/Kolkata');
        $made = 0;
        $started = microtime(true);
        foreach (PmcProject::query()->where('is_active', true)->get() as $project) {
            // Week ends from 14 days ago to 2 days ago
            $seen = [];
            for ($back = 2; $back <= 14; $back++) {
                $start = PmcWeeklyReport::weekStartFor($project, $today->copy()->subDays($back))->toDateString();
                if (isset($seen[$start]) || Carbon::parse($start)->addDays(6)->gt($today->copy()->subDays(2))) {
                    continue;
                }
                $seen[$start] = true;
                if (PmcWeeklyReport::query()->where('project_id', $project->id)->whereDate('week_start', $start)->exists()) {
                    continue;
                }
                try {
                    if ($filler->ensureFor($project, $start, true)) {
                        $made++;
                    }
                } catch (\Throwable $e) {
                    report($e);
                }
            }
            if (microtime(true) - $started > 120) {
                break;
            }
        }
        $this->info("{$made} weekly report(s) made");

        return self::SUCCESS;
    }
}
