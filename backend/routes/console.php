<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// SLA Monitoring — every 5 minutes
Schedule::command('jobs:check-sla')->everyFiveMinutes()->withoutOverlapping();

// Deadline reminders — every hour
Schedule::command('jobs:send-reminders')->hourly()->withoutOverlapping();

// Auto-transition completed stages — every 15 minutes
Schedule::command('jobs:auto-transition')->everyFifteenMinutes()->withoutOverlapping();

// Mails that could not be sent at once (closed tab, connection trouble)
Schedule::command('mail:outbox')->everyMinute()->withoutOverlapping(30);

// Mail accounts: bell notifications for new mail (the top-bar poll also does this while people are online).
Schedule::command('mail:check')->everyFiveMinutes()->withoutOverlapping();

// Attendance: check outs that were forgotten; the admins' summary and "not in" at 10:00 (Indian time)
Schedule::command('attendance:close')->hourly()->withoutOverlapping();
// Still checked in at the office end time: one reminder to check out (each person once a day)
Schedule::command('attendance:remind-out')->everyFifteenMinutes()->withoutOverlapping();
Schedule::command('attendance:summary')->dailyAt('10:00')->timezone('Asia/Kolkata');
Schedule::command('attendance:not-in')->dailyAt('10:00')->timezone('Asia/Kolkata');

// Repeating tasks at 09:30 (not on Sundays, holidays or leave) — only for people whose attendance isn't kept,
// or who are already checked in at the office. Everyone else gets theirs at office check-in
// (or when a no-location check-in is approved); none on WFH or site days.
Schedule::command('tasks:repeat')->dailyAt('09:30')->timezone('Asia/Kolkata')->withoutOverlapping();

// Tasks: "due in 1 hour" to the doer; overdue to the doer, the giver and the admins (each once)
Schedule::command('tasks:due')->everyFiveMinutes()->withoutOverlapping();

// Quotations waiting for approval: approvers reminded every 2 office hours until someone acts
Schedule::command('quotations:remind')->everyTenMinutes()->withoutOverlapping();

// Meetings: tomorrow's from 17:00, and 15 minutes before one with a time (each once)
Schedule::command('meetings:remind')->everyFiveMinutes()->withoutOverlapping();

// Morning reminders: follow-ups due, unpaid invoices, pending reports and approvals
Schedule::command('notify:reminders')->dailyAt('09:30')->timezone('Asia/Kolkata');

// Tenders closing in 4 days or less (also on the day), not submitted: a task for the responsible people and a
// reminder to them and the admins at 10:00, the reminder again at 15:00. Every day, holidays too.
Schedule::command('tender:deadlines morning')->dailyAt('10:00')->timezone('Asia/Kolkata')->withoutOverlapping();
Schedule::command('tender:deadlines afternoon')->dailyAt('15:00')->timezone('Asia/Kolkata')->withoutOverlapping();

// PMC weekly reports whose last day's DPR was never approved: made 2 days after the week (the approval makes the rest);
// monthly reports (4 weeks) whose last week's report was never approved: made 2 days after the month
Schedule::command('pmc:weekly-auto')->dailyAt('10:15')->timezone('Asia/Kolkata')->withoutOverlapping();

// PMC pour cards: a task to enter the cube results 7 and 28 days after the pour
Schedule::command('pmc:pour-cubes')->dailyAt('09:40')->timezone('Asia/Kolkata')->withoutOverlapping();

// What the proposal AI knows from the company website
Schedule::command('knowledge:refresh')->weeklyOn(1, '03:30')->withoutOverlapping();

// Tender PDFs not read yet (closed tab, busy AI). Last in the list: reading one can take minutes.
Schedule::command('tender:analyse')->everyMinute()->withoutOverlapping(15);
