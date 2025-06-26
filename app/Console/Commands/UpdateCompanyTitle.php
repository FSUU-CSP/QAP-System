<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class UpdateCompanyTitle extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'company:update-title';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Update the company profile title';

    /**
     * Execute the console command.
     *
     * @return int
     */
    public function handle()
    {
        try {
            // Use direct database query to bypass authentication
            $company = DB::table('companyProfile')->first();
            
            if ($company) {
                DB::table('companyProfile')->where('id', $company->id)->update([
                    'title' => 'FSUU Employee Document Management System'
                ]);
                $this->info('Company title updated successfully!');
            } else {
                DB::table('companyProfile')->insert([
                    'id' => \Ramsey\Uuid\Uuid::uuid4(),
                    'title' => 'FSUU Employee Document Management System',
                    'logoUrl' => '',
                    'location' => 'local',
                    'createdDate' => now(),
                    'modifiedDate' => now(),
                    'createdBy' => '',
                    'modifiedBy' => '',
                    'deletedBy' => '',
                    'isDeleted' => 0
                ]);
                $this->info('Company profile created with new title!');
            }
            
            return 0;
        } catch (\Exception $e) {
            $this->error('Error: ' . $e->getMessage());
            return 1;
        }
    }
}
