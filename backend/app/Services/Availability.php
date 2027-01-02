<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Collection;

/**
 * Who can be given work on a day: nobody on leave, and (for tasks) nobody who has not checked in yet or is at a site.
 * Super admins never block (they keep no attendance rules here), nor do people whose attendance is not kept.
 * A Super admin may still give work to someone blocked: the screen warns, the server lets it through.
 */
class Availability
{
    public function __construct(private AttendanceBook $book) {}

    /**
     * Why each blocked user cannot be given work on the day; users not listed are free.
     *
     * @return array<int, array{status: string, label: string}>
     */
    public function blocked(string $date, bool $needCheckIn): array
    {
        $people = $this->kept();
        if ($people->isEmpty()) {
            return [];
        }
        $days = $this->book->days($people->pluck('id')->map(fn ($id) => (int) $id)->all(), $date, $date);
        $out = [];
        foreach ($days as $id => $byDate) {
            $day = $byDate[$date] ?? null;
            $reason = $day ? $this->reason($day, $needCheckIn) : null;
            if ($reason) {
                $out[(int) $id] = $reason;
            }
        }

        return $out;
    }

    /** Leave on any day of the range (a visit over several days): user id => why */
    public function onLeaveBetween(string $from, string $to): array
    {
        $people = $this->kept();
        if ($people->isEmpty()) {
            return [];
        }
        $out = [];
        foreach ($this->book->days($people->pluck('id')->map(fn ($id) => (int) $id)->all(), $from, $to) as $id => $byDate) {
            foreach ($byDate as $date => $day) {
                if (($day['status'] ?? null) === 'leave') {
                    $out[(int) $id] = ['status' => 'leave', 'label' => 'On leave '.date('d/m/Y', strtotime($date))];
                    break;
                }
            }
        }

        return $out;
    }

    /**
     * Stops giving work to blocked users, unless a Super admin gives it.
     *
     * @param  int[]  $userIds  the people newly given the work
     * @param  array<int, array{status: string, label: string}>  $blocked
     */
    public function guard(User $by, array $userIds, array $blocked): void
    {
        if ($by->isFullAdmin()) {
            return;
        }
        $names = User::query()->whereIn('id', array_keys(array_intersect_key($blocked, array_flip(array_map('intval', $userIds)))))->get()
            ->map(fn (User $u) => $u->name.' ('.strtolower($blocked[(int) $u->id]['label']).')');
        abort_if($names->isNotEmpty(), 422, 'Cannot be given work now: '.$names->implode(', ').'.');
    }

    /** @return array{status: string, label: string}|null */
    private function reason(array $day, bool $needCheckIn): ?array
    {
        // Checked in at a site / client visit (until they check out there): no tasks
        if ($needCheckIn && ! empty($day['on_site'])) {
            return ['status' => 'on_site', 'label' => 'On site'];
        }

        return match ($day['status'] ?? null) {
            'leave' => ['status' => 'leave', 'label' => 'On leave'],
            // Checked in without location, not approved yet
            'waiting' => $needCheckIn ? ['status' => 'not_in', 'label' => 'Check-in waiting for approval'] : null,
            'absent' => ['status' => 'absent', 'label' => 'Absent'],
            // Not in yet (a half-day leave too, until they come in)
            'not_in' => $needCheckIn ? ['status' => 'not_in', 'label' => ($day['leave'] ?? null) ? 'Half-day leave, not in yet' : 'Not checked in'] : null,
            default => null,
        };
    }

    /** People whose attendance is kept, Super admins left out (always free) */
    private function kept(): Collection
    {
        return $this->book->people()->reject(fn (User $u) => $u->isFullAdmin())->values();
    }
}
