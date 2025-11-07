<?php

namespace Database\Seeders;

use App\Models\Roles;
use Carbon\Carbon;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use App\Models\Users;

class RoleSeeder extends Seeder
{
    /**
     * Run the database seeds.
     *
     * @return void
     */
    public function run()
    {
        DB::table('roles')->delete();
        $user = Users::first();

        $roles =
            [
                [
                    'id' => 'f8b6ace9-a625-4397-bdf8-f34060dbd8e4',
                    'isDeleted' => 0,
                    'name' => 'Super Admin',
                    'createdBy' => $user->id,
                    'modifiedBy' => $user->id,
                    'createdDate' => Carbon::now(),
                    'modifiedDate' => Carbon::now()
				],
				[
					'id' => 'a2a7a1c1-1f3c-4c3a-9d2a-6b2d6f7e9a10',
					'isDeleted' => 0,
					'name' => 'Admin',
					'createdBy' => $user->id,
					'modifiedBy' => $user->id,
					'createdDate' => Carbon::now(),
					'modifiedDate' => Carbon::now()
				],
                [
                    'id' => 'b1c2d3e4-f5a6-4b7c-8d9e-0f1a2b3c4d5e',
                    'isDeleted' => 0,
                    'name' => 'User',
                    'createdBy' => $user->id,
                    'modifiedBy' => $user->id,
                    'createdDate' => Carbon::now(),
                    'modifiedDate' => Carbon::now()
                ],
            ];

        Roles::insert($roles);
    }
}
