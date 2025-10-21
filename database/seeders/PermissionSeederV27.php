<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use App\Models\Pages;
use App\Models\Actions;
use App\Models\RoleClaims;
use App\Models\Users;
use Carbon\Carbon;
use Illuminate\Support\Str;

class PermissionSeederV27 extends Seeder
{
    public function run()
    {
        $user = Users::first();

        // Add new page: Faculty & Staff Profiles
        $pageId = '2c4e6d3a-57e2-4b8f-9f3e-6b8a765a1f01';
        if (!Pages::where('id', $pageId)->exists()) {
            Pages::insert([
                'id' => $pageId,
                'name' => 'Faculty & Staff Profiles',
                'order' => 11,
                'createdBy' => $user->id,
                'modifiedBy' => $user->id,
                'isDeleted' => 0,
                'createdDate' => Carbon::now(),
                'modifiedDate' => Carbon::now(),
            ]);
        }

        $actions = [
            ['name' => 'View Profiles', 'code' => 'PROFILES_VIEW_PROFILES', 'order' => 1],
            ['name' => 'View My Profile', 'code' => 'PROFILES_VIEW_MY_PROFILE', 'order' => 2],
            ['name' => 'Export Profile', 'code' => 'PROFILES_EXPORT_PROFILE', 'order' => 3],
        ];

        foreach ($actions as $a) {
            if (!Actions::where('code', $a['code'])->exists()) {
                Actions::insert([
                    'id' => Str::uuid(36),
                    'name' => $a['name'],
                    'order' => $a['order'],
                    'pageId' => $pageId,
                    'code' => $a['code'],
                    'createdBy' => $user->id,
                    'modifiedBy' => $user->id,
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
            foreach (['PROFILES_VIEW_PROFILES', 'PROFILES_VIEW_MY_PROFILE', 'PROFILES_EXPORT_PROFILE'] as $code) {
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


