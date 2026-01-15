<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Repositories\Contracts\DocumentVersionsRepositoryInterface;
use App\Repositories\Contracts\DocumentPermissionRepositoryInterface;
use App\Services\DocumentConversionService;
use Ramsey\Uuid\Uuid;

class DocumentVersionController extends Controller
{
    private $documentVersionRepository;
    private $conversionService;
    private $documentPermissionRepository;

    public function __construct(
        DocumentVersionsRepositoryInterface $documentVersionRepository,
        DocumentConversionService $conversionService,
        DocumentPermissionRepositoryInterface $documentPermissionRepository
    ) {
        $this->documentVersionRepository = $documentVersionRepository;
        $this->conversionService = $conversionService;
        $this->documentPermissionRepository = $documentPermissionRepository;
    }

    public function index(Request $request, $id)
    {
        $items = $this->documentVersionRepository->getDocumentversion($id);

        $fromParam = $request->query('certificateFrom');
        $toParam = $request->query('certificateTo');
        if (!empty($fromParam) || !empty($toParam)) {
            try {
                $fromYear = $fromParam ? \Carbon\Carbon::parse($fromParam)->year : null;
                $toYear = $toParam ? \Carbon\Carbon::parse($toParam)->year : $fromYear;
                if ($fromYear || $toYear) {
                    $start = $fromYear ?: $toYear;
                    $end = $toYear ?: $fromYear;
                    $inRange = function ($y) use ($start, $end) { return $y >= $start && $y <= $end; };
                    $extractYears = function ($text) {
                        preg_match_all('/\b(19|20)\d{2}\b/u', (string)$text, $matches);
                        return array_map('intval', $matches[0] ?? []);
                    };
                    $items = collect($items)->filter(function ($v) use ($extractYears, $inRange) {
                        $candidates = [];
                        foreach (['eventDates','creInclusiveDates','peDates','ocYearDate','ciOnInclusiveDates','ciOffInclusiveDates','resVenueDate'] as $field) {
                            if (!empty($v->{$field})) { $candidates[] = $v->{$field}; }
                        }
                        // Include dynamic extraData values if present (JSON)
                        if (!empty($v->extraData)) {
                            $decoded = is_string($v->extraData) ? json_decode($v->extraData, true) : $v->extraData;
                            if (is_array($decoded)) {
                                foreach ($decoded as $val) {
                                    if (is_string($val) && trim($val) !== '') { $candidates[] = $val; }
                                }
                            }
                        }
                        foreach ($candidates as $s) {
                            foreach ($extractYears($s) as $y) {
                                if ($inRange($y)) return true;
                            }
                        }
                        return false;
                    })->values()->all();
                }
            } catch (\Throwable $e) {
                // If parsing fails, fall back to original list
            }
        }

        return response()->json($items);
    }

