<?php

namespace App\Console\Commands;

use App\Services\TenderDeadlines;
use Illuminate\Console\Command;

/** Tenders closing in 4 days or less: the daily task and reminder at 10:00, a second reminder at 15:00 (holidays too) */
class TenderDeadlinesCommand extends Command
{
    protected $signature = 'tender:deadlines {slot=morning : morning (task + reminder) or afternoon (reminder only)}';

    protected $description = 'Daily task and reminders for tenders closing in 4 days or less, until submitted';

    public function handle(TenderDeadlines $deadlines): int
    {
        if ($this->argument('slot') === 'afternoon') {
            $this->info($deadlines->afternoon().' tender(s) reminded');
        } else {
            $this->info($deadlines->morning().' task(s) made');
        }

        return self::SUCCESS;
    }
}
