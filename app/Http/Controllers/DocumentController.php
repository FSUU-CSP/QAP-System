<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Repositories\Contracts\DocumentRepositoryInterface;
use App\Models\Documents;
use App\Models\DocumentVersions;
use App\Repositories\Contracts\ArchiveDocumentRepositoryInterface;
use App\Repositories\Contracts\DocumentMetaDataRepositoryInterface;
use App\Repositories\Contracts\DocumentTokenRepositoryInterface;
use App\Repositories\Contracts\UserNotificationRepositoryInterface;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use App\Models\UserRoles;
use App\Models\Users;
use Ramsey\Uuid\Uuid;
use Illuminate\Support\Facades\Request as StaticRequest;
use Carbon\Carbon;
use App\Models\DocumentPublicAuditLogs;

class DocumentController extends Controller
{
    private $documentRepository;
    private  $documentMetaDataRepository;
    private $documenTokenRepository;
    private $userNotificationRepository;
    private $archiveDocumentRepository;
    protected $queryString;

    public function __construct(
        DocumentRepositoryInterface $documentRepository,
        DocumentMetaDataRepositoryInterface $documentMetaDataRepository,
        UserNotificationRepositoryInterface $userNotificationRepository,
        DocumentTokenRepositoryInterface $documenTokenRepository,
        ArchiveDocumentRepositoryInterface $archiveDocumentRepository
    ) {
        $this->documentRepository = $documentRepository;
        $this->documentMetaDataRepository = $documentMetaDataRepository;
        $this->userNotificationRepository = $userNotificationRepository;
        $this->documenTokenRepository = $documenTokenRepository;
        $this->archiveDocumentRepository = $archiveDocumentRepository;
    }

    public function getDocuments(Request $request)
    {
        $queryString = (object) $request->all();

        $count = $this->documentRepository->getDocumentsCount($queryString);
        return response()->json($this->documentRepository->getDocuments($queryString))
            ->withHeaders(['totalCount' => $count, 'pageSize' => $queryString->pageSize, 'skip' => $queryString->skip]);
    }

    public function officeviewer(Request $request, $id)
    {
        // Public endpoint: validate token against parent document id even when a version id is provided
        $isTokenAvailable = $this->documenTokenRepository->getDocumentPathByToken($id, $request);

        if ($isTokenAvailable == false) {
            return response()->json([
                'message' => 'Document Not Found.',
            ], 404);
        }

        // Log public view
        try {
            $docIdForAudit = $id;
            // For version ids, we still store the id provided; repository already resolves
            $log = new DocumentPublicAuditLogs();
            $log->documentId = $docIdForAudit;
            $log->operationName = 'PublicRead';
            $log->ip = StaticRequest::ip();
            $log->userAgent = StaticRequest::userAgent();
            $log->token = $request->input('token');
            $log->createdDate = Carbon::now();
            $log->save();
        } catch (\Throwable $e) {
            // ignore logging errors
        }

        return $this->downloadDocument($id, $request->input('isVersion'));
    }


    public function downloadDocument($id, $isVersion)
    {
        $bool = filter_var($isVersion, FILTER_VALIDATE_BOOLEAN);
        if ($bool == true) {
            $file = DocumentVersions::withoutGlobalScope('isDeleted')->withTrashed()->findOrFail($id);
        } else {
            $file = Documents::withoutGlobalScope('isDeleted')->withTrashed()->findOrFail($id);
        }

        $fileupload = $file->url;
        $location = $file->location ?? 'local';

        try {
            if (Storage::disk($location)->exists($fileupload)) {
                $disk = Storage::disk($location);
                $file_contents = $disk->get($fileupload);
                $fileType = $disk->mimeType($fileupload) ?: 'application/octet-stream';

                // Derive safe download filename and extension
                $baseName = pathinfo($file->name, PATHINFO_FILENAME) ?: 'document';
                $extFromPath = pathinfo($fileupload, PATHINFO_EXTENSION);
                $downloadExt = $fileType === 'application/pdf' ? 'pdf' : ($extFromPath ?: 'bin');
                $downloadFileName = $baseName . '.' . $downloadExt;

                // Sanitize filename to avoid header parsing issues
                $sanitized = str_replace(["\r", "\n"], ' ', $downloadFileName);
                // Allow only a safe subset of characters
                $sanitized = preg_replace('/[^A-Za-z0-9\._\- ]+/', '_', $sanitized);
                $quotedFilename = '"' . addcslashes($sanitized, "\\\"") . '"';
                $contentDisposition = 'inline; filename=' . $quotedFilename;

                return response($file_contents)
                    ->header('Cache-Control', 'no-cache, private')
                    ->header('Content-Description', 'File Transfer')
                    ->header('Content-Type', $fileType)
                    ->header('Content-length', strlen($file_contents))
                    ->header('Content-Disposition', $contentDisposition)
                    ->header('Content-Transfer-Encoding', 'binary');
            }
        } catch (\Throwable $th) {
            throw $th;
        }
    }

