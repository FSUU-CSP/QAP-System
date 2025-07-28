<?php

namespace App\Http\Controllers;

use App\Models\TermsAndConditions;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;

class TermsAndConditionsController extends Controller
{
    public function getTerms()
    {
        $terms = TermsAndConditions::where('isActive', true)->first();
        if (!$terms) {
            return response()->json(null);
        }
        return response()->json($terms);
    }

    public function getTermsForAdmin()
    {
        $terms = TermsAndConditions::first();
        return response()->json($terms);
    }

    public function updateTerms(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'content' => 'required|string',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'status' => 'error',
                'message' => 'Validation failed',
                'errors' => $validator->errors()
            ], 422);
        }

        try {
            $terms = TermsAndConditions::first();
            
            if ($terms) {
                $terms->content = $request->content;
                $terms->modifiedBy = auth()->user()->id;
                $terms->modifiedDate = now();
                $terms->save();
            } else {
                TermsAndConditions::create([
                    'content' => $request->content,
                    'isActive' => true
                ]);
            }

            return response()->json([
                'status' => 'success',
                'message' => 'Terms and Conditions updated successfully'
            ], 200);

        } catch (\Exception $e) {
            return response()->json([
                'status' => 'error',
                'message' => 'Failed to update Terms and Conditions',
                'error' => $e->getMessage()
            ], 500);
        }
    }
} 