# Server limits: rules for every new feature

NCRC runs on **shared cPanel hosting (ResellerClub, LiteSpeed)**. All our domains live in one cPanel account
(`namoteuj`): ncrc.namotech.in, namotech.in, reports.namotech.in, labellane, and the 17 mailboxes.
They share **one** set of limits. When NCRC uses them up, every site and the mail slow down or stop.

## The limits

| Limit | Value | What counts towards it | What happens when it is reached |
|---|---|---|---|
| Processes at the same time | **25** for the whole account | every PHP request being answered (any site), every cron job running, every open mailbox in Outlook / a phone (`dovecot/imap … IDLE`) | new requests wait or fail; every site and the mail slow down |
| Long-running processes | killed by the host | a request or cron job that runs for many minutes | the work stops half-way; the host logs a "kill" against the account |
| MySQL connections | shared, limited | every PHP process that has touched the database | `SQLSTATE[HY000] [1040] Too many connections`: every page that uses the database fails (seen on 3 Dec 2026) |
| CPU / memory | shared | heavy PHP (PDF, Excel, AI answers, big mails) | the account is slowed down |

History: the process limit was hit 6 times between 1 Dec and 7 Dec 2026, and processes were killed on
3 Dec (17:48) and 8 Dec (17:10). Most hits in the host's log were labellane, then NCRC.

## Rules for a new feature

### 1. Page load: at most 2–3 requests at once
- A page must not send a burst of separate requests when it opens. Fetch what the page needs in **one** request
  where it can (one endpoint that returns the list plus its counts/options), or load the second part after the first.
- Do not load data for parts of the page that are not on screen (closed tabs, closed dialogs, collapsed panels).
- Dropdown options that rarely change (staff, materials, departments) are loaded once and kept in memory, not per form.

### 2. Polling (checking for updates)
- Only poll when the user would notice the delay. Prefer refreshing **after the user's own action** (save, approve)
  and **when the tab becomes visible again**.
- Never poll while the tab is in the background: check `document.visibilityState === 'visible'`.
- Minimum interval: **60 seconds** for anything shown to every user, **30 seconds** for admin-only live pages,
  **10 seconds** only while a job the user just started is running, then stop.
- Do not add a new timer next to an existing one: add the data to an existing poll (the notifications poll in
  `AppShell`) instead.
- Add every new poll to the table "What polls today" below.

### 3. Requests must be short
- A normal API request should finish in **under 1 second**. Anything that can take longer than ~5 seconds
  (AI calls, reading PDFs, many mails, big exports) goes to the scheduler, not the request: the request saves
  "queued", a scheduled command does the work, the page shows progress.
- Every call to another server has a **timeout**: HTTP / AI calls `Http::timeout(…)`, IMAP `timeout` in the
  connection settings. Default 10–20 seconds, never unlimited.
- `set_time_limit()` above 60 seconds is only for the few things that really need it (sending a big mail with
  attachments). Do not copy it into new code.
- While waiting on something slow (AI, mail server), give the database connection back first
  (`DB::disconnect()`), so one slow request does not hold a MySQL connection.

### 4. Scheduled (cron) jobs
- The scheduler runs from one cron line every minute (`schedule:run`). Every job is added in
  `backend/routes/console.php` with `->withoutOverlapping()`.
- Run as rarely as the feature allows: every 5 minutes, hourly or daily is preferred over every minute.
- A job does **a small batch per run** (for example one PDF, 50 rows), then stops; the next run continues.
- A job must finish in **under 5 minutes**. Set a time budget inside the job and stop cleanly when it is used up,
  before the host kills it.
- Never start background processes with `exec` / `popen` on the live server (each one is another process).

### 5. Database
- No schema checks (`Schema::hasTable`, `Schema::hasColumn`, `information_schema`) in code that runs on every request.
  Do them once in a migration, or remember the answer (see `AppServiceProvider`, which keeps a marker file).
- No query inside a loop over rows (N+1): use `with()` / `whereIn()`.
- Lists are paginated or limited; never load a whole table to the browser.
- Add an index for every new column that is searched, filtered or sorted on.

### 6. Mail
- Opening a mailbox (IMAP) is slow and holds a process. Check unread counts through the cached
  `MailInboxWatcher` (one check per mailbox per minute, whatever the number of tabs), never directly per request.
  Only one check of a mailbox runs at a time (a lock); requests at that moment get the last count. Each extra
  mailbox (info@, pmc@ …) is checked one after the other in the same `mail:check` process, not a process of its own.
- Ask people not to add the software's mailboxes (info@, pmc@) to Outlook / a phone mail app: each one open there
  holds a process all day (IMAP IDLE).
- Sending mail happens once per user action; bulk mail goes through the scheduler (`mail:outbox`) in small batches.

### 7. Files and heavy work
- PDFs, Excel exports and images are generated on demand, one at a time, and not regenerated when nothing changed.
- Uploaded images are resized before saving; the browser gets the size it shows.
- Large frontend libraries (PDF, Excel, charts) are loaded only on the pages that use them (`import()`), not in
  the main bundle.

