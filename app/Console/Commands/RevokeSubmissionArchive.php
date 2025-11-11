<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class RevokeSubmissionArchive extends Command
{
    protected $signature = 'permissions:revoke-submission-archive {--dry-run : Show what would be removed without changing data}';
    protected $description = 'Revoke DOCUMENT_SUBMISSIONS_ARCHIVE claim from all non-admin users';

    public function handle(): int
    {
        $claim = 'DOCUMENT_SUBMISSIONS_ARCHIVE';

        // Get role ids for Super Admin and Admin
        $adminRoleIds = DB::table('roles')
            ->whereIn('name', ['Super Admin', 'Admin'])
            ->pluck('id')
            ->toArray();

        // Get user ids who are Admin/Super Admin
        $adminUserIds = DB::table('userRoles')
            ->whereIn('roleId', $adminRoleIds)
            ->pluck('userId')
            ->toArray();

        // Candidates: all userClaims with the archive-submission claim
        $q = DB::table('userClaims')
            ->where('claimType', $claim);

        $total = (clone $q)->count();
        $this->info("Found {$total} userClaims with {$claim}.");

        // Exclude admins
        if (!empty($adminUserIds)) {
            $q->whereNotIn('userId', $adminUserIds);
        }

        $toDelete = (clone $q)->count();
        if ($this->option('dry-run')) {
            $this->info("[Dry Run] Would remove {$toDelete} userClaims from non-admin users.");
            return Command::SUCCESS;
        }

        $deleted = $q->delete();
        $this->info("Removed {$deleted} userClaims from non-admin users.");
        return Command::SUCCESS;
    }
}


