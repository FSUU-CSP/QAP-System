<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Repositories\Contracts\DocumentVersionsRepositoryInterface;
use App\Repositories\Contracts\DocumentPermissionRepositoryInterface;
use App\Services\SimpleDocumentConversionService;
use Ramsey\Uuid\Uuid;

class DocumentVersionController extends Controller
{
    private $documentVersionRepository;
    private $conversionService;
    private $documentPermissionRepository;

    public function __construct(
        DocumentVersionsRepositoryInterface $documentVersionRepository,
        SimpleDocumentConversionService $conversionService,
        DocumentPermissionRepositoryInterface $documentPermissionRepository
    ) {
        $this->documentVersionRepository = $documentVersionRepository;
        $this->conversionService = $conversionService;
        $this->documentPermissionRepository = $documentPermissionRepository;
    }

    public function index($id)
    {
        return response()->json($this->documentVersionRepository->getDocumentversion($id));
    }

    public function saveNewVersionDocument(Request $request)
    {
        try {
            // Check if user has permission to upload new version (admin only)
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
            
            // Check if conversion is needed
            $shouldConvert = $this->shouldConvertToPdf($originalExtension);
            
            if ($shouldConvert) {
                // Convert to PDF
                $conversionResult = $this->conversionService->convertToPdf($uploadedFile, 'documents');
                
                if (!$conversionResult['success']) {
                    return response()->json([
                        'message' => 'File conversion failed: ' . $conversionResult['error'],
                        'supported_formats' => $conversionResult['supported_formats'] ?? null
                    ], 400);
                }
                
                $path = $conversionResult['file_path'];
                $conversionMessage = $conversionResult['message'];
                
                // Log conversion
                \Log::info("Document converted to PDF: {$originalName} -> {$path}");
                
            } else {
                // Store original file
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
            
            // Save document version with conversion info
            $result = $this->documentVersionRepository->saveNewDocumentVersion($request, $path);
            // Provide stable versionId string in response
            try {
                $result['versionId'] = (string)($result['id'] ?? '');
            } catch (\Throwable $e) {
                $result['versionId'] = (string) ($result['id']['uuid'] ?? '');
            }
            
            // Add conversion information to response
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
    
    /**
     * Check if file should be converted to PDF
     */
    private function shouldConvertToPdf(string $extension): bool
    {
        $supportedFormats = $this->conversionService->getSupportedFormats()['all'];
        return in_array(strtolower($extension), $supportedFormats);
    }
    
    /**
     * Get supported conversion formats
     */
    public function getSupportedFormats()
    {
        return response()->json([
            'supported_formats' => $this->conversionService->getSupportedFormats()
        ]);
    }

    public function saveOwnVersionDocument(Request $request)
    {
        try {
            // No permission check needed - always allowed for non-admin users

            $location = $request->location ?? 'local';
            $uploadedFile = $request->file('uploadFile');
            $originalExtension = $uploadedFile->getClientOriginalExtension();
            $originalName = $uploadedFile->getClientOriginalName();
            
            // Check if conversion is needed
            $shouldConvert = $this->shouldConvertToPdf($originalExtension);
            
            if ($shouldConvert) {
                // Convert to PDF
                $conversionResult = $this->conversionService->convertToPdf($uploadedFile, 'documents');
                
                if (!$conversionResult['success']) {
                    return response()->json([
                        'message' => 'File conversion failed: ' . $conversionResult['error'],
                        'supported_formats' => $conversionResult['supported_formats'] ?? null
                    ], 400);
                }
                
                $path = $conversionResult['file_path'];
                $conversionMessage = $conversionResult['message'];
                
                // Log conversion
                \Log::info("Document converted to PDF: {$originalName} -> {$path}");
                
            } else {
                // Store original file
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
            
            // Debug: capture category-specific fields received from client
            $categoryFields = [
                // Professional Experience
                'peInstitution','peDates','peYears',
                // Other Credentials / Qualifications
                'ocSchoolAttended','ocYearDate',
                // On Campus
                'ciOnRole','ciOnInclusiveDates',
                // Off Campus
                'ciOffAgencyOrganization','ciOffNatureOfActivity','ciOffInclusiveDates',
                // Research
                'resConferenceOrganizer','resVenueDate',
            ];
            $received = $request->only($categoryFields + ['originalName']);
            \Log::info('[OwnVersion] Received fields', $received);

            // Save document version as own version (not replacing the original)
            $result = $this->documentVersionRepository->saveOwnDocumentVersion($request, $path);
            // Provide stable versionId string in response
            try {
                $result['versionId'] = (string)($result['id'] ?? '');
            } catch (\Throwable $e) {
                $result['versionId'] = (string) ($result['id']['uuid'] ?? '');
            }
            
            // Add conversion information to response
            if ($shouldConvert && $conversionResult['converted']) {
                $result['conversion_info'] = [
                    'converted' => true,
                    'original_format' => $originalExtension,
                    'conversion_type' => $conversionResult['conversion_type'],
                    'message' => $conversionMessage
                ];
            }

            // Echo back what the server actually received for easier debugging on client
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
     * Archive a single submission (document version) without archiving the parent document.
     */
    public function archiveVersion($versionId)
    {
        $ok = $this->documentVersionRepository->archiveVersionById($versionId);
        if ($ok === true) {
            return response()->json(['archived' => true]);
        }
        // In case repository returns a response (e.g., 409), forward it
        return $ok;
    }
}