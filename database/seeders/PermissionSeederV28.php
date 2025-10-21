<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use App\Models\Users;
use App\Models\UserClaims;
use App\Models\Actions;
use Illuminate\Support\Facades\DB;

class PermissionSeederV28 extends Seeder
{
    public function run()
    {
        $defaultCodes = [
            'DASHBOARD_VIEW_DASHBOARD',
            'ASSIGNED_DOCUMENTS_DOWNLOAD_DOCUMENT',
            'ASSIGNED_DOCUMENTS_SEND_EMAIL',
            'ASSIGNED_DOCUMENTS_UPLOAD_OWN_VERSION',
            'PROFILES_VIEW_MY_PROFILE',
        ];

        $userIdsWithoutRoles = DB::table('users')
            ->leftJoin('userRoles', 'users.id', '=', 'userRoles.userId')
            ->whereNull('userRoles.userId')
            ->pluck('users.id');

        foreach ($userIdsWithoutRoles as $userId) {
            foreach ($defaultCodes as $code) {
                $actionId = Actions::where('code', $code)->value('id');
                if ($actionId && !UserClaims::where('userId', $userId)->where('claimType', $code)->exists()) {
                    UserClaims::create([
                        'userId' => $userId,
                        'actionId' => $actionId,
                        'claimType' => $code,
                    ]);
                }
            }
        }
    }
}


