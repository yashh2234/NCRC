<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

/**
 * A mailbox: shared with everyone who has Mail access (owner_id null), shared with one team only (owner_id null and an
 * audience: 'pmc' = the PMC team, see User::inPmcTeam), or one user's own.
 */
class MailAccount extends Model
{
    /** Filled in when an account is added; can be changed per account */
    public const DEFAULT_BCC = 'namotech.omendra@gmail.com, manager@namotech.in';

    /** The PMC team's mailbox (pmc@namotech.in): job role PMC and the people on a PMC project */
    public const PMC_TEAM = 'pmc';

    public const AUDIENCES = [self::PMC_TEAM];

    /** @var array<string, bool> */
    private static array $teamBoxes = [];

    protected $fillable = [
        'email', 'from_name', 'username', 'password',
        'imap_host', 'imap_port', 'imap_encryption',
        'smtp_host', 'smtp_port', 'smtp_encryption',
        'sent_folder', 'default_bcc', 'owner_id', 'audience', 'updated_by',
    ];

    protected $hidden = ['password'];

    protected $casts = [
        'password' => 'encrypted',
        'imap_port' => 'integer',
        'smtp_port' => 'integer',
        'owner_id' => 'integer',
    ];

    /**
     * Accounts this user may open: admins every shared one; people with Mail the office ones (no audience); the PMC
     * team the PMC mailbox (job role PMC only that one); and everyone their own. The team's mailbox first for job role
     * PMC, then the shared ones, then their own.
     */
    public static function visibleTo(User $user): Builder
    {
        $office = $user->isFullAdmin() || (! $user->isPmc() && in_array('mail', $user->ownModules(), true));
        $pmc = $user->isFullAdmin() || $user->inPmcTeam();

        return self::query()
            ->where(function (Builder $q) use ($user, $office, $pmc): void {
                $q->where('owner_id', $user->id);
                if ($office) {
                    $q->orWhere(fn (Builder $s) => $s->whereNull('owner_id')->whereNull('audience'));
                }
                if ($pmc) {
                    $q->orWhere(fn (Builder $s) => $s->whereNull('owner_id')->where('audience', self::PMC_TEAM));
                }
            })
            ->orderByRaw('owner_id is not null')
            ->orderByRaw($user->isPmc() ? 'audience is null' : 'audience is not null')
            ->orderBy('id');
    }

    /** A team mailbox has been added (one small query per request) */
    public static function hasTeamBox(string $audience): bool
    {
        return self::$teamBoxes[$audience] ??= self::query()->whereNull('owner_id')->where('audience', $audience)->exists();
    }

    /** Who a new mail in this account is told to: the owner, the team, or everyone with Mail (null) @return int[]|null */
    public function teamIds(): ?array
    {
        return $this->audience === self::PMC_TEAM ? PmcProject::teamIds() : null;
    }

    /** The account asked for if the user may open it, else the first one */
    public static function forUser(User $user, ?int $id = null): ?self
    {
        return ($id ? self::visibleTo($user)->whereKey($id)->first() : null) ?? self::visibleTo($user)->first();
    }

    public function isShared(): bool
    {
        return $this->owner_id === null;
    }

    /** Shared mailboxes are the admins' to change, own ones the owner's */
    public function canBeManagedBy(User $user): bool
    {
        return $this->isShared() ? $user->isFullAdmin() : $this->owner_id === (int) $user->id;
    }

    /** Gmail puts a copy of what its SMTP server sends into Sent by itself */
    public function savesSentItself(): bool
    {
        return (bool) preg_match('/(^|\.)(gmail|googlemail)\.com$/i', $this->smtp_host);
    }
}