    public function saveNewVersionDocument(Request $request)
    {
        try {
            
            $userId = \Illuminate\Support\Facades\Auth::parseToken()->getPayload()->get('userId');
            $userRoles = \App\Models\UserRoles::where('userId', $userId)->with('role')->get();
            $isAdmin = $userRoles->contains(function ($userRole) {
                return $userRole->role && $userRole->role->name === 'Super Admin';
            });

            if (!$isAdmin) {
                return response()->json([
                    'message' => 'Only administrators can upload new versions of documents.',
                ], 403);
            }
            $location = $request->location ?? 'local';
            $uploadedFile = $request->file('uploadFile');
            $originalExtension = $uploadedFile->getClientOriginalExtension();
            $originalName = $uploadedFile->getClientOriginalName();
            
            
            $shouldConvert = $this->shouldConvertToPdf($originalExtension);
            
            if ($shouldConvert) {
                
                $conversionResult = $this->conversionService->convertToPdf($uploadedFile, 'documents');
                
                if (!$conversionResult['success']) {
                    return response()->json([
                        'message' => 'File conversion failed: ' . $conversionResult['error'],
                        'supported_formats' => $conversionResult['supported_formats'] ?? null
                    ], 400);
                }
                
                $path = $conversionResult['file_path'];
                $conversionMessage = $conversionResult['message'];
                
            
                \Log::info("Document converted to PDF: {$originalName} -> {$path}");
                
            } else {
                
                $path = $uploadedFile->storeAs(
                    'documents',
                    Uuid::uuid4() . '.' . $originalExtension,
                    $location
                );
                $conversionMessage = null;
            }
            
            if ($path == null || $path == '') {
                return response()->json([
                    'message' => 'Error in storing document in ' . $location,
                ], 409);
            }
            
          
            $result = $this->documentVersionRepository->saveNewDocumentVersion($request, $path);
            
            try {
                $result['versionId'] = (string)($result['id'] ?? '');
            } catch (\Throwable $e) {
                $result['versionId'] = (string) ($result['id']['uuid'] ?? '');
            }
            
        
            if ($shouldConvert && $conversionResult['converted']) {
                $result['conversion_info'] = [
                    'converted' => true,
                    'original_format' => $originalExtension,
                    'conversion_type' => $conversionResult['conversion_type'],
                    'message' => $conversionMessage
                ];
            }
            
            return response()->json($result, 201);
            
        } catch (\Throwable $th) {
            \Log::error("Document version upload error: " . $th->getMessage());
            return response()->json([
                'message' => 'Error in processing document: ' . $th->getMessage(),
            ], 409);
        }
    }
    
   
    private function shouldConvertToPdf(string $extension): bool
    {
        $supportedFormats = $this->conversionService->getSupportedFormats()['all'];
        return in_array(strtolower($extension), $supportedFormats);
    }
    
    
    public function getSupportedFormats()
    {
        return response()->json([
            'supported_formats' => $this->conversionService->getSupportedFormats()
        ]);
    }

    public function saveOwnVersionDocument(Request $request)
    {
        try {
            

            $location = $request->location ?? 'local';
            $uploadedFile = $request->file('uploadFile');
            $originalExtension = $uploadedFile->getClientOriginalExtension();
            $originalName = $uploadedFile->getClientOriginalName();
            
           
            $shouldConvert = $this->shouldConvertToPdf($originalExtension);
            
            if ($shouldConvert) {
              
                $conversionResult = $this->conversionService->convertToPdf($uploadedFile, 'documents');
                
                if (!$conversionResult['success']) {
                    return response()->json([
                        'message' => 'File conversion failed: ' . $conversionResult['error'],
                        'supported_formats' => $conversionResult['supported_formats'] ?? null
                    ], 400);
                }
                
                $path = $conversionResult['file_path'];
                $conversionMessage = $conversionResult['message'];
                
            
                \Log::info("Document converted to PDF: {$originalName} -> {$path}");
                
            } else {
             
                $path = $uploadedFile->storeAs(
                    'documents',
                    Uuid::uuid4() . '.' . $originalExtension,
                    $location
                );
                $conversionMessage = null;
            }
            
            if ($path == null || $path == '') {
                return response()->json([
                    'message' => 'Error in storing document in ' . $location,
                ], 409);
            }
            
           
            $categoryFields = [
                
                'peInstitution','peDates','peYears',
                
                'ocSchoolAttended','ocYearDate',
                
                'ciOnRole','ciOnInclusiveDates',
       
                'ciOffAgencyOrganization','ciOffNatureOfActivity','ciOffInclusiveDates',
             
                'resConferenceOrganizer','resVenueDate',
            ];
            $received = $request->only($categoryFields + ['originalName']);
            \Log::info('[OwnVersion] Received fields', $received);

           
            $result = $this->documentVersionRepository->saveOwnDocumentVersion($request, $path);
            
            try {
                $result['versionId'] = (string)($result['id'] ?? '');
            } catch (\Throwable $e) {
                $result['versionId'] = (string) ($result['id']['uuid'] ?? '');
            }
            
        
            if ($shouldConvert && $conversionResult['converted']) {
                $result['conversion_info'] = [
                    'converted' => true,
                    'original_format' => $originalExtension,
                    'conversion_type' => $conversionResult['conversion_type'],
                    'message' => $conversionMessage
                ];
            }

           
            $result['received_fields'] = $received;
            
            return response()->json($result, 201);
            
        } catch (\Throwable $th) {
            \Log::error("Document own version upload error: " . $th->getMessage());
            return response()->json([
                'message' => 'Error in processing document: ' . $th->getMessage(),
            ], 409);
        }
    }

