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

        $actions = [
            ['name' => 'View Submissions', 'code' => 'DOCUMENT_SUBMISSIONS_VIEW', 'order' => 200],
            ['name' => 'Comment on Submissions', 'code' => 'DOCUMENT_SUBMISSIONS_COMMENT', 'order' => 201],
            ['name' => 'Download Submission File', 'code' => 'DOCUMENT_SUBMISSIONS_DOWNLOAD', 'order' => 202],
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
    }
}


