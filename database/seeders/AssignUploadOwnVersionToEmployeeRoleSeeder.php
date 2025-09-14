<?php

namespace Database\Seeders;

use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;
use App\Models\Actions;
use App\Models\RoleClaims;
use App\Models\Roles;
use Illuminate\Support\Str;

class AssignUploadOwnVersionToEmployeeRoleSeeder extends Seeder
{
    /**
     * Run the database seeds.
     *
     * @return void
     */
    public function run()
    {
        // Get the Employee role
        $employeeRole = Roles::where('name', 'Employee')->first();
        if (!$employeeRole) {
            $this->command->info('Employee role not found. Skipping permission assignment.');
            return;
        }

        // Get the Upload Own Version action
        $uploadOwnVersionAction = Actions::where('code', 'ASSIGNED_DOCUMENTS_UPLOAD_OWN_VERSION')->first();
        if (!$uploadOwnVersionAction) {
            $this->command->info('Upload Own Version action not found. Skipping permission assignment.');
            return;
        }

        // Check if the permission is already assigned
        $existingClaim = RoleClaims::where('roleId', $employeeRole->id)
            ->where('actionId', $uploadOwnVersionAction->id)
            ->first();

        if ($existingClaim) {
            $this->command->info('Upload Own Version permission already assigned to Employee role.');
            return;
        }

        // Assign the permission to Employee role
        RoleClaims::create([
            'id' => Str::uuid(36),
            'actionId' => $uploadOwnVersionAction->id,
            'roleId' => $employeeRole->id,
            'claimType' => 'ASSIGNED_DOCUMENTS_UPLOAD_OWN_VERSION'
        ]);

        $this->command->info('Upload Own Version permission assigned to Employee role.');
    }
}
