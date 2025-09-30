<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use App\Models\Departments;
use App\Models\Users;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class DepartmentSeeder extends Seeder
{
    /**
     * Run the database seeds.
     *
     * @return void
     */
    public function run()
    {
		// Use the existing admin user created by UserSeeder
		$superAdmin = Users::where('email', 'admin@example.com')->first();
		if (!$superAdmin) {
			// Fallback to first available user to avoid null references
			$superAdmin = Users::first();
		}

        $departments = [
            [
                'name' => 'Computer Studies Program',
                'code' => 'CSP',
                'description' => 'Department for Game Development, Computer Science, and Information Technology programs',
            ],
            [
                'name' => 'Nursing Program',
                'code' => 'NP',
                'description' => 'Department for Nursing and Healthcare programs',
            ],
            [
                'name' => 'Business Administration Program',
                'code' => 'BAP',
                'description' => 'Department for Business and Management programs',
            ],
            [
                'name' => 'Teachers Education Program',
                'code' => 'TEP',
                'description' => 'Department for Education and Teaching programs',
            ],
            [
                'name' => 'Engineering and Technology Program',
                'code' => 'ETP',
                'description' => 'Department for Engineering and Technology programs',
            ],
            [
                'name' => 'Accountancy Program',
                'code' => 'AP',
                'description' => 'Department for Accountancy programs',
            ],
            [
                'name' => 'Arts and Sciences Program',
                'code' => 'ASP',
                'description' => 'Department for Arts and Sciences programs',
            ],
            [
                'name' => 'Tourism and Hospitality Management Program',
                'code' => 'THMP',
                'description' => 'Department for Tourism and Hospitality programs',
            ],
            [
                'name' => 'Criminal Justice Education Program',
                'code' => 'CJEP',
                'description' => 'Department for Criminal Justice Education programs',
            ],
            
        ];

        foreach ($departments as $department) {
            // Check if department already exists
            $existingDepartment = Departments::where('code', $department['code'])->first();
            
            if (!$existingDepartment) {
                Departments::create([
                    'name' => $department['name'],
                    'code' => $department['code'],
                    'description' => $department['description'],
                    'isActive' => true,
                    'createdBy' => $superAdmin->id,
                    'modifiedBy' => $superAdmin->id,
                ]);
            }
        }

        $this->command->info('Departments seeded successfully!');
    }
} 