    public function readTextDocument($id, $isVersion)
    {
        $bool = filter_var($isVersion, FILTER_VALIDATE_BOOLEAN);
        if ($bool == true) {
            $file = DocumentVersions::withoutGlobalScope('isDeleted')->withTrashed()->findOrFail($id);
        } else {
            $file = Documents::withoutGlobalScope('isDeleted')->withTrashed()->findOrFail($id);
        }

        $fileupload = $file->url;
        $location = $file->location ?? 'local';

        if (Storage::disk($location)->exists($fileupload)) {
            $file_contents = Storage::disk($location)->get($fileupload);
            $response = ["result" => [$file_contents]];
            return response($response);
        }
    }

    /**
     * Stream document for inline preview with explicit per-user permission check.
     * Allows users who are assigned via user/role/department permissions (time-window aware)
     * to view the file inline even if they don't have download claims.
     */
    public function streamDocument($id, $isVersion)
    {
        try {
            // When a version is requested, evaluate permissions against the parent document
            $bool = filter_var($isVersion, FILTER_VALIDATE_BOOLEAN);
            $permissionDocId = $id;
            if ($bool === true) {
                $version = DocumentVersions::withoutGlobalScope('isDeleted')->withTrashed()->find($id);
                if ($version && $version->documentId) {
                    $permissionDocId = $version->documentId;
                }
            }

            if (!$this->userCanViewDocument($permissionDocId)) {
                return response()->json(['message' => 'Forbidden'], 403);
            }
            return $this->downloadDocument($id, $isVersion);
        } catch (\Throwable $e) {
            return response()->json(['message' => 'Error streaming document'], 500);
        }
    }

