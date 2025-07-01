<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use App\Models\FacultyFolders;
use App\Models\Departments;
use App\Models\Users;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class FacultyFolderSeeder extends Seeder
{
    /**
     * Run the database seeds.
     *
     * @return void
     */
    public function run()
    {
        // Get or create superadmin user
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

        // Get departments
        $cspDepartment = Departments::where('code', 'CSP')->first();
        $nurDepartment = Departments::where('code', 'NUR')->first();

        if (!$cspDepartment || !$nurDepartment) {
            $this->command->error('Departments not found. Please run DepartmentSeeder first.');
            return;
        }

        // Create faculty users for demonstration
        $facultyUsers = [
            [
                'firstName' => 'John', 
                'lastName' => 'Pereyra', 
                'email' => 'john.pereyra@fsuu.edu.ph',
                'departmentId' => $cspDepartment->id
            ],
            [
                'firstName' => 'Maria', 
                'lastName' => 'Ragas', 
                'email' => 'maria.ragas@fsuu.edu.ph',
                'departmentId' => $cspDepartment->id
            ],
            [
                'firstName' => 'Carlos', 
                'lastName' => 'Mejorada', 
                'email' => 'carlos.mejorada@fsuu.edu.ph',
                'departmentId' => $cspDepartment->id
            ],
            [
                'firstName' => 'Ana', 
                'lastName' => 'Santos', 
                'email' => 'ana.santos@fsuu.edu.ph',
                'departmentId' => $nurDepartment->id
            ],
        ];

        $createdUsers = [];
        foreach ($facultyUsers as $faculty) {
            $existingUser = Users::where('email', $faculty['email'])->first();
            
            if (!$existingUser) {
                $user = Users::create([
                    'firstName' => $faculty['firstName'],
                    'lastName' => $faculty['lastName'],
                    'email' => $faculty['email'],
                    'password' => Hash::make('password123'),
                    'isDeleted' => false,
                    'emailConfirmed' => true,
                    'phoneNumberConfirmed' => false,
                    'twoFactorEnabled' => false,
                    'lockoutEnabled' => false,
                    'accessFailedCount' => 0,
                    'departmentId' => $faculty['departmentId']
                ]);
                $createdUsers[] = $user;
            } else {
                // Update existing user with department assignment
                $existingUser->update(['departmentId' => $faculty['departmentId']]);
                $createdUsers[] = $existingUser;
            }
        }

        // Create folder structure for CSP Department
        $cspFacultiesFolder = FacultyFolders::where('path', 'CSP/Faculties')->first();
        
        if (!$cspFacultiesFolder) {
            $cspFacultiesFolder = FacultyFolders::create([
                'name' => 'Faculties',
                'description' => 'Faculty folders for Computer Studies Program',
                'departmentId' => $cspDepartment->id,
                'folderType' => 'faculty',
                'path' => 'CSP/Faculties',
                'isActive' => true,
                'createdBy' => $superAdmin->id,
                'modifiedBy' => $superAdmin->id,
            ]);
        }

        // Create individual faculty folders
        $facultyFolders = [
            [
                'name' => 'Pereyra',
                'description' => 'Dr. John Pereyra\'s folder',
                'assignedUserId' => $createdUsers[0]->id,
                'path' => 'CSP/Faculties/Pereyra',
            ],
            [
                'name' => 'Ragas',
                'description' => 'Prof. Maria Ragas\'s folder',
                'assignedUserId' => $createdUsers[1]->id,
                'path' => 'CSP/Faculties/Ragas',
            ],
            [
                'name' => 'Mejorada',
                'description' => 'Dr. Carlos Mejorada\'s folder',
                'assignedUserId' => $createdUsers[2]->id,
                'path' => 'CSP/Faculties/Mejorada',
            ],
        ];

        foreach ($facultyFolders as $folder) {
            $existingFolder = FacultyFolders::where('path', $folder['path'])->first();
            
            if (!$existingFolder) {
                FacultyFolders::create([
                    'name' => $folder['name'],
                    'description' => $folder['description'],
                    'departmentId' => $cspDepartment->id,
                    'parentFolderId' => $cspFacultiesFolder->id,
                    'folderType' => 'individual',
                    'assignedUserId' => $folder['assignedUserId'],
                    'path' => $folder['path'],
                    'isActive' => true,
                    'createdBy' => $superAdmin->id,
                    'modifiedBy' => $superAdmin->id,
                ]);
            }
        }

        // Create folder structure for Nursing Department
        $nurFacultiesFolder = FacultyFolders::where('path', 'NUR/Faculties')->first();
        
        if (!$nurFacultiesFolder) {
            $nurFacultiesFolder = FacultyFolders::create([
                'name' => 'Faculties',
                'description' => 'Faculty folders for Nursing Program',
                'departmentId' => $nurDepartment->id,
                'folderType' => 'faculty',
                'path' => 'NUR/Faculties',
                'isActive' => true,
                'createdBy' => $superAdmin->id,
                'modifiedBy' => $superAdmin->id,
            ]);
        }

        // Create individual faculty folder for Nursing
        $santosFolder = FacultyFolders::where('path', 'NUR/Faculties/Santos')->first();
        
        if (!$santosFolder) {
            FacultyFolders::create([
                'name' => 'Santos',
                'description' => 'Prof. Ana Santos\'s folder',
                'departmentId' => $nurDepartment->id,
                'parentFolderId' => $nurFacultiesFolder->id,
                'folderType' => 'individual',
                'assignedUserId' => $createdUsers[3]->id,
                'path' => 'NUR/Faculties/Santos',
                'isActive' => true,
                'createdBy' => $superAdmin->id,
                'modifiedBy' => $superAdmin->id,
            ]);
        }

        $this->command->info('Faculty folders seeded successfully!');
    }
} 