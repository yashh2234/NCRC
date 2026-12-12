<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/**
 * One time: only the named people stay super admin; every other super admin (the tick, or the old Administrator
 * group) becomes job role Admin: every page and approval except Administration and Salary.
 *
 *   php artisan admins:super                  shows who stays and who changes (nothing is changed)
 *   php artisan admins:super --apply          changes them
 *   php artisan admins:super --keep=3,7,12    keep these user ids instead of finding them by name
 */
class SuperAdminsCommand extends Command
{
    protected $signature = 'admins:super {--names=omendra,saksham,yash : First names (or usernames) that stay super admin} {--keep= : User ids that stay super admin, instead of the names} {--apply : Make the change}';

    protected $description = 'Only the named people stay super admin; the other super admins become job role Admin';

    public function handle(): int
    {
        $active = fn ($q) => $q->whereNull('is_active')->orWhere('is_active', true);
        $users = User::query()->with('groups')->where($active)->get();
        $inAdminGroup = DB::table('user_group')->where('group_id', 1)->pluck('user_id')->map(fn ($id) => (int) $id)->all();

        if ($this->option('keep')) {
            $keep = collect(explode(',', (string) $this->option('keep')))->map(fn ($id) => (int) trim($id))->filter()->values();
            $keepUsers = $users->whereIn('id', $keep->all());
            if ($keepUsers->count() !== $keep->count()) {
                $this->error('Some of these ids are not active users: '.$keep->diff($keepUsers->pluck('id'))->implode(', '));

                return self::FAILURE;
            }
        } else {
            $keepUsers = collect();
            foreach (array_filter(array_map('trim', explode(',', strtolower((string) $this->option('names'))))) as $name) {
                $found = $users->filter(fn (User $u) => strtolower(trim((string) $u->firstname)) === $name || strtolower((string) $u->username) === $name);
                if ($found->count() !== 1) {
                    $this->error($found->isEmpty()
                        ? "No active user is named \"$name\"."
                        : "More than one active user is named \"$name\": ".$found->map(fn (User $u) => "#{$u->id} {$u->name} ({$u->username})")->implode(', '));
                    $this->line('Run again with --keep=<ids>, the user ids that stay super admin (see Users).');

                    return self::FAILURE;
                }
                $keepUsers = $keepUsers->merge($found);
            }
        }
        // The system account (user 1) always stays
        $keepIds = $keepUsers->pluck('id')->map(fn ($id) => (int) $id)->push(1)->unique()->all();

        $isSuper = fn (User $u) => (bool) $u->is_admin || in_array((int) $u->id, $inAdminGroup, true);
        $change = $users->filter(fn (User $u) => $isSuper($u) && ! in_array((int) $u->id, $keepIds, true));

        $this->info('Stay super admin:');
        foreach ($users->whereIn('id', $keepIds) as $u) {
            $this->line("  #{$u->id}  {$u->name}  ({$u->username})");
        }
        $this->info('Become job role Admin (all pages and approvals except Administration and Salary):');
        foreach ($change as $u) {
            $this->line("  #{$u->id}  {$u->name}  ({$u->username})".((bool) $u->is_admin ? '' : '  [old Administrator group]'));
        }
        if ($change->isEmpty()) {
            $this->line('  nobody');
        }

        if (! $this->option('apply')) {
            $this->warn('Nothing changed. Run again with --apply to make the change.');

            return self::SUCCESS;
        }

        DB::transaction(function () use ($keepIds, $change): void {
            User::query()->whereIn('id', $keepIds)->update(['is_admin' => true]);
            foreach ($change as $u) {
                $u->forceFill(['is_admin' => false, 'tracker_role' => User::OFFICE_ADMIN_ROLE])->save();
                DB::table('user_group')->where('user_id', $u->id)->where('group_id', 1)->delete();
            }
        });
        $this->info('Done: '.count($keepIds).' super admins, '.$change->count().' changed to job role Admin.');

        return self::SUCCESS;
    }
}
