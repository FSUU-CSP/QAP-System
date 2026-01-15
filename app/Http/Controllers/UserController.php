<?php

namespace App\Http\Controllers;

use App\Models\Users;
use App\Models\UserRoles;
use App\Models\Departments;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Validator;
use App\Repositories\Contracts\UserRepositoryInterface;
use Illuminate\Support\Facades\Hash;
use App\Models\UserProfile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\DB;

class UserController extends Controller
{
    private $userRepository;

    public function __construct(UserRepositoryInterface $userRepository)
    {
        $this->userRepository = $userRepository;
    }

    public function index()
    {
        // For Admin (Dean) users, limit the list to their department only
        try {
            $currentUser = Auth::user();
        } catch (\Throwable $t) {
            $currentUser = null;
        }

        if (!$currentUser) {
            try {
                $userId = \Illuminate\Support\Facades\Auth::parseToken()->getPayload()->get('userId');
                $currentUser = Users::find($userId);
            } catch (\Throwable $t) {
                $currentUser = null;
            }
        }

        if ($currentUser) {
            $roles = UserRoles::where('userId', $currentUser->id)->with('role')->get();
            $isSuperAdmin = $roles->contains(function ($ur) { return $ur->role && $ur->role->name === 'Super Admin'; });
            // Any non-superadmin with a department is restricted to their own department
            if (!$isSuperAdmin && $currentUser->departmentId) {
                $users = Users::with('department')
                    ->where('departmentId', $currentUser->departmentId)
                    ->where('emailConfirmed', 1)
                    ->where('status', 'verified')
                    ->get();
                return response()->json($users);
            }
        }

        // Default: return only verified users
        $users = Users::with('department')
            ->where('emailConfirmed', 1)
            ->where('status', 'verified')
            ->get();
        return response()->json($users);
    }

    /**
     * Paged users list with optional search and department filter.
     * Response shape: { items: User[], total: number }
     */
    public function indexPaged(Request $request)
    {
        // Determine current user and role context
        try {
            $currentUser = Auth::user();
        } catch (\Throwable $t) {
            $currentUser = null;
        }
        if (!$currentUser) {
            try {
                $userId = \Illuminate\Support\Facades\Auth::parseToken()->getPayload()->get('userId');
                $currentUser = Users::find($userId);
            } catch (\Throwable $t) {
                $currentUser = null;
            }
        }

        $isSuperAdmin = false;
        $isAdmin = false;
        if ($currentUser) {
            $roles = UserRoles::where('userId', $currentUser->id)->with('role')->get();
            $isSuperAdmin = $roles->contains(function ($ur) { return $ur->role && $ur->role->name === 'Super Admin'; });
            $isAdmin = $roles->contains(function ($ur) { return $ur->role && $ur->role->name === 'Admin'; });
        }

        // Read query params
        $pageSize = max(1, (int) $request->query('pageSize', 10));
        $skip = max(0, (int) $request->query('skip', 0));
        $search = trim((string) $request->query('search', ''));
        $departmentId = $request->query('departmentId');

        // Base query: verified users only
        $query = Users::with('department')
            ->where('emailConfirmed', 1)
            ->where('status', 'verified');

        // Any non-superadmin with a department → scope to their department
        if ($currentUser && !$isSuperAdmin && $currentUser->departmentId) {
            $query = $query->where('departmentId', $currentUser->departmentId);
        }

        // Optional filter by department from UI
        if (!empty($departmentId)) {
            $query = $query->where('departmentId', $departmentId);
        }

        // Optional search by name or email
        if (!empty($search)) {
            $q = mb_strtolower($search);
            $query = $query->where(function ($qq) use ($q) {
                $qq->whereRaw('LOWER(email) LIKE ?', ['%' . $q . '%'])
                   ->orWhereRaw('LOWER(firstName) LIKE ?', ['%' . $q . '%'])
                   ->orWhereRaw('LOWER(lastName) LIKE ?', ['%' . $q . '%'])
                   ->orWhereRaw("LOWER(CONCAT(firstName, ' ', lastName)) LIKE ?", ['%' . $q . '%']);
            });
        }

        $total = (clone $query)->count();
        $items = $query
            ->orderBy('lastName')
            ->orderBy('firstName')
            ->skip($skip)
            ->take($pageSize)
            ->get();

        return response()->json([
            'items' => $items,
            'total' => $total,
        ]);
    }

