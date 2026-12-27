<?php

namespace App\Console\Commands;

use App\Services\PmcPourTasks;
use Illuminate\Console\Command;

/** Pour cards: a task to enter the cube results 7 and 28 days after the pour (each once per card; small batch) */
class PmcPourCubesCommand extends Command
{
    protected $signature = 'pmc:pour-cubes';

    protected $description = 'Make the 7-day and 28-day cube test tasks of the poured concrete';

    public function handle(PmcPourTasks $tasks): int
    {
        $this->info($tasks->run().' cube test task(s) made');

        return self::SUCCESS;
    }
}