## Checklist before a feature goes live

| # | Question | Must be |
|---|---|---|
| 1 | How many requests does the page send when it opens? | 3 or fewer |
| 2 | Does it add a timer / poll? | No, or listed below, ≥ 60 s, stops in the background |
| 3 | Can any request take longer than 5 seconds? | No: move that work to the scheduler |
| 4 | Does every call to another server have a timeout? | Yes |
| 5 | Does it add a scheduled job? | Batched, `withoutOverlapping()`, finishes in under 5 minutes, as rare as possible |
| 6 | Any `Schema::` / `information_schema` check per request? | No |
| 7 | Any query inside a loop? | No |
| 8 | Does it load a whole table? | No: paginate or limit |
| 9 | Does it hold the database connection while waiting on AI / mail / HTTP? | No |
| 10 | Does it need a migration on the live server? | Run `php artisan migrate` there after deploying |

## What polls today (keep this table up to date)

| Where | What | Interval | Stops in background |
|---|---|---|---|
| `components/AppShell.tsx` | notifications: a small "anything new?" check (`/notifications/state`); the list only when it changed | 60 s | yes |
| `mobile/MobileApp.tsx` | the same check, and when the app is opened again | 60 s | yes |
| `components/WfhBits.tsx` | waiting for WFH approval | 20 s | yes (only while waiting) |
| `components/TenderAnalyses.tsx` | tender PDF progress | 10 s while reading, 20 s while queued | yes |
| `pages/MailPage.tsx` | mail list | 2 min | yes (only while Mail is open) |
| `components/JoinNowCard.tsx` | today's meetings for the Join card on Home (the clock in between runs on the device) | 15 min | yes |

Loaded once, not polled: `components/EmailChips.tsx` fetches the address book (`/address-book`) once per page load and
filters it on the device while typing (no request per key press).

Not a poll, only while a mail is being written: `components/MailCompose.tsx` saves the draft by itself 8 seconds after the
last change, at most every 30 seconds (every 3 minutes with more than 3 MB attached), never two saves at once, and
nothing when nothing changed. It does not reload the folders or the list. Undo send: the mail waits 10 seconds in the
page before `/run`; if the tab is closed, `mail:outbox` sends it.

Removed on 9 Dec 2026 (do not bring back as timers): the dashboard's 2-minute reload (the server keeps it 2 minutes;
Refresh builds it again), My Tasks' 1-minute reload (loads when the dashboard opens), the Mail button's unread count, the 5-minute attendance
check (attendance now reloads on check in / check out, and on the phone when the app is opened again), the
"online / last seen" ping, page-open logging, the User Tracking page, and the Team page timers (Team loads when
opened and has a Refresh button).

## What the scheduler runs today

| Command | How often | Notes |
|---|---|---|
| `mail:outbox` | every minute | mails that could not be sent at once |
| `tender:analyse` | every minute | reads 1 waiting PDF (AI) within a 10-minute budget; out of time = tried again later |
| `jobs:check-sla`, `mail:check`, `tasks:due`, `meetings:remind` | every 5 min | |
| `quotations:remind` | every 10 min | quotations waiting 2 office hours (10:00–19:00, working days): approvers reminded, then every 2 office hours; does nothing outside office hours |
| `jobs:auto-transition` | every 15 min | |
| `attendance:remind-out` | every 15 min | from the office end time: people still checked in get one check out reminder a day; one small query before that time |
| `jobs:send-reminders`, `attendance:close` | hourly | |
| `tasks:repeat`, `attendance:summary`, `attendance:not-in`, `notify:reminders` | daily | Indian time |
| `knowledge:refresh` | weekly | |

## Done (9 Dec 2026)

| Area | Before | Now |
|---|---|---|
| Start-up | push setup and My Tasks asked separately (push setup twice) | in the one start-up request (`/bootstrap`); push setup asked once per page |
| Notification bell | the last 150 notifications downloaded every minute by every open tab | a two-number check every minute; the list only when it changed |
| Home dashboard | about 70 queries, every 2 minutes per open tab | kept 2 minutes per user on the server; no timer; Refresh builds it again |
| Login token | "last used" written to the database on every request | at most every 10 minutes (`App\Models\PersonalAccessToken`) |
| Tender PDFs | up to 3 per run, could run for many minutes | 1 per run, 10-minute budget, then retried later; progress every 10 s, not in a hidden tab |
| My Tasks strip | every minute | when the dashboard opens, and on return to the tab after 2 minutes |
| App download | one 2 MB file (860 KB compressed) before anything shows | pages download when first opened; start-up about 1.2 MB (450 KB compressed) |
| My Profile (new) | — | one request when it opens (month, bank), no timers |
| Dashboard of job role PMC (new) | — | one short request when it opens (`/pmc/home`), again when the bell finds something new; no timer |

Outside NCRC, but on the same limits:
- **labellane**: the largest user in the host's log; check its traffic (bots) and its cron.
- **Mail apps**: every mailbox open in Outlook / on a phone holds a process all the time. Moving mail to a
  separate service (Zoho Mail, Google Workspace) frees those slots.
