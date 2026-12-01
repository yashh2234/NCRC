<?php

namespace App\Console\Commands;

use App\Models\SalaryBankDetail;
use App\Models\SalaryStructure;
use App\Models\User;
use Illuminate\Console\Command;

/**
 * Loads the fixed CTC of each user from a CSV (columns: user_id, name, designation, ctc, account_no, ifsc, bank_name)
 * and locks it. A user is found by user_id, or else by exactly the same full name; nothing is guessed. A user who
 * already has a CTC is skipped: once loaded it never changes.
 */
class SalaryImportCommand extends Command
{
    protected $signature = 'salary:import {file : CSV file} {--dry : Only show what would be loaded}';

    protected $description = 'Load and lock the fixed monthly CTC of users from a CSV';

    public function handle(): int
    {
        $path = (string) $this->argument('file');
        if (! is_readable($path) || ($handle = fopen($path, 'r')) === false) {
            $this->error("Cannot read {$path}");

            return self::FAILURE;
        }
        $header = array_map(fn ($h) => strtolower(trim((string) $h, " \t\n\r\0\x0B\u{FEFF}")), fgetcsv($handle) ?: []);
        foreach (['name', 'ctc'] as $need) {
            if (! in_array($need, $header, true)) {
                $this->error("The CSV needs a \"{$need}\" column.");

                return self::FAILURE;
            }
        }

        $key = fn (string $name) => preg_replace('/\s+/', ' ', mb_strtolower(trim($name)));
        $users = User::query()->get()->filter(fn (User $u) => ! $u->isSuperAdmin());
        $byName = $users->groupBy(fn (User $u) => $key($u->name));
        $dry = (bool) $this->option('dry');
        $loaded = $skipped = 0;
        $unmatched = [];

        while (($line = fgetcsv($handle)) !== false) {
            if ($line === [null] || count(array_filter($line, fn ($c) => trim((string) $c) !== '')) === 0) {
                continue;
            }
            $row = array_combine($header, array_pad(array_slice($line, 0, count($header)), count($header), ''));
            $name = trim((string) $row['name']);
            $ctc = (float) str_replace(',', '', (string) $row['ctc']);
            $id = (int) ($row['user_id'] ?? 0);

            $user = $id ? $users->firstWhere('id', $id) : null;
            if (! $id) {
                $same = $byName->get($key($name), collect());
                $user = $same->count() === 1 ? $same->first() : null;
            }
            if (! $user) {
                $unmatched[] = $name.($id ? " (no user {$id})" : '');

                continue;
            }
            if ($ctc <= 0) {
                $this->warn("{$name}: no CTC, skipped.");
                $skipped++;

                continue;
            }
            if (SalaryStructure::query()->where('user_id', $user->id)->exists()) {
                $this->line("{$name} → {$user->name} (#{$user->id}): CTC already locked, skipped.");
                $skipped++;

                continue;
            }

            $this->info(($dry ? 'Would lock ' : 'Locked ')."{$name} → {$user->name} (#{$user->id}): ₹".number_format($ctc, 2));
            if (! $dry) {
                SalaryStructure::create(['user_id' => $user->id, 'ctc' => $ctc, 'designation' => trim((string) ($row['designation'] ?? '')) ?: null]);
                $bank = array_map(fn ($v) => trim((string) $v) ?: null, ['account_no' => $row['account_no'] ?? '', 'ifsc' => strtoupper((string) ($row['ifsc'] ?? '')), 'bank_name' => $row['bank_name'] ?? '']);
                if (array_filter($bank) && ! SalaryBankDetail::query()->where('user_id', $user->id)->exists()) {
                    SalaryBankDetail::create(['user_id' => $user->id] + $bank);
                }
            }
            $loaded++;
        }
        fclose($handle);

        $this->newLine();
        $this->line(($dry ? 'Would lock' : 'Locked').": {$loaded} · skipped: {$skipped}");
        if ($unmatched) {
            $this->warn('Not matched to a user (put the user id in the user_id column and run again):');
            foreach ($unmatched as $name) {
                $this->line("  - {$name}");
            }
            $this->newLine();
            $this->line('Users:');
            foreach ($users->sortBy('id') as $u) {
                $this->line("  #{$u->id}  {$u->name}".($u->is_active === false ? '  (inactive)' : ''));
            }
        }

        return self::SUCCESS;
    }
}
