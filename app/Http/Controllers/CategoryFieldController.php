<?php

namespace App\Http\Controllers;

use App\Models\Categories;
use App\Models\CategoryField;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;

class CategoryFieldController extends Controller
{
    public function getFields($categoryId)
    {
        // Return effective fields: own if any; otherwise inherit nearest ancestor with fields
        $fields = CategoryField::where('category_id', $categoryId)->orderBy('sort_order')->get();
        if ($fields->count() > 0) {
            return response()->json($fields);
        }
        $cat = Categories::find($categoryId);
        while ($cat && $cat->parentId) {
            $parentFields = CategoryField::where('category_id', $cat->parentId)->orderBy('sort_order')->get();
            if ($parentFields->count() > 0) {
                return response()->json($parentFields);
            }
            $cat = Categories::find($cat->parentId);
        }
        return response()->json([]);
    }

    public function getOwnFields($categoryId)
    {
        return response()->json(
            CategoryField::where('category_id', $categoryId)->orderBy('sort_order')->get()
        );
    }

    public function saveFields(Request $request, $categoryId)
    {
        $fields = $request->input('fields', []);
        if (!is_array($fields)) $fields = [];
        DB::transaction(function () use ($categoryId, $fields) {
            CategoryField::where('category_id', $categoryId)->delete();
            $order = 0;
            foreach ($fields as $f) {
                CategoryField::create([
                    'category_id' => $categoryId,
                    'field_key' => $f['field_key'] ?? $f['key'] ?? '',
                    'label' => $f['label'] ?? '',
                    'input_type' => $f['input_type'] ?? 'text',
                    'required' => (bool)($f['required'] ?? false),
                    'placeholder' => $f['placeholder'] ?? null,
                    'sort_order' => $f['sort_order'] ?? $order,
                ]);
                $order++;
            }
        });
        return response()->json(['success' => true]);
    }
}