    public function dropdown()
    {
        // Limit results to the current user's department if applicable (e.g., Admins)
        try {
            $currentUser = \Illuminate\Support\Facades\Auth::user();
        } catch (\Throwable $t) {
            $currentUser = null;
        }

        if (!$currentUser) {
            try {
                $userId = \Illuminate\Support\Facades\Auth::parseToken()->getPayload()->get('userId');
                $currentUser = Users::find($userId);
            } catch (\Throwable $t) {
                $currentUser = null;
            }
        }

        if ($currentUser) {
            $roles = UserRoles::where('userId', $currentUser->id)->with('role')->get();
            $isSuperAdmin = $roles->contains(function ($ur) { return $ur->role && $ur->role->name === 'Super Admin'; });
            $isAdmin = $roles->contains(function ($ur) { return $ur->role && $ur->role->name === 'Admin'; });

            // Any non-superadmin user with a department sees only users from their department
            if (!$isSuperAdmin && $currentUser->departmentId) {
                $users = Users::select(['id', 'firstName', 'lastName', 'userName', 'email'])
                    ->where('departmentId', $currentUser->departmentId)
                    ->get();
                return response()->json($users);
            }
        }

        // Support query filtering and verified-only switch for mentions/autocomplete
        $query = request()->query('q');
        $verifiedOnly = filter_var(request()->query('verifiedOnly', 'false'), FILTER_VALIDATE_BOOLEAN);

        $users = $this->userRepository->getUsersForDropdown();

        // If repository returns a Collection
        if ($users instanceof \Illuminate\Support\Collection) {
            if ($verifiedOnly) {
                $users = $users->filter(function ($u) {
                    return (bool)($u->emailConfirmed ?? false) === true && (($u->status ?? '') === 'verified');
                });
            }
            if (!empty($query)) {
                $q = mb_strtolower($query);
                $users = $users->filter(function ($u) use ($q) {
                    $name = trim(($u->firstName ?? '') . ' ' . ($u->lastName ?? ''));
                    return str_contains(mb_strtolower($u->email ?? ''), $q) || str_contains(mb_strtolower($name), $q);
                });
            }
            return response()->json($users->values());
        }

        // If repository returns a Builder, apply filters at DB level
        if ($verifiedOnly) {
            $users = $users->where('emailConfirmed', 1)->where('status', 'verified');
        }
        if (!empty($query)) {
            $users = $users->where(function ($q) use ($query) {
                $q->where('email', 'like', '%' . $query . '%')
                  ->orWhere('firstName', 'like', '%' . $query . '%')
                  ->orWhere('lastName', 'like', '%' . $query . '%');
            });
        }
        return response()->json($users->get());
    }

    /**
     * Show the form for creating a new resource.
     *
     * @return \Illuminate\Http\Response
     */

