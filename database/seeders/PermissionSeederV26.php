<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use App\Models\Actions;
use App\Models\RoleClaims;
use App\Models\Users;
use Carbon\Carbon;
use Illuminate\Support\Str;

class PermissionSeederV26 extends Seeder
{
    public function run()
    {
        $user = Users::first();

        // Ensure Assigned Documents: Add Reminder and Download Document actions exist
        $toInsert = [];
        $assignedPageId = 'fc97dc8f-b4da-46b1-a179-ab206d8b7efd';

        if (!Actions::where('code', 'ASSIGNED_DOCUMENTS_ADD_REMINDER')->exists()) {
            $toInsert[] = [
                'id' => Str::uuid(36),
                'name' => 'Add Reminder',
                'order' => 5,
                'pageId' => $assignedPageId,
                'code' => 'ASSIGNED_DOCUMENTS_ADD_REMINDER',
                'createdBy' => $user->id,
                'modifiedBy' => $user->id,
                'isDeleted' => 0,
                'createdDate' => Carbon::now(),
                'modifiedDate' => Carbon::now(),
            ];
        }

        if (!Actions::where('code', 'ASSIGNED_DOCUMENTS_DOWNLOAD_DOCUMENT')->exists()) {
            $toInsert[] = [
                'id' => Str::uuid(36),
                'name' => 'Download Document',
                'order' => 7,
                'pageId' => $assignedPageId,
                'code' => 'ASSIGNED_DOCUMENTS_DOWNLOAD_DOCUMENT',
                'createdBy' => $user->id,
                'modifiedBy' => $user->id,
                'isDeleted' => 0,
                'createdDate' => Carbon::now(),
                'modifiedDate' => Carbon::now(),
            ];
        }

        if (!empty($toInsert)) {
            Actions::insert($toInsert);
        }

        // Optionally grant to Super Admin by default
        $grantCodes = ['ASSIGNED_DOCUMENTS_ADD_REMINDER', 'ASSIGNED_DOCUMENTS_DOWNLOAD_DOCUMENT'];
        foreach ($grantCodes as $code) {
            $actionId = Actions::where('code', $code)->value('id');
            if ($actionId) {
                foreach (['f8b6ace9-a625-4397-bdf8-f34060dbd8e4','a2a7a1c1-1f3c-4c3a-9d2a-6b2d6f7e9a10'] as $roleId) {
                    $exists = RoleClaims::where('roleId', $roleId)
                        ->where('claimType', $code)->exists();
                    if (!$exists) {
                        RoleClaims::create([
                            'id' => Str::uuid(36),
                            'actionId' => $actionId,
                            'roleId' => $roleId,
                            'claimType' => $code,
                        ]);
                    }
                }
            }
        }
    }
}


