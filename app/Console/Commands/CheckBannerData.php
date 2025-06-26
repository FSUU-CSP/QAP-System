<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class CheckBannerData extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'banner:check';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Check the current banner data in the database';

    /**
     * Execute the console command.
     *
     * @return int
     */
    public function handle()
    {
        try {
            $company = DB::table('companyProfile')->first();
            
            if ($company) {
                $this->info('Current Company Profile Data:');
                $this->info('All columns:');
                foreach ($company as $column => $value) {
                    $this->info($column . ': ' . ($value ?? 'NULL'));
                }
            } else {
                $this->error('No company profile found in database');
            }
            
            return 0;
        } catch (\Exception $e) {
            $this->error('Error: ' . $e->getMessage());
            return 1;
        }
    }
} 