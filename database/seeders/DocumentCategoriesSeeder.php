<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Str;
use Carbon\Carbon;
use App\Models\Users;
use Illuminate\Support\Facades\DB;

class DocumentCategoriesSeeder extends Seeder
{
    public function run()
    {
        $now = Carbon::now();
        $user = Users::first();

        // Parent -> Children map (exact labels as requested)
        $structure = [
            'Community Involvement' => [
                'On Campus',
                'Off Campus',
            ],
            'Creative Efforts' => [],
            'Other Credentials and Qualifications' => [],
            'Professional Experience' => [],
            'Research' => [],
            'Seminars and Trainings' => [
                'A. Internal Trainings SY 2022-2023',
                'B. External Trainings SY 2019-2020',
                'A. Internal Trainings SY 2019-2020',
                'A. Internal Trainings SY 2021-2022',
                'A. Internal Trainings SY 2020-2021',
                'B. External Trainings SY 2021-2022',
                'A. Internal Trainings SY 2023-2024',
                'B. External Trainings SY 2020-2021',
                'B. External Trainings SY 2022-2023',
                'B. External Trainings SY 2023-2024',
            ],
            'TOR' => [],
        ];

        foreach ($structure as $parentName => $children) {
            $parentId = $this->upsertCategory($parentName, null, $user?->id ?? 'system', $now);
            foreach ($children as $childName) {
                $this->upsertCategory($childName, $parentId, $user?->id ?? 'system', $now);
            }
        }
    }

    private function upsertCategory(string $name, ?string $parentId, string $userId, Carbon $now): string
    {
        // Try to find existing (including soft-deleted)
        $existing = DB::table('categories')
            ->where('name', $name)
            ->when($parentId === null, function ($q) {
                $q->whereNull('parentId');
            }, function ($q) use ($parentId) {
                $q->where('parentId', $parentId);
            })
            ->first();

        if ($existing) {
            DB::table('categories')
                ->where('id', $existing->id)
                ->update([
                    'parentId' => $parentId,
                    'isDeleted' => 0,
                    'deleted_at' => null,
                    'modifiedBy' => $userId,
                    'modifiedDate' => $now,
                ]);
            return $existing->id;
        }

        $id = (string) Str::uuid();
        DB::table('categories')->insert([
            'id' => $id,
            'name' => $name,
            'description' => null,
            'parentId' => $parentId,
            'isDeleted' => 0,
            'createdBy' => $userId,
            'modifiedBy' => $userId,
            'deletedBy' => null,
            'createdDate' => $now,
            'modifiedDate' => $now,
            'deleted_at' => null,
        ]);
        return $id;
    }
}


