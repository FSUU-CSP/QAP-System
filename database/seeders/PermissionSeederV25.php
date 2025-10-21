<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use App\Models\Users;
use App\Models\UserClaims;
use App\Models\Actions;

class PermissionSeederV25 extends Seeder
{
    public function run()
    {
        $actionId = Actions::where('code', 'DASHBOARD_VIEW_DASHBOARD')->value('id');
        if (!$actionId) {
            return;
        }

        $userIds = Users::pluck('id');
        foreach ($userIds as $userId) {
            $exists = UserClaims::where('userId', $userId)
                ->where('claimType', 'DASHBOARD_VIEW_DASHBOARD')
                ->exists();
            if (!$exists) {
                UserClaims::create([
                    'userId' => $userId,
                    'actionId' => $actionId,
                    'claimType' => 'DASHBOARD_VIEW_DASHBOARD',
                ]);
            }
        }
    }
}


