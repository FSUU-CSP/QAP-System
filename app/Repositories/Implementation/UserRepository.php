<?php

namespace App\Repositories\Implementation;

use App\Models\UserRoles;
use App\Models\Users;
use App\Models\UserClaims;
use App\Models\Actions;
use Illuminate\Support\Facades\Auth;
use App\Repositories\Implementation\BaseRepository;
use App\Repositories\Contracts\UserRepositoryInterface;
use App\Repositories\Exceptions\RepositoryException;
use Illuminate\Support\Facades\DB;

//use Your Model

/**
 * Class UserRepository.
 */
class UserRepository extends BaseRepository implements UserRepositoryInterface
{
    /**
     * @var Model
     */
    protected $model;

    /**
     * BaseRepository constructor..
     *
     *
     * @param Model $model
     */


    public static function model()
    {
        return Users::class;
    }

    public function createUser(array $attributes)
    {
        try {
            DB::beginTransaction();
            $model = $this->model->newInstance($attributes);
            $model->save();
            $this->resetModel();
            $result = $this->parseResult($model);
            $roleIds = $attributes['roleIds'] ?? [];
            foreach ($roleIds as $roleId) {
                $model = UserRoles::create(array(
                    'userId' =>   $result->id,
                    'roleId' =>  $roleId,
                ));
            }

            // Ensure every user can open the dashboard
            $dashboardActionId = Actions::where('code', 'DASHBOARD_VIEW_DASHBOARD')->value('id');
            if ($dashboardActionId) {
                $hasDash = UserClaims::where('userId', $result->id)
                    ->where('claimType', 'DASHBOARD_VIEW_DASHBOARD')
                    ->exists();
                if (!$hasDash) {
                    UserClaims::create([
                        'userId' => $result->id,
                        'actionId' => $dashboardActionId,
                        'claimType' => 'DASHBOARD_VIEW_DASHBOARD',
                    ]);
                }
            }

            // If no roles, grant default minimal claims for self-service
            if (empty($roleIds)) {
                $defaultCodes = [
                    'ASSIGNED_DOCUMENTS_VIEW_DOCUMENTS',
                    'ASSIGNED_DOCUMENTS_DOWNLOAD_DOCUMENT',
                    'ASSIGNED_DOCUMENTS_SEND_EMAIL',
                    'ASSIGNED_DOCUMENTS_UPLOAD_OWN_VERSION',
                    'PROFILES_VIEW_MY_PROFILE',
                    // Ensure default/no-role users can access submissions features
                    'DOCUMENT_SUBMISSIONS_VIEW',
                    'DOCUMENT_SUBMISSIONS_COMMENT',
                    'DOCUMENT_SUBMISSIONS_DOWNLOAD',
                ];
                foreach ($defaultCodes as $code) {
                    $actionId = Actions::where('code', $code)->value('id');
                    if ($actionId && !UserClaims::where('userId', $result->id)->where('claimType', $code)->exists()) {
                        UserClaims::create([
                            'userId' => $result->id,
                            'actionId' => $actionId,
                            'claimType' => $code,
                        ]);
                    }
                }
            }
            DB::commit();
            return $result;
        } catch (\Exception $e) {
            DB::rollBack();
            \Log::error('UserRepository::createUser failed', [
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString(),
                'attributes_keys' => array_keys($attributes ?? []),
            ]);
            return response()->json([
                'message' => 'Error in saving data.',
            ], 409);
        }
    }

    public function getUsersForDropdown()
    {
        // Default: all users (used by Super Admins)
        $query = Users::select(['id', 'firstName', 'lastName', 'userName', 'email']);

        // If current user is Admin (not Super Admin), filter by department
        try {
            $currentUserId = Auth::parseToken()->getPayload()->get('userId');
            $currentUser = $currentUserId ? Users::find($currentUserId) : null;
        } catch (\Throwable $t) {
            $currentUser = null;
        }

        if ($currentUser) {
            $roles = UserRoles::where('userId', $currentUser->id)->with('role')->get();
            $isSuperAdmin = $roles->contains(function ($ur) { return $ur->role && $ur->role->name === 'Super Admin'; });
            $isAdmin = $roles->contains(function ($ur) { return $ur->role && $ur->role->name === 'Admin'; });

            if ($isAdmin && !$isSuperAdmin && $currentUser->departmentId) {
                $query->where('departmentId', $currentUser->departmentId);
            }
        }

        return $query->get();
    }

    public function findUser($id)
    {
        $model = $this->model->with('department')->with('userRoles')->with('userClaims')->findOrFail($id);
        $this->resetModel();
        return $this->parseResult($model);
    }

    public function updateUser($model, $id, $userRoles)
    {
        try {
            DB::beginTransaction();
            $userRoles1 =  UserRoles::where('userId', '=', $id)->get('id');
            UserRoles::destroy($userRoles1);
            $result = $this->parseResult($model);

            foreach ($userRoles as $roleId) {
                UserRoles::create(array(
                    'userId' =>   $result->id,
                    'roleId' =>  $roleId,
                ));
            }

            $model->save();

            $this->resetModel();

            $result = $this->parseResult($model);
            DB::commit();
            return $result;
        } catch (\Exception $e) {
            DB::rollBack();
            \Log::error('UserRepository::updateUser failed', [
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString(),
            ]);
            return response()->json([
                'message' => 'Error in saving data.',
            ], 409);
        }
    }



    public function updateUserProfile($request)
    {
        try {
            $userId = Auth::parseToken()->getPayload()->get('userId');
            if ($userId == null) {
                throw new RepositoryException('User does not exist.');
            }

            $model = $this->model->findOrFail($userId);

            $model->firstName = $request->firstName;
            $model->lastName = $request->lastName;
            $model->phoneNumber = $request->phoneNumber;
            $model->save();
            return [];
        } catch (\Exception $e) {
            return response()->json([
                'message' => 'Error in saving data.',
            ], 409);
        }
    }
}
