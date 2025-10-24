<?php

namespace Database\Seeders;

use App\Models\Users;
use Carbon\Carbon;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class UserSeeder extends Seeder
{
    /**
     * Run the database seeds.
     *
     * @return void
     */
    public function run()
    {
        // Create a default admin user
        Users::create([
            'id' => '550e8400-e29b-41d4-a716-446655440000',
            'firstName' => 'Admin',
            'lastName' => 'User',
            'userName' => 'admin',
            'normalizedUserName' => 'ADMIN',
            'email' => 'admin@example.com',
            'normalizedEmail' => 'ADMIN@EXAMPLE.COM',
            'emailConfirmed' => true,
            'password' => Hash::make('password'),
            'status' => 'verified',
            'securityStamp' => '',
            'concurrencyStamp' => '',
            'phoneNumber' => null,
            'phoneNumberConfirmed' => false,
            'twoFactorEnabled' => false,
            'lockoutEnd' => null,
            'lockoutEnabled' => false,
            'accessFailedCount' => 0,
            'isDeleted' => 0
        ]);
    }
} 