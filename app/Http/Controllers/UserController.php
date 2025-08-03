<?php

namespace App\Http\Controllers;

use App\Models\Users;
use App\Models\Departments;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Validator;
use App\Repositories\Contracts\UserRepositoryInterface;
use Illuminate\Support\Facades\Hash;
use App\Models\UserProfile;
use Illuminate\Support\Facades\Storage;

class UserController extends Controller
{
    private $userRepository;

    public function __construct(UserRepositoryInterface $userRepository)
    {
        $this->userRepository = $userRepository;
    }

    public function index()
    {
        return response()->json($this->userRepository->with('department')->all());
    }

    public function dropdown()
    {
        return response()->json($this->userRepository->getUsersForDropdown());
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
        ]);

        if ($validator->fails()) {
            return response()->json($validator->messages(), 409);
        }

        $request['password'] = Hash::make($request->password);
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
        return response()->json($this->userRepository->with('department')->find($id));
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

    /**
     * Get the current user's extended profile (userProfile data only)
     */
    public function getProfile(Request $request)
    {
        $user = Auth::user();
        if (!$user) {
            return response()->json(['message' => 'User not found'], 404);
        }
        $profile = $user->userProfile;
   
        \Log::info('Returning user_profile from getProfile', ['user_profile' => $profile]);
        return response()->json(['user_profile' => $profile ? $profile->toArray() : null]);
    }

    /**
     * Get a specific user's extended profile (userProfile data only) - for admin viewing
     */
    public function getUserProfile($id)
    {
        try {
            $user = Users::find($id);
            if (!$user) {
                return response()->json(['message' => 'User not found'], 404);
            }
            $profile = $user->userProfile;
       
            return response()->json([
                'user' => $user,
                'user_profile' => $profile ? $profile->toArray() : null
            ]);
        } catch (\Exception $e) {
            \Log::error('Error in getUserProfile: ' . $e->getMessage());
            return response()->json(['message' => 'Error retrieving user profile'], 500);
        }
    }

    /**
     * Update the current user's extended profile (userProfile fields only)
     */
    public function updateProfile(Request $request)
    {
        $user = Auth::user();
        if (!$user) {
            return response()->json(['message' => 'User not found'], 404);
        }
        $profile = $user->userProfile ?: new UserProfile(['user_id' => $user->id]);
        $profile->name = $request->input('name');
        $profile->email = $request->input('email');
        $profile->phoneNumber = $request->input('phoneNumber');
        $profile->rank_position = $request->input('rank_position');
        $profile->rank = $request->input('rank');
        $profile->position = $request->input('position');
        $profile->program_office = $request->input('program_office');
        $profile->place_of_birth = $request->input('place_of_birth');
        $profile->date_of_birth = $request->input('date_of_birth');
        $profile->home_address = $request->input('home_address');
        $profile->telephone = $request->input('telephone');
        $profile->civil_status = $request->input('civil_status');
        // Undergraduate fields
        $profile->undergraduate_degree = $request->input('undergraduate_degree');
        $profile->undergraduate_major_minor = $request->input('undergraduate_major_minor');
        $profile->undergraduate_school = $request->input('undergraduate_school');
        $profile->undergraduate_year_graduated = $request->input('undergraduate_year_graduated');
        $profile->undergraduate_awards = $request->input('undergraduate_awards');
        $profile->undergraduate_special_order = $request->input('undergraduate_special_order');
        // Graduate fields
        $profile->graduate_degree = $request->input('graduate_degree');
        $profile->graduate_major_minor = $request->input('graduate_major_minor');
        $profile->graduate_school = $request->input('graduate_school');
        $profile->graduate_year_graduated = $request->input('graduate_year_graduated');
        $profile->graduate_awards = $request->input('graduate_awards');
        $profile->graduate_special_order = $request->input('graduate_special_order');
        // Other Qualifications fields
        $profile->other_qualification_1_title = $request->input('other_qualification_1_title');
        $profile->other_qualification_1_school = $request->input('other_qualification_1_school');
        $profile->other_qualification_1_year = $request->input('other_qualification_1_year');
        $profile->other_qualification_2_title = $request->input('other_qualification_2_title');
        $profile->other_qualification_2_school = $request->input('other_qualification_2_school');
        $profile->other_qualification_2_year = $request->input('other_qualification_2_year');
        $profile->other_qualification_3_title = $request->input('other_qualification_3_title');
        $profile->other_qualification_3_school = $request->input('other_qualification_3_school');
        $profile->other_qualification_3_year = $request->input('other_qualification_3_year');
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
    }
}
