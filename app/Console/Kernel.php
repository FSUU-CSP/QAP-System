<?php

namespace App\Console;

use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Console\Kernel as ConsoleKernel;

class Kernel extends ConsoleKernel
{
    /**
     * Define the application's command schedule.
     *
     * @param  \Illuminate\Console\Scheduling\Schedule  $schedule
     * @return void
     */

    protected $commands = [
        'App\Console\Commands\DailyReminderCommand',
        \App\Console\Commands\RevokeSubmissionArchive::class,
    ];

    protected function schedule(Schedule $schedule)
    {
        // Generate schedules frequently so new reminders start immediately
        $schedule->command('notification:daily')->everyMinute();
        $schedule->command('notification:weekly')->everyMinute();
        $schedule->command('notification:monthy')->everyMinute();
        $schedule->command('notification:quarterly')->everyMinute();
        $schedule->command('notification:halfYearly')->everyMinute();
        $schedule->command('notification:yearly')->everyMinute();
        $schedule->command('notification:customDateReminderSchedule')->everyMinute();

        // Dispatcher that turns due schedules into notifications/emails
        $schedule->command('notification:reminderSchedule')->everyMinute();
        $schedule->command('notification:sendEmailSuppliers')->everyTenMinutes();
    }

    /**
     * Register the commands for the application.
     *
     * @return void
     */
    protected function commands()
    {
        $this->load(__DIR__ . '/Commands');

        require base_path('routes/console.php');
    }
}
