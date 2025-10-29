<?php

namespace Database\Seeders;

// use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed the application's database.
     *
     * @return void
     */
    public function run()
    {
        $this->call([
            UserSeeder::class,
            RoleSeeder::class,
            PermissionSeeder::class,
            LanguageSeeder::class,
            PermissionSeederV2::class,
            PermissionSeederV21::class,
            PermissionSeederV22::class,
            PermissionSeederV23::class,
            PermissionSeederV25::class,
            PermissionSeederV26::class,
            PermissionSeederV27::class,
            PermissionSeederV28::class,
            PermissionSeederV29::class,
            PermissionSeederV30::class,
            DocumentCategoriesSeeder::class,
            DepartmentSeeder::class,
        ]);
    }
}
