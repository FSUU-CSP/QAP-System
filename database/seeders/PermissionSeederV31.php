<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Str;
use App\Models\RoleClaims;
use App\Models\Actions;

class PermissionSeederV31 extends Seeder
{
    /**
     * Align Admin role claims to the requested minimal set.
     * - Remove any other Admin claims not explicitly allowed here
     * - Ensure all required Admin claims exist
     */
    public function run()
    {
        // Admin role id used across prior seeders
        $adminRoleId = 'a2a7a1c1-1f3c-4c3a-9d2a-6b2d6f7e9a10';

        // Exact allowed claims for Admin
        $allowed = [
            // Dashboard
            'DASHBOARD_VIEW_DASHBOARD',

            // All Documents
            'ALL_DOCUMENTS_VIEW_DOCUMENTS',
            'ALL_DOCUMENTS_SEND_EMAIL',
            'ALL_DOCUMENTS_CREATE_DOCUMENT',
            'ALL_DOCUMENTS_ADD_REMINDER',
            'ALL_DOCUMENTS_PREVIEW_DOCUMENT',
            'ALL_DOCUMENTS_DOWNLOAD_DOCUMENT',

            // Assigned Documents
            'ASSIGNED_DOCUMENTS_VIEW_DOCUMENTS',
            'ASSIGNED_DOCUMENTS_SEND_EMAIL',
            'ASSIGNED_DOCUMENTS_CREATE_DOCUMENT',
            'ASSIGNED_DOCUMENTS_DOWNLOAD_DOCUMENT',
            'ASSIGNED_DOCUMENTS_ADD_REMINDER',
            'ASSIGNED_DOCUMENTS_UPLOAD_OWN_VERSION',

            // Users
            'USER_VIEW_USERS',

            // Reminders
            'REMINDER_VIEW_REMINDERS',
            'REMINDER_CREATE_REMINDER',
            'REMINDER_EDIT_REMINDER',
            'REMINDER_DELETE_REMINDER',

            // Faculty & Staff Profiles
            'PROFILES_VIEW_PROFILES',
            'PROFILES_VIEW_MY_PROFILE',
            'PROFILES_EXPORT_PROFILE',

            // View Submissions (page-level actions)
            'DOCUMENT_SUBMISSIONS_VIEW',
            'DOCUMENT_SUBMISSIONS_COMMENT',
            'DOCUMENT_SUBMISSIONS_DOWNLOAD',
            'DOCUMENT_SUBMISSIONS_ARCHIVE',

            // All Submitted Documents (global page)
            'DOCUMENT_SUBMISSIONS_VIEW_ALL',
        ];

        // 1) Ensure each allowed claim is assigned to Admin
        foreach ($allowed as $code) {
            $actionId = Actions::where('code', $code)->value('id');
            if ($actionId && !RoleClaims::where('roleId', $adminRoleId)->where('claimType', $code)->exists()) {
                RoleClaims::insert([
                    'id' => (string) Str::uuid(),
                    'actionId' => $actionId,
                    'roleId' => $adminRoleId,
                    'claimType' => $code,
                ]);
            }
        }

        // 2) Remove any other claims that Admin currently has but are not part of allowed
        RoleClaims::where('roleId', $adminRoleId)
            ->whereNotIn('claimType', $allowed)
            ->delete();
    }
}


