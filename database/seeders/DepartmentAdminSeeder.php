<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use App\Models\Departments;
use App\Models\Users;
use App\Models\Roles;
use App\Models\UserRoles;

class DepartmentAdminSeeder extends Seeder
{
    /**
     * Create an Admin user (Dean) for each department and assign Admin role.
     */
    public function run()
    {
        $adminRole = Roles::where('name', 'Admin')->first();
        if (!$adminRole) {
            $this->command->warn('Admin role not found. Skipping DepartmentAdminSeeder.');
            return;
        }

        $departments = Departments::all();
        foreach ($departments as $department) {
            $emailSlug = Str::slug($department->code ?: $department->name);
            $email = 'dean.' . $emailSlug . '@urios.edu.ph';

            $user = Users::where('email', $email)->first();
            if (!$user) {
                $user = Users::create([
                    'firstName' => $department->name,
                    'lastName' => 'Dean',
                    'userName' => $email,
                    'email' => $email,
                    'emailConfirmed' => true,
                    'password' => Hash::make('Password123!'),
                    'isDeleted' => 0,
                    'departmentId' => $department->id,
                ]);
                $this->command->info('Created admin for department: ' . $department->name . ' (' . $email . ')');
            }

            // Ensure the user has Admin role
            $hasRole = UserRoles::where('userId', $user->id)->where('roleId', $adminRole->id)->exists();
            if (!$hasRole) {
                UserRoles::create([
                    'userId' => $user->id,
                    'roleId' => $adminRole->id,
                ]);
                $this->command->info('Assigned Admin role to: ' . $email);
            }
        }
    }
}


