<?php

namespace Database\Seeders;

use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;
use App\Models\Actions;
use App\Models\RoleClaims;
use App\Models\Roles;
use App\Models\Users;
use Illuminate\Support\Str;
use Carbon\Carbon;

class AddUploadOwnVersionActionSeeder extends Seeder
{
    /**
     * Run the database seeds.
     *
     * @return void
     */
    public function run()
    {
        // Check if the action already exists
        $existingAction = Actions::where('code', 'ASSIGNED_DOCUMENTS_UPLOAD_OWN_VERSION')->first();
        if ($existingAction) {
            $this->command->info('Upload Own Version action already exists.');
            return;
        }

        $user = Users::first();
        if (!$user) {
            $this->command->info('No users found. Skipping action creation.');
            return;
        }

        // Create the Upload Own Version action
        $action = Actions::create([
            'id' => 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
            'name' => 'Upload Own Version',
            'order' => 5,
            'pageId' => 'fc97dc8f-b4da-46b1-a179-ab206d8b7efd',
            'code' => 'ASSIGNED_DOCUMENTS_UPLOAD_OWN_VERSION',
            'createdBy' => $user->id,
            'modifiedBy' => $user->id,
            'isDeleted' => 0,
            'createdDate' => Carbon::now(),
            'modifiedDate' => Carbon::now()
        ]);

        // Get the Super Admin role
        $superAdminRole = Roles::where('name', 'Super Admin')->first();
        if ($superAdminRole) {
            // Assign to Super Admin role
            RoleClaims::create([
                'id' => Str::uuid(36),
                'actionId' => $action->id,
                'roleId' => $superAdminRole->id,
                'claimType' => 'ASSIGNED_DOCUMENTS_UPLOAD_OWN_VERSION'
            ]);
        }

        // Get the Employee role
        $employeeRole = Roles::where('name', 'Employee')->first();
        if ($employeeRole) {
            // Assign to Employee role
            RoleClaims::create([
                'id' => Str::uuid(36),
                'actionId' => $action->id,
                'roleId' => $employeeRole->id,
                'claimType' => 'ASSIGNED_DOCUMENTS_UPLOAD_OWN_VERSION'
            ]);
        }

        $this->command->info('Upload Own Version action created and assigned to roles.');
    }
}
