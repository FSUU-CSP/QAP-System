<?php

namespace App\Http\Controllers;

use App\Models\Categories;
use App\Models\CategoryField;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Facades\Log;

class CategoryFieldController extends Controller
{
    public function getFields($categoryId)
    {
        // Return effective fields: own if any; otherwise inherit nearest ancestor with fields
        $fields = CategoryField::where('category_id', $categoryId)->orderBy('sort_order')->get();
        if ($fields->count() > 0) {
            // Normalize types for client
            $norm = $fields->map(function ($f) {
                $f->input_type = strtolower(trim($f->input_type ?? 'text'));
                return $f;
            });
            try {
                \Log::info('CategoryFieldController.getFields returning own', [
                    'categoryId' => $categoryId,
                    'fields' => $norm->map(fn($f) => ['label' => $f->label, 'input_type' => $f->input_type])->toArray()
                ]);
            } catch (\Throwable $e) {}
            return response()->json($norm);
        }
        $cat = Categories::find($categoryId);
        while ($cat && $cat->parentId) {
            $parentFields = CategoryField::where('category_id', $cat->parentId)->orderBy('sort_order')->get();
            if ($parentFields->count() > 0) {
                $norm = $parentFields->map(function ($f) {
                    $f->input_type = strtolower(trim($f->input_type ?? 'text'));
                    return $f;
                });
                try {
                    \Log::info('CategoryFieldController.getFields returning inherited', [
                        'categoryId' => $categoryId,
                        'from' => $cat->parentId,
                        'fields' => $norm->map(fn($f) => ['label' => $f->label, 'input_type' => $f->input_type])->toArray()
                    ]);
                } catch (\Throwable $e) {}
                return response()->json($norm);
            }
            $cat = Categories::find($cat->parentId);
        }
        return response()->json([]);
    }

    public function getOwnFields($categoryId)
    {
        $fields = CategoryField::where('category_id', $categoryId)->orderBy('sort_order')->get();
        $norm = $fields->map(function ($f) {
            $f->input_type = strtolower(trim($f->input_type ?? 'text'));
            return $f;
        });
        try {
            \Log::info('CategoryFieldController.getOwnFields returning', [
                'categoryId' => $categoryId,
                'fields' => $norm->map(fn($f) => ['label' => $f->label, 'input_type' => $f->input_type])->toArray()
            ]);
        } catch (\Throwable $e) {}
        return response()->json($norm);
    }

    public function saveFields(Request $request, $categoryId)
    {
        $fields = $request->input('fields', []);
        if (!is_array($fields)) $fields = [];
        try {
            Log::info('CategoryFieldController.saveFields incoming', [
                'categoryId' => $categoryId,
                'raw_fields' => $fields,
            ]);
        } catch (\Throwable $e) {}
        DB::transaction(function () use ($categoryId, $fields) {
            CategoryField::where('category_id', $categoryId)->delete();
            $order = 0;
            foreach ($fields as $f) {
                // Normalize and validate input type coming from client
                $type = strtolower(trim($f['input_type'] ?? 'text'));
                if (!in_array($type, ['text', 'number', 'date', 'textarea'], true)) {
                    $type = 'text';
                }
                try { Log::info('Saving category field', ['categoryId' => $categoryId, 'label' => ($f['label'] ?? ''), 'type' => $type]); } catch (\Throwable $e) {}
                CategoryField::create([
                    'category_id' => $categoryId,
                    'field_key' => $f['field_key'] ?? $f['key'] ?? '',
                    'label' => $f['label'] ?? '',
                    'input_type' => $type,
                    'required' => (bool)($f['required'] ?? false),
                    'placeholder' => $f['placeholder'] ?? null,
                    'sort_order' => $f['sort_order'] ?? $order,
                ]);
                $order++;
            }
        });
        try {
            Log::info('CategoryFieldController.saveFields completed', ['categoryId' => $categoryId]);
        } catch (\Throwable $e) {}
        return response()->json(['success' => true]);
    }
}



