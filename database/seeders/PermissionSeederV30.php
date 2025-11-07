<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Str;
use App\Models\Actions;
use App\Models\Pages;
use App\Models\Users;
use Carbon\Carbon;

class PermissionSeederV30 extends Seeder
{
    public function run()
    {
        $now = Carbon::now();
        $user = Users::first();

        // Ensure a dedicated "View Submissions" page exists
        $pageId = '8d4b0f7a-2f3a-4d6f-9b7b-9a4a0f1b2c3d';
        if (!Pages::where('id', $pageId)->exists()) {
            Pages::insert([
                'id' => $pageId,
                'name' => 'View Submissions',
                'order' => 13,
                'createdBy' => $user?->id,
                'modifiedBy' => $user?->id,
                'isDeleted' => 0,
                'createdDate' => $now,
                'modifiedDate' => $now,
            ]);
        }

        // Independent page for global submissions access (separate from View Submissions)
        $pageAllId = '9e9a0f7a-2f3a-4d6f-9b7b-9a4a0f1b2c3e';
        if (!Pages::where('id', $pageAllId)->exists()) {
            Pages::insert([
                'id' => $pageAllId,
                'name' => 'All Submitted Documents',
                'order' => 14,
                'createdBy' => $user?->id,
                'modifiedBy' => $user?->id,
                'isDeleted' => 0,
                'createdDate' => $now,
                'modifiedDate' => $now,
            ]);
        }

        $actions = [
            ['name' => 'View Submissions', 'code' => 'DOCUMENT_SUBMISSIONS_VIEW', 'order' => 200],
            ['name' => 'Comment on Submissions', 'code' => 'DOCUMENT_SUBMISSIONS_COMMENT', 'order' => 201],
            ['name' => 'Download Submission File', 'code' => 'DOCUMENT_SUBMISSIONS_DOWNLOAD', 'order' => 202],
            ['name' => 'Archive Submission Document', 'code' => 'DOCUMENT_SUBMISSIONS_ARCHIVE', 'order' => 203],
        ];

        // Actions under the dedicated "All Submitted Documents" page
        $globalActions = [
            ['name' => 'View all submitted documents', 'code' => 'DOCUMENT_SUBMISSIONS_VIEW_ALL', 'order' => 204],
        ];

        foreach ($actions as $a) {
            $existing = Actions::where('code', $a['code'])->first();
            if ($existing) {
                // Ensure the action is attached to the new View Submissions page
                if ($existing->pageId !== $pageId) {
                    Actions::where('id', $existing->id)->update([
                        'pageId' => $pageId,
                        'modifiedBy' => $user?->id,
                        'modifiedDate' => $now,
                    ]);
                }
            } else {
                Actions::insert([
                    'id' => (string) Str::uuid(),
                    'name' => $a['name'],
                    'order' => $a['order'],
                    'pageId' => $pageId,
                    'code' => $a['code'],
                    'createdBy' => $user?->id,
                    'modifiedBy' => $user?->id,
                    'isDeleted' => 0,
                    'createdDate' => $now,
                    'modifiedDate' => $now,
                ]);
            }
        }

        foreach ($globalActions as $a) {
            $existing = Actions::where('code', $a['code'])->first();
            if ($existing) {
                if ($existing->pageId !== $pageAllId) {
                    Actions::where('id', $existing->id)->update([
                        'pageId' => $pageAllId,
                        'modifiedBy' => $user?->id,
                        'modifiedDate' => $now,
                    ]);
                }
            } else {
                Actions::insert([
                    'id' => (string) Str::uuid(),
                    'name' => $a['name'],
                    'order' => $a['order'],
                    'pageId' => $pageAllId,
                    'code' => $a['code'],
                    'createdBy' => $user?->id,
                    'modifiedBy' => $user?->id,
                    'isDeleted' => 0,
                    'createdDate' => $now,
                    'modifiedDate' => $now,
                ]);
            }
        }

        // Ensure Super Admin and Admin roles have these claims by default
        $grantRoleIds = [
            'f8b6ace9-a625-4397-bdf8-f34060dbd8e4', // Super Admin
            'a2a7a1c1-1f3c-4c3a-9d2a-6b2d6f7e9a10', // Admin
        ];

        foreach ($grantRoleIds as $roleId) {
            foreach (['DOCUMENT_SUBMISSIONS_VIEW', 'DOCUMENT_SUBMISSIONS_COMMENT', 'DOCUMENT_SUBMISSIONS_DOWNLOAD', 'DOCUMENT_SUBMISSIONS_ARCHIVE', 'DOCUMENT_SUBMISSIONS_VIEW_ALL'] as $code) {
                $actionId = Actions::where('code', $code)->value('id');
                if ($actionId && !\App\Models\RoleClaims::where('roleId', $roleId)->where('claimType', $code)->exists()) {
                    \App\Models\RoleClaims::insert([
                        'id' => (string) Str::uuid(),
                        'actionId' => $actionId,
                        'roleId' => $roleId,
                        'claimType' => $code,
                    ]);
                }
            }
        }

        // Add "Preview Document" permission under All Documents and grant it to Super Admin and Admin
        $allDocumentsPageId = 'eddf9e8e-0c70-4cde-b5f9-117a879747d6'; // All Documents page (existing)
        $previewCode = 'ALL_DOCUMENTS_PREVIEW_DOCUMENT';
        if (!Actions::where('code', $previewCode)->exists()) {
            Actions::insert([
                'id' => (string) Str::uuid(),
                'name' => 'Preview Document',
                'order' => 9,
                'pageId' => $allDocumentsPageId,
                'code' => $previewCode,
                'createdBy' => $user?->id,
                'modifiedBy' => $user?->id,
                'isDeleted' => 0,
                'createdDate' => $now,
                'modifiedDate' => $now,
            ]);
        }
        $previewActionId = \App\Models\Actions::where('code', $previewCode)->value('id');
        if ($previewActionId) {
            foreach ($grantRoleIds as $roleId) {
                if (!\App\Models\RoleClaims::where('roleId', $roleId)->where('claimType', $previewCode)->exists()) {
                    \App\Models\RoleClaims::insert([
                        'id' => (string) Str::uuid(),
                        'actionId' => $previewActionId,
                        'roleId' => $roleId,
                        'claimType' => $previewCode,
                    ]);
                }
            }
        }

        // Add "View Documents" permission for "Assigned Documents" page
        $assignedDocumentsPageId = 'fc97dc8f-b4da-46b1-a179-ab206d8b7efd';

        // Check if the "View Documents" action already exists for Assigned Documents
        $existingViewAction = Actions::where('code', 'ASSIGNED_DOCUMENTS_VIEW_DOCUMENTS')->first();

        if (!$existingViewAction) {
            Actions::insert([
                'id' => 'b7a2c8d9-e1f2-4a5b-8c9d-1e2f3a4b5c6d',
                'name' => 'View Documents',
                'order' => 0,
                'pageId' => $assignedDocumentsPageId,
                'code' => 'ASSIGNED_DOCUMENTS_VIEW_DOCUMENTS',
                'createdBy' => $user?->id,
                'modifiedBy' => $user?->id,
                'isDeleted' => 0,
                'createdDate' => $now,
                'modifiedDate' => $now,
            ]);
        }

        // Ensure Super Admin and Admin roles have the new "View Documents" claim for Assigned Documents
        $viewDocumentsActionId = Actions::where('code', 'ASSIGNED_DOCUMENTS_VIEW_DOCUMENTS')->value('id');

        if ($viewDocumentsActionId) {
            foreach ($grantRoleIds as $roleId) {
                if (!\App\Models\RoleClaims::where('roleId', $roleId)->where('claimType', 'ASSIGNED_DOCUMENTS_VIEW_DOCUMENTS')->exists()) {
                    \App\Models\RoleClaims::insert([
                        'id' => (string) Str::uuid(),
                        'actionId' => $viewDocumentsActionId,
                        'roleId' => $roleId,
                        'claimType' => 'ASSIGNED_DOCUMENTS_VIEW_DOCUMENTS',
                    ]);
                }
            }
        }
    }
}