    private function userCanViewDocument($documentId)
    {
        try {
            $userId = Auth::parseToken()->getPayload()->get('userId');
        } catch (\Throwable $t) {
            $userId = null;
        }
        if (!$userId) return false;

        // Fast-path: honor global view claims from JWT
        try {
            $claims = Auth::parseToken()->getPayload()->get('claims') ?? [];
        } catch (\Throwable $t) {
            $claims = [];
        }
        if (is_array($claims) && in_array('ALL_DOCUMENTS_VIEW_DOCUMENTS', $claims, true)) {
            return true;
        }

        $userRoles = UserRoles::select('roleId')
            ->where('userId', $userId)
            ->pluck('roleId')
            ->toArray();
        $userDepartmentId = Users::where('id', $userId)->value('departmentId');

        $query = Documents::where('documents.id', '=', $documentId)
            ->where(function ($query) use ($userId, $userRoles, $userDepartmentId) {
                // Direct user permission (view allowed regardless of download flag)
                $query->whereExists(function ($q) use ($userId) {
                    $q->select(DB::raw(1))
                        ->from('documentUserPermissions')
                        ->whereRaw('documentUserPermissions.documentId = documents.id')
                        ->where('documentUserPermissions.userId', '=', $userId)
                        ->where(function ($qq) {
                            $qq->where('documentUserPermissions.isTimeBound', '=', '0')
                                ->orWhere(function ($qqq) {
                                    $date = date('Y-m-d');
                                    $startDate = Carbon::createFromFormat('Y-m-d', $date)->startOfDay();
                                    $endDate = Carbon::createFromFormat('Y-m-d', $date)->endOfDay();
                                    $qqq->where('documentUserPermissions.isTimeBound', '=', '1')
                                        ->whereDate('documentUserPermissions.startDate', '<=', $startDate)
                                        ->whereDate('documentUserPermissions.endDate', '>=', $endDate);
                                });
                        });
                })
                // Role-based permission, gated by optional department permissions
                ->orWhere(function ($orQuery) use ($userRoles, $userDepartmentId) {
                    $orQuery->whereExists(function ($q) use ($userRoles) {
                        $q->select(DB::raw(1))
                            ->from('documentRolePermissions')
                            ->whereRaw('documentRolePermissions.documentId = documents.id')
                            ->whereIn('documentRolePermissions.roleId', $userRoles)
                            ->where(function ($qq) {
                                $qq->where('documentRolePermissions.isTimeBound', '=', '0')
                                    ->orWhere(function ($qqq) {
                                        $date = date('Y-m-d');
                                        $startDate = Carbon::createFromFormat('Y-m-d', $date)->startOfDay();
                                        $endDate = Carbon::createFromFormat('Y-m-d', $date)->endOfDay();
                                        $qqq->where('documentRolePermissions.isTimeBound', '=', '1')
                                            ->whereDate('documentRolePermissions.startDate', '<=', $startDate)
                                            ->whereDate('documentRolePermissions.endDate', '>=', $endDate);
                                    });
                            });
                    })
                    ->where(function ($deptGate) use ($userDepartmentId) {
                        // If there are no department-specific permissions, allow. If there are, enforce matching department.
                        $deptGate->whereNotExists(function ($sub) {
                            $sub->select(DB::raw(1))
                                ->from('documentDepartmentPermissions')
                                ->whereRaw('documentDepartmentPermissions.documentId = documents.id');
                        })->orWhereExists(function ($sub) use ($userDepartmentId) {
                            $sub->select(DB::raw(1))
                                ->from('documentDepartmentPermissions')
                                ->whereRaw('documentDepartmentPermissions.documentId = documents.id')
                                ->where('documentDepartmentPermissions.departmentId', '=', $userDepartmentId)
                                ->where(function ($qq) {
                                    $qq->where('documentDepartmentPermissions.isTimeBound', '=', '0')
                                        ->orWhere(function ($qqq) {
                                            $date = date('Y-m-d');
                                            $startDate = Carbon::createFromFormat('Y-m-d', $date)->startOfDay();
                                            $endDate = Carbon::createFromFormat('Y-m-d', $date)->endOfDay();
                                            $qqq->where('documentDepartmentPermissions.isTimeBound', '=', '1')
                                                ->whereDate('documentDepartmentPermissions.startDate', '<=', $startDate)
                                                ->whereDate('documentDepartmentPermissions.endDate', '>=', $endDate);
                                        });
                                });
                        });
                    });
                })
                // Department-only permission
                ->orWhere(function ($deptOnly) use ($userDepartmentId) {
                    $deptOnly->whereExists(function ($q) use ($userDepartmentId) {
                        $q->select(DB::raw(1))
                            ->from('documentDepartmentPermissions')
                            ->whereRaw('documentDepartmentPermissions.documentId = documents.id')
                            ->where('documentDepartmentPermissions.departmentId', '=', $userDepartmentId)
                            ->where(function ($qq) {
                                $qq->where('documentDepartmentPermissions.isTimeBound', '=', '0')
                                    ->orWhere(function ($qqq) {
                                        $date = date('Y-m-d');
                                        $startDate = Carbon::createFromFormat('Y-m-d', $date)->startOfDay();
                                        $endDate = Carbon::createFromFormat('Y-m-d', $date)->endOfDay();
                                        $qqq->where('documentDepartmentPermissions.isTimeBound', '=', '1')
                                            ->whereDate('documentDepartmentPermissions.startDate', '<=', $startDate)
                                            ->whereDate('documentDepartmentPermissions.endDate', '>=', $endDate);
                                    });
                            });
                    });
                });
            });

        return $query->count() > 0;
    }