    public function create(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'email'       => ['required', 'email', 'unique:' . (new Users())->getTable()],
            'firstName' =>   ['required'],
            // password is required when creating a new user from admin UI
            'password'  =>   ['required', 'min:6'],
        ]);

        if ($validator->fails()) {
            return response()->json($validator->messages(), 409);
        }

        // Normalize identity fields and auto-verify admin-created users
        $email = $request->input('email');
        $request['userName'] = $request->input('userName') ?: $email;
        $request['normalizedUserName'] = strtoupper($request['userName']);
        $request['normalizedEmail'] = strtoupper($email);
        $request['password'] = Hash::make($request->password);
        // Mark as verified so admin-created accounts do not need email OTP
        $request['emailConfirmed'] = true;
        $request['status'] = 'verified';
        $request['email_verified_at'] = now();

        return  response()->json($this->userRepository->createUser($request->all()), 201);
    }

    /**
     * Show the form for editing the specified resource.
     *
     * @param  int  $id
     * @return \Illuminate\Http\Response
     */
    public function edit($id)
    {
        return response()->json($this->userRepository->findUser($id));
    }

    /**
     * Update the specified resource in storage.
     *
     * @param  \Illuminate\Http\Request  $request
     * @param  int  $id
     * @return \Illuminate\Http\Response
     */
    public function update(Request $request, $id)
    {
        $request->except(['password']);
        $model = $this->userRepository->find($id);
        $model->firstName = $request->firstName;
        $model->lastName = $request->lastName;
        $model->phoneNumber = $request->phoneNumber;
        $model->userName = $request->userName;
        $model->email = $request->email;
        $model->departmentId = $request->departmentId;

        return  response()->json($this->userRepository->updateUser($model, $id, $request['roleIds']), 200);
    }

    /**
     * Assign user to department
     *
     * @param  \Illuminate\Http\Request  $request
     * @param  int  $id
     * @return \Illuminate\Http\Response
     */
    public function assignDepartment(Request $request, $id)
    {
        $validator = Validator::make($request->all(), [
            'departmentId' => 'required|exists:departments,id',
        ]);

        if ($validator->fails()) {
            return response()->json($validator->messages(), 409);
        }

        $user = Users::findOrFail($id);
        $user->departmentId = $request->departmentId;
        $user->save();

        return response()->json([
            'message' => 'User assigned to department successfully',
            'user' => $user->load('department')
        ], 200);
    }

    /**
     * Get users by department
     *
     * @param  int  $departmentId
     * @return \Illuminate\Http\Response
     */
    public function getUsersByDepartment($departmentId)
    {
        $users = Users::where('departmentId', $departmentId)
            ->with(['department', 'userRoles.role'])
            ->get();

        return response()->json($users);
    }

    /**
     * Get departments for dropdown
     *
     * @return \Illuminate\Http\Response
     */
    public function getDepartments()
    {
        $departments = Departments::where('isActive', true)
            ->where('isDeleted', false)
            ->withCount('users')
            ->get();

        return response()->json($departments);
    }

    public function getPublicDepartments()
    {
        \Log::info('getPublicDepartments called');
        $departments = Departments::where('isActive', true)
            ->where('isDeleted', false)
            ->get();
        
        \Log::info('Departments found:', ['count' => $departments->count(), 'departments' => $departments->toArray()]);
        return response()->json($departments);
    }

    public function destroy($id)
    {
        $user = Users::findOrFail($id);
        $user->isDeleted = 1;
        $user->save();
        return response([], 204);
    }

    public function updateUserProfile(Request $request)
    {
        return  response()->json($this->userRepository->updateUserProfile($request), 200);
    }

    public function submitResetPassword(Request $request)
    {
        $request->validate([
            'email' => 'required|email|exists:users',
            'password' => 'required'
        ]);

        $user = Users::where('email', $request->email)
            ->update(['password' => Hash::make($request->password)]);

        return  response()->json(($user), 204);
    }

    public function changePassword(Request $request)
    {
        $request->validate([
            'oldPassword' => 'required',
            'newPassword' => 'required',
        ]);

        if (!(Hash::check($request->get('oldPassword'), Auth::user()->password))) {
            return response()->json([
                'status' => 'Error',
                'message' => 'Old Password does not match!',
            ], 422);
        }

        Users::whereId(auth()->user()->id)->update([
            'password' => Hash::make($request->newPassword)
        ]);

        return response()->json([], 200);
    }

   
    public function getProfile(Request $request)
    {
        $user = Auth::user();
        if (!$user) {
            return response()->json(['message' => 'User not found'], 404);
        }
        
        \Log::info('getProfile called for user', [
            'user_id' => $user->id,
            'user_email' => $user->email,
            'user_exists' => $user ? 'yes' : 'no'
        ]);
        
       
        $user->load('userProfile');
        $profile = $user->userProfile;
        
        \Log::info('UserProfile relationship loaded', [
            'user_id' => $user->id,
            'profile_exists' => $profile ? 'yes' : 'no',
            'profile_id' => $profile ? $profile->id : 'N/A',
            'profile_user_id' => $profile ? $profile->user_id : 'N/A',
            'profile_data' => $profile ? $profile->toArray() : null
        ]);
   
        
        if ($profile) {
            $responseData = [
                'id' => $profile->id,
                'user_id' => $profile->user_id,
                'name' => $profile->name,
                'email' => $profile->email,
                'phone_number' => $profile->phone_number,
                'rank' => $profile->rank,
                'position' => $profile->position,
                'rank_position' => $profile->rank ?? $profile->position,
                'program_office' => $profile->program_office,
                'place_of_birth' => $profile->place_of_birth,
                'date_of_birth' => $profile->date_of_birth,
                'home_address' => $profile->home_address,
                'telephone' => $profile->telephone,
                'civil_status' => $profile->civil_status,
                'profile_picture' => $profile->profile_picture,
                'undergraduate_degree' => $profile->undergraduate_degree,
                'undergraduate_major_minor' => $profile->undergraduate_major_minor,
                'undergraduate_school' => $profile->undergraduate_school,
                'undergraduate_year_graduated' => $profile->undergraduate_year_graduated,
                'undergraduate_awards' => $profile->undergraduate_awards,
                'undergraduate_special_order' => $profile->undergraduate_special_order,
                'graduate_degree' => $profile->graduate_degree,
                'graduate_major_minor' => $profile->graduate_major_minor,
                'graduate_school' => $profile->graduate_school,
                'graduate_year_graduated' => $profile->graduate_year_graduated,
                'graduate_awards' => $profile->graduate_awards,
                'graduate_special_order' => $profile->graduate_special_order,
                'post_graduate_degree' => $profile->post_graduate_degree,
                'post_graduate_major_minor' => $profile->post_graduate_major_minor,
                'post_graduate_school' => $profile->post_graduate_school,
                'post_graduate_year_graduated' => $profile->post_graduate_year_graduated,
                'post_graduate_awards' => $profile->post_graduate_awards,
                'post_graduate_special_order' => $profile->post_graduate_special_order,
                'additional_notes' => $profile->additional_notes,
                'qualifications' => $profile->qualifications ?? [],
                'teaching_fsuu' => $profile->teaching_fsuu ?? [],
                'teaching_outside' => $profile->teaching_outside ?? [],
                'professional_experience' => $profile->professional_experience ?? [],
                'examinations_passed' => $profile->examinations_passed ?? [],
                'productive_scholarships' => $profile->productive_scholarships ?? [],
                'seminars_training' => $profile->seminars_training ?? [],
                'honors_awards' => $profile->honors_awards ?? [],
                'professional_organizations' => $profile->professional_organizations ?? [],
                'scholarship_activities' => $profile->scholarship_activities ?? [],
                'paper_presentations' => $profile->paper_presentations ?? [],
                'publications' => $profile->publications ?? [],
                'community_on_campus' => $profile->community_on_campus ?? [],
                'community_off_campus' => $profile->community_off_campus ?? [],
                'subjects_taught' => $profile->subjects_taught ?? [],
                'short_courses' => $profile->short_courses ?? [],
                'semester' => $profile->semester,
                'school_year' => $profile->school_year,
                'undergraduate_degree_hyperlink' => $profile->undergraduate_degree_hyperlink,
                'graduate_degree_hyperlink' => $profile->graduate_degree_hyperlink,
                'post_graduate_degree_hyperlink' => $profile->post_graduate_degree_hyperlink,
                'undergraduate_linked_version_id' => $profile->undergraduate_linked_version_id,
                'graduate_linked_version_id' => $profile->graduate_linked_version_id,
                'post_graduate_linked_version_id' => $profile->post_graduate_linked_version_id,
                'created_at' => $profile->created_at,
                'updated_at' => $profile->updated_at,
            ];
            
            \Log::info('Structured response data', [
                'response_data' => $responseData,
                'name_value' => $responseData['name'],
                'response_structure' => ['user_profile' => $responseData]
            ]);
        } else {
            $responseData = null;
            \Log::info('No profile found, returning null');
        }
        
        $finalResponse = ['user_profile' => $responseData];
        \Log::info('Final response structure', ['final_response' => $finalResponse]);
        
        return response()->json($finalResponse);
    }

    
    public function getUserProfile($id)
    {
        try {
            $targetUser = Users::find($id);
            if (!$targetUser) {
                return response()->json(['message' => 'User not found'], 404);
            }

            
            $viewer = \Illuminate\Support\Facades\Auth::user();
            if (!$viewer) {
                try {
                    $viewerId = \Illuminate\Support\Facades\Auth::parseToken()->getPayload()->get('userId');
                    $viewer = Users::find($viewerId);
                } catch (\Throwable $t) {
                    $viewer = null;
                }
            }

            if ($viewer && $viewer->id !== $targetUser->id) {
                $viewerRoles = UserRoles::where('userId', $viewer->id)->with('role')->get();
                $isSuperAdmin = $viewerRoles->contains(function ($ur) { return $ur->role && $ur->role->name === 'Super Admin'; });
                if (!$isSuperAdmin) {
                    if (!$viewer->departmentId || $viewer->departmentId !== $targetUser->departmentId) {
                        return response()->json(['message' => 'Forbidden'], 403);
                    }
                }
            }

            $profile = $targetUser->userProfile;

            return response()->json([
                'user' => $targetUser,
                'user_profile' => $profile ? $profile->toArray() : null
            ]);
        } catch (\Exception $e) {
            \Log::error('Error in getUserProfile: ' . $e->getMessage());
            return response()->json(['message' => 'Error retrieving user profile'], 500);
        }
    }

    
    public function getUserPermissions($id)
    {
        try {
            $user = Users::with('userClaims')->find($id);
            if (!$user) {
                return response()->json(['message' => 'User not found'], 404);
            }
       
           
            return response()->json($user);
        } catch (\Exception $e) {
            \Log::error('Error in getUserPermissions: ' . $e->getMessage());
            return response()->json(['message' => 'Error retrieving user permissions'], 500);
        }
    }

    
    public function updateProfile(Request $request)
    {
        try {
          
            \Log::info('Profile update request received', [
                'user_id' => Auth::id(),
                'request_data' => $request->all(),
                'has_qualifications' => $request->has('qualifications'),
                'has_teaching_fsuu' => $request->has('teaching_fsuu'),
                'has_teaching_outside' => $request->has('teaching_outside'),
                'qualifications_type' => $request->has('qualifications') ? gettype($request->input('qualifications')) : 'not_present',
                'teaching_fsuu_type' => $request->has('teaching_fsuu') ? gettype($request->input('teaching_fsuu')) : 'not_present',
                'teaching_outside_type' => $request->has('teaching_outside') ? gettype($request->input('teaching_outside')) : 'not_present'
            ]);
            
            $user = Auth::user();
            if (!$user) {
                return response()->json(['message' => 'User not found'], 404);
            }
            
            $profile = $user->userProfile ?: new UserProfile(['user_id' => $user->id]);
            
         
            if ($request->has('name')) {
                $profile->name = $request->input('name');
            }
            if ($request->has('email')) {
                $profile->email = $request->input('email');
            }
            if ($request->has('phone_number')) {
                $profile->phone_number = $request->input('phone_number');
            }
            
            if ($request->has('rank')) {
                $profile->rank = $request->input('rank');
            }
            if ($request->has('position')) {
                $profile->position = $request->input('position');
            }
            if ($request->has('rank_position')) {
               
                $profile->position = $request->input('rank_position');
            }
            if ($request->has('program_office')) {
                $profile->program_office = $request->input('program_office');
            }
            if ($request->has('place_of_birth')) {
                $profile->place_of_birth = $request->input('place_of_birth');
            }
            if ($request->has('date_of_birth')) {
                $profile->date_of_birth = $request->input('date_of_birth');
            }
            if ($request->has('home_address')) {
                $profile->home_address = $request->input('home_address');
            }
            if ($request->has('telephone')) {
                $profile->telephone = $request->input('telephone');
            }
            if ($request->has('civil_status')) {
                $profile->civil_status = $request->input('civil_status');
            }
            
         
            if ($request->has('undergraduate_degree')) {
                $profile->undergraduate_degree = $request->input('undergraduate_degree');
            }
            if ($request->has('undergraduate_major_minor')) {
                $profile->undergraduate_major_minor = $request->input('undergraduate_major_minor');
            }
            if ($request->has('undergraduate_school')) {
                $profile->undergraduate_school = $request->input('undergraduate_school');
            }
            if ($request->has('undergraduate_year_graduated')) {
                $profile->undergraduate_year_graduated = $request->input('undergraduate_year_graduated');
            }
            if ($request->has('undergraduate_awards')) {
                $profile->undergraduate_awards = $request->input('undergraduate_awards');
            }
            if ($request->has('undergraduate_special_order')) {
                $profile->undergraduate_special_order = $request->input('undergraduate_special_order');
            }
            
           
            if ($request->has('undergraduate_linkedVersionId') || $request->has('undergraduate_linked_version_id')) {
                $profile->undergraduate_linked_version_id = $request->input('undergraduate_linkedVersionId', $request->input('undergraduate_linked_version_id'));
            }
            if ($request->has('graduate_linkedVersionId') || $request->has('graduate_linked_version_id')) {
                $profile->graduate_linked_version_id = $request->input('graduate_linkedVersionId', $request->input('graduate_linked_version_id'));
            }
            if ($request->has('post_graduate_linkedVersionId') || $request->has('post_graduate_linked_version_id')) {
                $profile->post_graduate_linked_version_id = $request->input('post_graduate_linkedVersionId', $request->input('post_graduate_linked_version_id'));
            }

          
            if ($request->has('graduate_degree')) {
                $profile->graduate_degree = $request->input('graduate_degree');
            }
            if ($request->has('graduate_major_minor')) {
                $profile->graduate_major_minor = $request->input('graduate_major_minor');
            }
            if ($request->has('graduate_school')) {
                $profile->graduate_school = $request->input('graduate_school');
            }
            if ($request->has('graduate_year_graduated')) {
                $profile->graduate_year_graduated = $request->input('graduate_year_graduated');
            }
            if ($request->has('graduate_awards')) {
                $profile->graduate_awards = $request->input('graduate_awards');
            }
            if ($request->has('graduate_special_order')) {
                $profile->graduate_special_order = $request->input('graduate_special_order');
            }
            
          
            if ($request->has('post_graduate_degree')) {
                $profile->post_graduate_degree = $request->input('post_graduate_degree');
            }
            if ($request->has('post_graduate_major_minor')) {
                $profile->post_graduate_major_minor = $request->input('post_graduate_major_minor');
            }
            if ($request->has('post_graduate_school')) {
                $profile->post_graduate_school = $request->input('post_graduate_school');
            }
            if ($request->has('post_graduate_year_graduated')) {
                $profile->post_graduate_year_graduated = $request->input('post_graduate_year_graduated');
            }
            if ($request->has('post_graduate_awards')) {
                $profile->post_graduate_awards = $request->input('post_graduate_awards');
            }
            if ($request->has('post_graduate_special_order')) {
                $profile->post_graduate_special_order = $request->input('post_graduate_special_order');
            }
            
           
            if ($request->has('additional_notes')) {
                $profile->additional_notes = $request->input('additional_notes');
            }

          
            if ($request->has('undergraduate_degree_hyperlink')) {
                $profile->undergraduate_degree_hyperlink = $request->input('undergraduate_degree_hyperlink');
            }
            if ($request->has('graduate_degree_hyperlink')) {
                $profile->graduate_degree_hyperlink = $request->input('graduate_degree_hyperlink');
            }
            if ($request->has('post_graduate_degree_hyperlink')) {
                $profile->post_graduate_degree_hyperlink = $request->input('post_graduate_degree_hyperlink');
            }
            
          
            if ($request->has('qualifications')) {
                try {
                    $qualifications = $request->input('qualifications');
                    if (is_string($qualifications)) {
                        $profile->qualifications = json_decode($qualifications, true);
                    } else {
                        $profile->qualifications = $qualifications;
                    }
                } catch (\Exception $e) {
                    \Log::error('Error processing qualifications: ' . $e->getMessage(), ['qualifications' => $request->input('qualifications')]);
                    $profile->qualifications = null;
                }
            }
            
            if ($request->has('teaching_fsuu')) {
                try {
                    $teachingFsuu = $request->input('teaching_fsuu');
                    if (is_string($teachingFsuu)) {
                        $profile->teaching_fsuu = json_decode($teachingFsuu, true);
                    } else {
                        $profile->teaching_fsuu = $teachingFsuu;
                    }
                } catch (\Exception $e) {
                    \Log::error('Error processing teaching_fsuu: ' . $e->getMessage(), ['teaching_fsuu' => $request->input('teaching_fsuu')]);
                    $profile->teaching_fsuu = null;
                }
            }
            
            if ($request->has('teaching_outside')) {
                try {
                    $teachingOutside = $request->input('teaching_outside');
                    if (is_string($teachingOutside)) {
                        $profile->teaching_outside = json_decode($teachingOutside, true);
                    } else {
                        $profile->teaching_outside = $teachingOutside;
                    }
                } catch (\Exception $e) {
                    \Log::error('Error processing teaching_outside: ' . $e->getMessage(), ['teaching_outside' => $request->input('teaching_outside')]);
                    $profile->teaching_outside = null;
                }
            }

            
            if ($request->has('professional_experience')) {
                try {
                    $professionalExperience = $request->input('professional_experience');
                    if (is_string($professionalExperience)) {
                        $profile->professional_experience = json_decode($professionalExperience, true);
                    } else {
                        $profile->professional_experience = $professionalExperience;
                    }
                } catch (\Exception $e) {
                    \Log::error('Error processing professional_experience: ' . $e->getMessage(), ['professional_experience' => $request->input('professional_experience')]);
                    $profile->professional_experience = null;
                }
            }

            if ($request->has('examinations_passed')) {
                try {
                    $examinationsPassed = $request->input('examinations_passed');
                    if (is_string($examinationsPassed)) {
                        $profile->examinations_passed = json_decode($examinationsPassed, true);
                    } else {
                        $profile->examinations_passed = $examinationsPassed;
                    }
                } catch (\Exception $e) {
                    \Log::error('Error processing examinations_passed: ' . $e->getMessage(), ['examinations_passed' => $request->input('examinations_passed')]);
                    $profile->examinations_passed = null;
                }
            }

            if ($request->has('productive_scholarships')) {
                try {
                    $productiveScholarships = $request->input('productive_scholarships');
                    if (is_string($productiveScholarships)) {
                        $profile->productive_scholarships = json_decode($productiveScholarships, true);
                    } else {
                        $profile->productive_scholarships = $productiveScholarships;
                    }
                } catch (\Exception $e) {
                    \Log::error('Error processing productive_scholarships: ' . $e->getMessage(), ['productive_scholarships' => $request->input('productive_scholarships')]);
                    $profile->productive_scholarships = null;
                }
            }

            if ($request->has('seminars_training')) {
                try {
                    $seminarsTraining = $request->input('seminars_training');
                    if (is_string($seminarsTraining)) {
                        $profile->seminars_training = json_decode($seminarsTraining, true);
                    } else {
                        $profile->seminars_training = $seminarsTraining;
                    }
                } catch (\Exception $e) {
                    \Log::error('Error processing seminars_training: ' . $e->getMessage(), ['seminars_training' => $request->input('seminars_training')]);
                    $profile->seminars_training = null;
                }
            }

            if ($request->has('honors_awards')) {
                try {
                    $honorsAwards = $request->input('honors_awards');
                    if (is_string($honorsAwards)) {
                        $profile->honors_awards = json_decode($honorsAwards, true);
                    } else {
                        $profile->honors_awards = $honorsAwards;
                    }
                } catch (\Exception $e) {
                    \Log::error('Error processing honors_awards: ' . $e->getMessage(), ['honors_awards' => $request->input('honors_awards')]);
                    $profile->honors_awards = null;
                }
            }

            if ($request->has('professional_organizations')) {
                try {
                    $professionalOrganizations = $request->input('professional_organizations');
                    if (is_string($professionalOrganizations)) {
                        $profile->professional_organizations = json_decode($professionalOrganizations, true);
                    } else {
                        $profile->professional_organizations = $professionalOrganizations;
                    }
                } catch (\Exception $e) {
                    \Log::error('Error processing professional_organizations: ' . $e->getMessage(), ['professional_organizations' => $request->input('professional_organizations')]);
                    $profile->professional_organizations = null;
                }
            }

            if ($request->has('scholarship_activities')) {
                try {
                    $scholarshipActivities = $request->input('scholarship_activities');
                    if (is_string($scholarshipActivities)) {
                        $profile->scholarship_activities = json_decode($scholarshipActivities, true);
                    } else {
                        $profile->scholarship_activities = $scholarshipActivities;
                    }
                } catch (\Exception $e) {
                    \Log::error('Error processing scholarship_activities: ' . $e->getMessage(), ['scholarship_activities' => $request->input('scholarship_activities')]);
                    $profile->scholarship_activities = null;
                }
            }

            if ($request->has('paper_presentations')) {
                try {
                    $paperPresentations = $request->input('paper_presentations');
                    if (is_string($paperPresentations)) {
                        $profile->paper_presentations = json_decode($paperPresentations, true);
                    } else {
                        $profile->paper_presentations = $paperPresentations;
                    }
                } catch (\Exception $e) {
                    \Log::error('Error processing paper_presentations: ' . $e->getMessage(), ['paper_presentations' => $request->input('paper_presentations')]);
                    $profile->paper_presentations = null;
                }
            }

            if ($request->has('publications')) {
                try {
                    $publications = $request->input('publications');
                    if (is_string($publications)) {
                        $profile->publications = json_decode($publications, true);
                    } else {
                        $profile->publications = $publications;
                    }
                } catch (\Exception $e) {
                    \Log::error('Error processing publications: ' . $e->getMessage(), ['publications' => $request->input('publications')]);
                    $profile->publications = null;
                }
            }

            if ($request->has('community_on_campus')) {
                try {
                    $communityOnCampus = $request->input('community_on_campus');
                    if (is_string($communityOnCampus)) {
                        $profile->community_on_campus = json_decode($communityOnCampus, true);
                    } else {
                        $profile->community_on_campus = $communityOnCampus;
                    }
                } catch (\Exception $e) {
                    \Log::error('Error processing community_on_campus: ' . $e->getMessage(), ['community_on_campus' => $request->input('community_on_campus')]);
                    $profile->community_on_campus = null;
                }
            }

            if ($request->has('community_off_campus')) {
                try {
                    $communityOffCampus = $request->input('community_off_campus');
                    if (is_string($communityOffCampus)) {
                        $profile->community_off_campus = json_decode($communityOffCampus, true);
                    } else {
                        $profile->community_off_campus = $communityOffCampus;
                    }
                } catch (\Exception $e) {
                    \Log::error('Error processing community_off_campus: ' . $e->getMessage(), ['community_off_campus' => $request->input('community_off_campus')]);
                    $profile->community_off_campus = null;
                }
            }

            if ($request->has('subjects_taught')) {
                try {
                    $subjectsTaught = $request->input('subjects_taught');
                    if (is_string($subjectsTaught)) {
                        $profile->subjects_taught = json_decode($subjectsTaught, true);
                    } else {
                        $profile->subjects_taught = $subjectsTaught;
                    }
                } catch (\Exception $e) {
                    \Log::error('Error processing subjects_taught: ' . $e->getMessage(), ['subjects_taught' => $request->input('subjects_taught')]);
                    $profile->subjects_taught = null;
                }
            }

            if ($request->has('short_courses')) {
                try {
                    $shortCourses = $request->input('short_courses');
                    if (is_string($shortCourses)) {
                        $profile->short_courses = json_decode($shortCourses, true);
                    } else {
                        $profile->short_courses = $shortCourses;
                    }
                } catch (\Exception $e) {
                    \Log::error('Error processing short_courses: ' . $e->getMessage(), ['short_courses' => $request->input('short_courses')]);
                    $profile->short_courses = null;
                }
            }

            
            if ($request->has('semester')) {
                $profile->semester = $request->input('semester');
            }
            if ($request->has('school_year')) {
                $profile->school_year = $request->input('school_year');
            }
            
            if ($request->hasFile('profile_picture')) {
                $file = $request->file('profile_picture');
                $filename = uniqid('profile_') . '.' . $file->getClientOriginalExtension();
                $path = $file->storeAs('public/profile_pictures', $filename);
                $profile->profile_picture = \Storage::url($path);
            }
            
            $profile->save();
            
            return response()->json([
                'message' => 'Profile updated successfully',
                'user_profile' => $profile
            ]);
        } catch (\Exception $e) {
            \Log::error('Error updating profile: ' . $e->getMessage(), [
                'user_id' => Auth::id(),
                'request_data' => $request->all(),
                'trace' => $e->getTraceAsString()
            ]);
            
            return response()->json([
                'message' => 'Error updating profile: ' . $e->getMessage()
            ], 500);
        }
    }

    /**
     * Profiles list for Faculty & Staff Profiles module
     * Returns minimal info: name, position, program_office, email, id
     * Department scoped for non–Super Admin viewers
     */
    public function profilesList()
    {
        try {
            // Resolve viewer (for department scoping)
            try {
                $viewer = Auth::user();
            } catch (\Throwable $t) {
                $viewer = null;
            }
            if (!$viewer) {
                try {
                    $viewerId = Auth::parseToken()->getPayload()->get('userId');
                    $viewer = Users::find($viewerId);
                } catch (\Throwable $t) {
                    $viewer = null;
                }
            }

            $query = Users::query()
                ->select(['id','email','firstName','lastName','departmentId'])
                ->with([
                    'userProfile:id,user_id,position,program_office,name',
                    'department:id,name'
                ]);

            // Only show verified, confirmed, active users
            $query->where('emailConfirmed', 1)
                  ->where('status', 'verified')
                  ->where(function($q){
                      // Some datasets may not have isActive; default to true when null
                      $q->where('isActive', 1)->orWhereNull('isActive');
                  });

            if ($viewer) {
                $roles = UserRoles::where('userId', $viewer->id)->with('role')->get();
                $isSuperAdmin = $roles->contains(function ($ur) { return $ur->role && $ur->role->name === 'Super Admin'; });
                if (!$isSuperAdmin && $viewer->departmentId) {
                    $query->where('departmentId', $viewer->departmentId);
                }
            }

            // Optional filters
            $name = request()->query('name');
            $email = request()->query('email');
            $departmentId = request()->query('departmentId');

            if ($name) {
                $query->where(function ($q) use ($name) {
                    $q->where('firstName', 'like', '%' . $name . '%')
                      ->orWhere('lastName', 'like', '%' . $name . '%')
                      ->orWhereHas('userProfile', function ($p) use ($name) {
                          $p->where('name', 'like', '%' . $name . '%');
                      });
                });
            }
            if ($email) {
                $query->where('email', $email);
            }
            if ($departmentId) {
                $query->where('departmentId', $departmentId);
            }

            // Pagination params: fall back to sensible defaults
            $pageSize = (int) request()->query('pageSize', 12);
            $skip = (int) request()->query('skip', 0);

            // Clone the query for count before limit/offset
            $countQuery = clone $query;
            $count = (int) $countQuery->count();

            $users = $query
                ->orderBy('lastName')
                ->orderBy('firstName')
                ->skip($skip)
                ->take($pageSize)
                ->get();

            $results = $users->map(function (Users $u) {
                $name = $u->userProfile && $u->userProfile->name
                    ? $u->userProfile->name
                    : trim(($u->firstName ?? '') . ' ' . ($u->lastName ?? ''));
                return [
                    'id' => $u->id,
                    'email' => $u->email,
                    'departmentId' => $u->departmentId,
                    'departmentName' => optional($u->department)->name ?? '',
                    'position' => optional($u->userProfile)->position,
                    'program_office' => optional($u->userProfile)->program_office,
                    'name' => $name,
                ];
            });

            return response()->json($results)
                ->withHeaders([
                    'totalCount' => $count,
                    'pageSize' => $pageSize,
                    'skip' => $skip,
                ]);
        } catch (\Throwable $e) {
            \Log::error('profilesList error', [
                'message' => $e->getMessage(),
                'trace' => $e->getTraceAsString()
            ]);
            return response()->json(['message' => 'Error retrieving profiles'], 500);
        }
    }
}