    public function restoreDocumentVersion($id, $versionId)
    {
        return response()->json($this->documentVersionRepository->restoreDocumentVersion($id, $versionId), 201);
    }

    public function updateVersionFields(Request $request, $versionId)
    {
        $updated = $this->documentVersionRepository->updateVersionFields($versionId, $request);
        return response()->json(['updated' => (bool) $updated]);
    }

    /**
     * Replace the binary/file of an existing document version (no new submission).
     * Runs the same PDF conversion pipeline as uploads, then updates the version's URL
     * and optional fields (originalName, extraData, and known category fields).
     */
    public function replaceVersionFile(Request $request, $versionId)
    {
        try {
            
            $location = $request->location ?? 'local';
            $uploadedFile = $request->file('uploadFile');
            if (!$uploadedFile) {
                return response()->json(['message' => 'No file uploaded'], 400);
            }
            $originalExtension = $uploadedFile->getClientOriginalExtension();
            $originalName = $uploadedFile->getClientOriginalName();
            
            
            $shouldConvert = $this->shouldConvertToPdf($originalExtension);
            
            if ($shouldConvert) {
                
                $conversionResult = $this->conversionService->convertToPdf($uploadedFile, 'documents');
                
                if (!$conversionResult['success']) {
                    return response()->json([
                        'message' => 'File conversion failed: ' . $conversionResult['error'],
                        'supported_formats' => $conversionResult['supported_formats'] ?? null
                    ], 400);
                }
                
                $path = $conversionResult['file_path'];
                $conversionMessage = $conversionResult['message'] ?? null;
                
            
                \Log::info("Document version file converted to PDF: {$originalName} -> {$path}");
                
            } else {
                
                $path = $uploadedFile->storeAs(
                    'documents',
                    \Ramsey\Uuid\Uuid::uuid4() . '.' . $originalExtension,
                    $location
                );
                $conversionMessage = null;
            }
            
            if ($path == null || $path == '') {
                return response()->json([
                    'message' => 'Error in storing document in ' . $location,
                ], 409);
            }
            
           
            $result = $this->documentVersionRepository->replaceVersionFile($versionId, $path, $request);
            
            $payload = is_array($result) ? $result : ['updated' => (bool) $result];
            if ($shouldConvert) {
                $payload['conversion_info'] = [
                    'converted' => true,
                    'original_format' => $originalExtension,
                    'message' => $conversionMessage
                ];
            }
            return response()->json($payload, 201);
            
        } catch (\Throwable $th) {
            \Log::error("Document version replace error: " . $th->getMessage());
            return response()->json([
                'message' => 'Error in processing document: ' . $th->getMessage(),
            ], 409);
        }
    }

    
    public function archiveVersion($versionId)
    {
        $ok = $this->documentVersionRepository->archiveVersionById($versionId);
        if ($ok === true) {
            return response()->json(['archived' => true]);
        }
        
        return $ok;
    }

    /**
     * Restore an archived submission (document version) back to active list.
     * This does NOT replace the current document file; it only un-archives the version.
     */
    public function restoreArchivedVersion($versionId)
    {
        $ok = $this->documentVersionRepository->unarchiveVersionById($versionId);
        if ($ok === true) {
            return response()->json(['restored' => true]);
        }
        return $ok;
    }
}