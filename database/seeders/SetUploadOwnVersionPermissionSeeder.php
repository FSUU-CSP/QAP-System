<?php

namespace Database\Seeders;

use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;
use App\Models\DocumentUserPermissions;
use App\Models\DocumentRolePermissions;
use App\Models\Roles;
use App\Models\UserRoles;
use Illuminate\Support\Facades\DB;

class SetUploadOwnVersionPermissionSeeder extends Seeder
{
    /**
     * Run the database seeds.
     *
     * @return void
     */
    public function run()
    {
        // Get the Employee role ID (non-admin role)
        $employeeRole = Roles::where('name', 'Employee')->first();
        if (!$employeeRole) {
            $this->command->info('Employee role not found. Skipping permission setup.');
            return;
        }

        // Update existing document user permissions to enable upload own version for non-admin users
        $this->command->info('Updating document user permissions...');
        $updatedUserPermissions = DocumentUserPermissions::whereHas('user.userRoles', function($query) use ($employeeRole) {
            $query->where('roleId', $employeeRole->id);
        })->update(['isAllowUploadOwnVersion' => true]);
        
        $this->command->info("Updated {$updatedUserPermissions} user permissions.");

        // Update existing document role permissions to enable upload own version for Employee role
        $this->command->info('Updating document role permissions...');
        $updatedRolePermissions = DocumentRolePermissions::where('roleId', $employeeRole->id)
            ->update(['isAllowUploadOwnVersion' => true]);
        
        $this->command->info("Updated {$updatedRolePermissions} role permissions.");

        $this->command->info('Upload own version permissions have been set for non-admin users.');
    }
}
