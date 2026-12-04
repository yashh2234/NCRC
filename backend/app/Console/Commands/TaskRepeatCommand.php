<?php

namespace App\Console\Commands;

use App\Services\TaskRepeater;
use Illuminate\Console\Command;

/** Each morning: today's copy of every repeating task */
class TaskRepeatCommand extends Command
{
    protected $signature = 'tasks:repeat';

    protected $description = 'Make today\'s tasks from the repeating tasks';

    public function handle(TaskRepeater $repeater): int
    {
        $this->info($repeater->run().' task(s) made.');

        return self::SUCCESS;
    }
}
