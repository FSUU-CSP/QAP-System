<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Models\Departments;
use Illuminate\Support\Facades\Validator;

class DepartmentsController extends Controller
{
    public function store(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'name' => 'required|string|max:255',
            'code' => 'required|string|max:50|unique:departments,code',
            'description' => 'nullable|string',
            'isActive' => 'boolean',
        ]);

        if ($validator->fails()) {
            return response()->json($validator->messages(), 422);
        }

        $department = Departments::create([
            'name' => $request->name,
            'code' => $request->code,
            'description' => $request->description,
            'isActive' => $request->isActive ?? true,
            'isDeleted' => false,
        ]);

        return response()->json($department, 201);
    }

    public function show($id)
    {
        $department = Departments::with('users')->findOrFail($id);
        return response()->json($department);
    }

    public function update(Request $request, $id)
    {
        $validator = Validator::make($request->all(), [
            'name' => 'required|string|max:255',
            'code' => 'required|string|max:50|unique:departments,code,' . $id,
            'description' => 'nullable|string',
            'isActive' => 'boolean',
        ]);

        if ($validator->fails()) {
            return response()->json($validator->messages(), 422);
        }

        $department = Departments::findOrFail($id);
        $department->update([
            'name' => $request->name,
            'code' => $request->code,
            'description' => $request->description,
            'isActive' => $request->isActive ?? true,
        ]);

        return response()->json($department);
    }
} 