    public function saveDocument(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'name'       => ['required'],
        ]);

        if ($validator->fails()) {
            return response()->json($validator->messages(), 409);
        }

        try {

            $location = $request->location ?? 'local';

            if ($location == 's3') {
                $s3Key = config('filesystems.disks.s3.key');
                $s3Secret = config('filesystems.disks.s3.secret');
                $s3Region = config('filesystems.disks.s3.region');
                $s3Bucket = config('filesystems.disks.s3.bucket');

                if (empty($s3Key) || empty($s3Secret) || empty($s3Region) || empty($s3Bucket)) {
                    return response()->json([
                        'message' => 'Error: S3 configuration is missing',
                    ], 409);
                }
            }

            $path = $request->file('uploadFile')->storeAs(
                'documents',
                Uuid::uuid4() . '.' . $request->file('uploadFile')->getClientOriginalExtension(),
                $location
            );
            if ($path == null || $path == '') {
                return response()->json([
                    'message' => 'Error in storing document in ' . $location,
                ], 409);
            }
        } catch (\Throwable $th) {
            return response()->json([
                'message' => 'Error in storing document in ' . $location,
            ], 409);
        }
        return $this->documentRepository->saveDocument($request, $path);
    }

    public function updateDocument(Request $request, $id)
    {
        $model = Documents::where([['name', '=', $request->name], ['id', '<>', $id]])->first();

        if (!is_null($model)) {
            return response()->json([
                'message' => 'Document already exist.',
            ], 409);
        }
        return  response()->json($this->documentRepository->updateDocument($request, $id), 200);
    }

    public function archiveDocument($id)
    {
        return response($this->documentRepository->delete($id), 204);
    }

    public function deleteDocument($id)
    {
        return $this->archiveDocumentRepository->deleteDocument($id);
    }

    public function getDocumentMetatags($id)
    {
        return  response($this->documentMetaDataRepository->getDocumentMetadatas($id), 200);
    }

    public function assignedDocuments(Request $request)
    {
        $queryString = (object) $request->all();

        $count = $this->documentRepository->assignedDocumentsCount($queryString);
        return response()->json($this->documentRepository->assignedDocuments($queryString))
            ->withHeaders(['totalCount' => $count, 'pageSize' => $queryString->pageSize, 'skip' => $queryString->skip]);
    }

    public function getDocumentsByCategoryQuery()
    {
        return response()->json($this->documentRepository->getDocumentByCategory());
    }

    public function getDocumentbyId($id)
    {
        $this->userNotificationRepository->markAsReadByDocumentId($id);
        return response()->json($this->documentRepository->getDocumentbyId($id));
    }

    // Append metadata to a document for the current user (narrow scope for non-admins)
    public function appendMetadata(Request $request, $id)
    {
        $userId = auth()->user()?->id;
        if (!$userId) {
            return response()->json(['message' => 'Unauthorized'], 401);
        }

        // Validate payload: expect an array of { metatag: string }
        $meta = $request->input('documentMetaDatas', []);
        if (!is_array($meta)) { $meta = []; }

        // Authorization: user must be either the creator of the document
        // or have an existing version they created (submitter). This keeps scope tight.
        $doc = \App\Models\Documents::find($id);
        if (!$doc) { return response()->json(['message' => 'Not found'], 404); }

        $isOwner = $doc->createdBy === $userId;
        $hasVersion = \App\Models\DocumentVersions::where('documentId', $id)->where('createdBy', $userId)->exists();
        if (!$isOwner && !$hasVersion) {
            return response()->json(['message' => 'Forbidden'], 403);
        }

        foreach ($meta as $m) {
            $tag = is_array($m) ? ($m['metatag'] ?? null) : null;
            if (!$tag) { continue; }
            try {
                \App\Models\DocumentMetaDatas::create([
                    'documentId' => $id,
                    'metatag' => $tag,
                ]);
            } catch (\Throwable $t) {}
        }

        return response()->json(['ok' => true]);
    }
}
