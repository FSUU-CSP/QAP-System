<?php

namespace App\Repositories\Implementation;

use App\Models\RoleClaims;
use App\Models\Roles;
use App\Repositories\Implementation\BaseRepository;
use App\Repositories\Contracts\RoleRepositoryInterface;
use Illuminate\Support\Facades\DB;
use App\Models\UserRoles;
use App\Models\UserClaims;
use App\Models\Actions;

//use Your Model

/**
 * Class RoleRepository.
 */
class RoleRepository extends BaseRepository implements RoleRepositoryInterface
{
    /**
     * @var Model
     */
    protected $model;

    /**
     * BaseRepository constructor.
     *
     * @param Model $model
     */
    public static function model()
    {
        return Roles::class;
    }

    public function getRolesForDropdown()
    {
        $roles = Roles::select(['id', 'name'])->get();
        return $roles;
    }

    public function findRole($id)
    {
        $model = $this->model->with('roleClaims')->findOrFail($id);
        $this->resetModel();
        return $this->parseResult($model);
    }

    public function createRole(array $attributes)
    {
        try {
            DB::beginTransaction();
            $model = $this->model->newInstance($attributes);
            $model->save();
            $this->resetModel();
            $result = $this->parseResult($model);
            foreach ($attributes['roleClaims'] as $roleId) {
                $model = RoleClaims::create(array(
                    'actionId' =>  $roleId['actionId'],
                    'claimType' => $roleId['claimType'],
                    'claimValue' => $roleId['claimValue'],
                    'roleId' =>  $result->id,
                ));
                $model->save();
            }

            DB::commit();
            return $result;
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json([
                'message' => 'Error in saving data.',
            ], 409);
        }
    }


    public function updateRoleClaim($model, $id, $userRoles)
    {
        try {
            DB::beginTransaction();
            $roleclaim = RoleClaims::where('roleId', '=', $id)->get('id');
            RoleClaims::destroy($roleclaim);
            $result = $this->parseResult($model);

            foreach ($userRoles as $action) {
                RoleClaims::create(array(
                    'roleId' =>    $action['roleId'],
                    'actionId' =>  $action['actionId'],
                    'claimType' => $action['claimType'],
                    'claimValue' => $action['claimValue'],
                ));
            }

            $model->save();
            
            $this->resetModel();

            $result = $this->parseResult($model);
            DB::commit();
            return $result;
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json([
                'message' => 'Error in saving data.',
            ], 409);
        }
    }

    /**
     * When a role is soft-deleted, assign default user-level claims (PermissionSeederV28) to users
     * who no longer have any roles after this deletion.
     */
    public function delete($id)
    {
        try {
            DB::beginTransaction();
            // Soft delete the role
            $role = Roles::findOrFail($id);
            $role->isDeleted = true;
            $role->deleted_at = now();
            $role->save();

            // Collect userIds who currently have this role
            $userIds = UserRoles::where('roleId', $id)->pluck('userId')->all();
            // Remove the role assignments
            $roleAssignments = UserRoles::where('roleId', $id)->get('id');
            UserRoles::destroy($roleAssignments);

            // For each affected user, if they have no other roles, grant default claims
            if (!empty($userIds)) {
                // Default codes defined in PermissionSeederV28
                $defaultCodes = [
                    'DASHBOARD_VIEW_DASHBOARD',
                    'ALL_DOCUMENTS_VIEW_DOCUMENTS',
                    'ASSIGNED_DOCUMENTS_DOWNLOAD_DOCUMENT',
                    'ASSIGNED_DOCUMENTS_SEND_EMAIL',
                    'ASSIGNED_DOCUMENTS_UPLOAD_OWN_VERSION',
                    'PROFILES_VIEW_MY_PROFILE',
                ];

                foreach ($userIds as $userId) {
                    $remaining = UserRoles::where('userId', $userId)->count();
                    if ($remaining === 0) {
                        // Remove any existing user-level claims and replace with defaults
                        UserClaims::where('userId', $userId)->delete();
                        foreach ($defaultCodes as $code) {
                            $actionId = Actions::where('code', $code)->value('id');
                            if ($actionId) {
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

            DB::commit();
            return true;
        } catch (\Throwable $e) {
            DB::rollBack();
            return false;
        }
    }
}
