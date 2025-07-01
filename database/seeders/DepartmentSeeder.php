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
        // Create a superadmin user if it doesn't exist
        $superAdmin = Users::where('email', 'admin@fsuu.edu.ph')->first();
        
        if (!$superAdmin) {
            $superAdmin = Users::create([
                'firstName' => 'Super',
                'lastName' => 'Admin',
                'email' => 'admin@fsuu.edu.ph',
                'password' => Hash::make('password123'),
                'isDeleted' => false,
                'emailConfirmed' => true,
                'phoneNumberConfirmed' => false,
                'twoFactorEnabled' => false,
                'lockoutEnabled' => false,
                'accessFailedCount' => 0
            ]);
        }

        $departments = [
            [
                'name' => 'Computer Studies Program',
                'code' => 'CSP',
                'description' => 'Department for Computer Science and Information Technology programs',
            ],
            [
                'name' => 'Nursing Program',
                'code' => 'NUR',
                'description' => 'Department for Nursing and Healthcare programs',
            ],
            [
                'name' => 'Business Administration',
                'code' => 'BUS',
                'description' => 'Department for Business and Management programs',
            ],
            [
                'name' => 'Education Program',
                'code' => 'EDU',
                'description' => 'Department for Education and Teaching programs',
            ],
            [
                'name' => 'Engineering Program',
                'code' => 'ENG',
                'description' => 'Department for Engineering and Technology programs',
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