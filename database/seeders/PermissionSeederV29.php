<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use App\Models\Pages;
use App\Models\Actions;
use App\Models\RoleClaims;
use App\Models\Users;
use Carbon\Carbon;
use Illuminate\Support\Str;

class PermissionSeederV29 extends Seeder
{
    public function run()
    {
        $user = Users::first();

        // Add Department page if missing
        $pageId = 'b2e8b3d8-9f3f-4a27-9d3d-fb0c9b0a29d1';
        if (!Pages::where('id', $pageId)->exists()) {
            Pages::insert([
                'id' => $pageId,
                'name' => 'Department',
                'order' => 12,
                'createdBy' => $user?->id,
                'modifiedBy' => $user?->id,
                'isDeleted' => 0,
                'createdDate' => Carbon::now(),
                'modifiedDate' => Carbon::now(),
            ]);
        }

        // Actions under Department
        $actionsToEnsure = [
            ['name' => 'Add Department',  'code' => 'DEPARTMENT_ADD_DEPARTMENT',  'order' => 1],
            ['name' => 'Edit Department', 'code' => 'DEPARTMENT_EDIT_DEPARTMENT', 'order' => 2],
            ['name' => 'View Users',      'code' => 'DEPARTMENT_VIEW_USERS',     'order' => 3],
        ];

        foreach ($actionsToEnsure as $a) {
            if (!Actions::where('code', $a['code'])->exists()) {
                Actions::insert([
                    'id' => Str::uuid(36),
                    'name' => $a['name'],
                    'order' => $a['order'],
                    'pageId' => $pageId,
                    'code' => $a['code'],
                    'createdBy' => $user?->id,
                    'modifiedBy' => $user?->id,
                    'isDeleted' => 0,
                    'createdDate' => Carbon::now(),
                    'modifiedDate' => Carbon::now(),
                ]);
            }
        }

        // Grant to Super Admin and Admin by default
        $grantRoleIds = [
            'f8b6ace9-a625-4397-bdf8-f34060dbd8e4', // Super Admin
            'a2a7a1c1-1f3c-4c3a-9d2a-6b2d6f7e9a10', // Admin
        ];
        foreach ($grantRoleIds as $roleId) {
            foreach (['DEPARTMENT_ADD_DEPARTMENT', 'DEPARTMENT_EDIT_DEPARTMENT', 'DEPARTMENT_VIEW_USERS'] as $code) {
                $actionId = Actions::where('code', $code)->value('id');
                if ($actionId && !RoleClaims::where('roleId', $roleId)->where('claimType', $code)->exists()) {
                    RoleClaims::insert([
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


