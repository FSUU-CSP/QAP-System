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
            // Removed ALL_DOCUMENTS_VIEW_DOCUMENTS for default users
            'ASSIGNED_DOCUMENTS_DOWNLOAD_DOCUMENT',
            'ASSIGNED_DOCUMENTS_UPLOAD_OWN_VERSION',
            'ASSIGNED_DOCUMENTS_VIEW_DOCUMENTS',
            'PROFILES_VIEW_MY_PROFILE',
            // Default claims for submissions feature
            'DOCUMENT_SUBMISSIONS_VIEW',
            'DOCUMENT_SUBMISSIONS_COMMENT',
            'DOCUMENT_SUBMISSIONS_DOWNLOAD',

        ];

        $userIdsWithoutRoles = DB::table('users')
            ->leftJoin('userRoles', 'users.id', '=', 'userRoles.userId')
            ->whereNull('userRoles.userId')
            ->pluck('users.id');

        foreach ($userIdsWithoutRoles as $userId) {
            // Remove global All Documents view claim from default/no-role users
            UserClaims::where('userId', $userId)
                ->where('claimType', 'ALL_DOCUMENTS_VIEW_DOCUMENTS')
                ->delete();

            // Remove Send Email claim from default/no-role users
            UserClaims::where('userId', $userId)
                ->where('claimType', 'ASSIGNED_DOCUMENTS_SEND_EMAIL')
                ->delete();

            // Remove Submissions Archive claim from default/no-role users
            UserClaims::where('userId', $userId)
                ->where('claimType', 'DOCUMENT_SUBMISSIONS_ARCHIVE')
                ->delete();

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


