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
     * Get the current user's profile (including userProfile data)
     */
    public function getProfile(Request $request)
    {
        \Log::info('getProfile called', [
            'headers' => $request->headers->all(),
            'user_agent' => $request->userAgent(),
            'ip' => $request->ip()
        ]);

        $user = Auth::user();
        \Log::info('Auth::user() result', [
            'user_found' => $user ? true : false,
            'user_id' => $user ? $user->id : null,
            'user_email' => $user ? $user->email : null
        ]);

        if (!$user) {
            \Log::error('User not found in getProfile');
            return response()->json(['message' => 'User not found'], 404);
        }

        // Eager load userProfile and department, but do not fail if userProfile is missing
        $user->load(['userProfile', 'department']);
        
        \Log::info('User loaded with relationships', [
            'user_id' => $user->id,
            'has_user_profile' => $user->userProfile ? true : false,
            'has_department' => $user->department ? true : false,
            'user_roles' => $user->userRoles ? $user->userRoles->pluck('role.name') : []
        ]);

        return response()->json($user);
    }

    /**
     * Update the current user's profile (userProfile fields and profile picture)
     */
    public function updateProfile(Request $request)
    {
        \Log::info('updateProfile called', [
            'request_data' => $request->except(['profile_picture']),
            'has_file' => $request->hasFile('profile_picture')
        ]);

        $user = Auth::user();
        \Log::info('Auth::user() result in updateProfile', [
            'user_found' => $user ? true : false,
            'user_id' => $user ? $user->id : null
        ]);

        if (!$user) {
            \Log::error('User not found in updateProfile');
            return response()->json(['message' => 'User not found'], 404);
        }

        $profile = $user->userProfile ?: new UserProfile(['user_id' => $user->id]);

        $profile->rank_position = $request->input('rank_position');
        $profile->program_office = $request->input('program_office');
        $profile->place_of_birth = $request->input('place_of_birth');
        $profile->date_of_birth = $request->input('date_of_birth');
        $profile->home_address = $request->input('home_address');
        $profile->telephone = $request->input('telephone');
        $profile->civil_status = $request->input('civil_status');

        if ($request->hasFile('profile_picture')) {
            $file = $request->file('profile_picture');
            $filename = uniqid('profile_') . '.' . $file->getClientOriginalExtension();
            $path = $file->storeAs('public/profile_pictures', $filename);
            $profile->profile_picture = Storage::url($path);
        }

        $profile->save();
        
        \Log::info('Profile updated successfully', [
            'user_id' => $user->id,
            'profile_id' => $profile->id
        ]);

        return response()->json(['message' => 'Profile updated successfully', 'profile' => $profile]);
    }
}
