<?php

namespace App\Repositories\Implementation;

use App\Models\Documents;
use App\Models\DocumentVersions;
use App\Models\UserRoles;
use Carbon\Carbon;
use Illuminate\Support\Facades\Auth;
use App\Repositories\Implementation\BaseRepository;
use App\Repositories\Contracts\DocumentVersionsRepositoryInterface;
use App\Repositories\Exceptions\RepositoryException;
use Illuminate\Support\Facades\DB;
use  App\Repositories\Contracts\DocumentRepositoryInterface as DocumentRepository;

//use Your Model

/**
 * Class DocumentVersionsRepository.
 */
class DocumentVersionsRepository extends BaseRepository implements DocumentVersionsRepositoryInterface
{
    /**
     * @var Model
     */
    protected $model;

    private $documentRepo;

    /**
     * Class constructor
     *
     * @param DocumentRepository $roleRepo
     */
    public function __construct()
    {
        $this->documentRepo = app('App\Repositories\Contracts\DocumentRepositoryInterface');
    }

    /**
     * BaseRepository constructor..
     *
     *
     * @param Model $model
     */


    public static function model()
    {
        return DocumentVersions::class;
    }

    public function getDocumentversion($id)
    {
        $model = Documents::with('users')->findOrFail($id);
        if ($model == null) {
            return $this->model();
        }

        // Get current user ID and check their role
        $userId = Auth::parseToken()->getPayload()->get('userId');
        $userRoles = \App\Models\UserRoles::where('userId', $userId)->with('role')->get();
        
        // Check if user is Super Admin or Admin
        $isAdmin = $userRoles->contains(function ($userRole) {
            return $userRole->role && 
                   ($userRole->role->name === 'Super Admin' || $userRole->role->name === 'Admin');
        });

        // Check if user has permission to view submissions broadly.
        // Prefer JWT (current session) then fall back to DB role/user claims for robustness.
        $jwtClaims = [];
        try { $jwtClaims = Auth::parseToken()->getPayload()->get('claims') ?? []; } catch (\Throwable $e) {}
        $claimsArr = is_array($jwtClaims) ? $jwtClaims : [];
        $roleIds = $userRoles->pluck('roleId');
        $hasViewAllClaim = in_array('DOCUMENT_SUBMISSIONS_VIEW_ALL', $claimsArr, true)
            || \App\Models\RoleClaims::whereIn('roleId', $roleIds)
                ->where('claimType', 'DOCUMENT_SUBMISSIONS_VIEW_ALL')
                ->exists()
            || \App\Models\UserClaims::where('userId', $userId)
            ->where('claimType', 'DOCUMENT_SUBMISSIONS_VIEW_ALL')
            ->exists();

        // Get the current user's department
        $userDepartmentId = \App\Models\Users::where('id', $userId)->value('departmentId');

        // Scoping rules:
        // - Global viewer: no department AND has view-all (or is Admin without department)
        // - Department viewer: has department AND has view-all → see all versions from own department
        $isGlobalViewer = empty($userDepartmentId) && ($hasViewAllClaim || $isAdmin);
        $hasDepartmentViewAll = !empty($userDepartmentId) && $hasViewAllClaim;

        // Build query for document versions
        $query = DocumentVersions::select([
                'documentVersions.id',
                'documentVersions.url',
                'documentVersions.originalName',
                'documentVersions.modifiedDate',
                'documentVersions.createdBy',
                'documentVersions.hostOrganizer',
                'documentVersions.eventDates',
                'documentVersions.venue',
                // Professional Experience
                'documentVersions.peInstitution',
                'documentVersions.peDates',
                'documentVersions.peYears',
                // Other Credentials / Qualifications
                'documentVersions.ocSchoolAttended',
                'documentVersions.ocYearDate',
                // Community Involvement - On Campus
                'documentVersions.ciOnRole',
                'documentVersions.ciOnInclusiveDates',
                // Community Involvement - Off Campus
                'documentVersions.ciOffAgencyOrganization',
                'documentVersions.ciOffNatureOfActivity',
                'documentVersions.ciOffInclusiveDates',
                // Research
                'documentVersions.resConferenceOrganizer',
                'documentVersions.resVenueDate',
                // TOR fields
                'documentVersions.torDegree',
                'documentVersions.torMinorMajor',
                'documentVersions.torSchoolAttended',
                'documentVersions.torYearGraduated',
                'documentVersions.torAwardsReceived',
                'documentVersions.torSpecialOrderNumber',
                // Creative fields
                'documentVersions.creTitle',
                'documentVersions.creDesignation',
                'documentVersions.creInclusiveDates',
                'documentVersions.creVenue',
                // Dynamic JSON payload for category-specific fields
                'documentVersions.extraData',
                DB::raw("CONCAT(users.firstName,' ', users.lastName) as createdByUser"),
                'users.departmentId as createdByDepartmentId',
                // Per-version unread count with safe parameter binding
            ])
            ->selectRaw("(
                    SELECT COUNT(*) FROM userNotifications un 
                    WHERE un.documentId = ? 
                      AND un.userId = ? 
                      AND un.isRead = 0 
                      AND un.message LIKE CONCAT('%v:', documentVersions.id, '%')
                ) as unreadCount", [$id, $userId])
            ->leftJoin('users', 'documentVersions.createdBy', '=', 'users.id')
            ->where('documentVersions.documentId', $id);

        // Apply department-based filtering
        if ($isGlobalViewer) {
            // Global viewers (no department) see all versions from all departments
            // No filter needed
        } elseif ($hasDepartmentViewAll) {
            // Users with department + VIEW_ALL: see all versions from their own department
            $query->where('users.departmentId', $userDepartmentId);
        } elseif (!$isAdmin) {
            // Non-admins without VIEW_ALL: only see their own versions
            $query->where('documentVersions.createdBy', $userId);
        } elseif ($userDepartmentId) {
            // Admins with a department (no VIEW_ALL): only see versions from their department
            $query->where('users.departmentId', $userDepartmentId);
        } else {
            // Admins without department and without VIEW_ALL permission: see nothing (security)
            $query->whereRaw('1 = 0');
        }

        $documentsVersions = $query->orderBy('documentVersions.modifiedDate', 'desc')->get();

        $data = $model->modifiedDate->format("Y-m-d H:i:s e");

        // Only include current version if user has permission to see it
        $includeCurrentVersion = false;
        if ($isGlobalViewer) {
            // Global viewer: can see all versions including current
            $includeCurrentVersion = true;
        } elseif ($hasDepartmentViewAll) {
            // Department viewer: include current version only if original creator is in same department
            $originalCreatorDepartmentId = \App\Models\Users::where('id', $model->createdBy)->value('departmentId');
            $includeCurrentVersion = $originalCreatorDepartmentId === $userDepartmentId;
        } elseif (!$isAdmin) {
            // Non-admins: only if they created it
            $includeCurrentVersion = $model->createdBy === $userId;
        } elseif ($userDepartmentId) {
            // Admins with department: only if creator is from the same department
            $originalCreatorDepartmentId = \App\Models\Users::where('id', $model->createdBy)->value('departmentId');
            $includeCurrentVersion = $originalCreatorDepartmentId === $userDepartmentId;
        }
        // Admins without department and without VIEW_ALL permission: see nothing
        
        if ($includeCurrentVersion) {
            $results = $documentsVersions->push([
                'isCurrentVersion' => true,
                'id' => $model->id,
                'url' => $model->url,
                'modifiedDate' => $data,
                'createdByUser' =>  $model->users->firstName  . ' ' . $model->users->lastName
            ]);
        } else {
            $results = $documentsVersions;
        }

        $array = collect($results)->sortByDesc('modifiedDate')->values();

        return  $array->toArray();
    }

    public function saveNewDocumentVersion($request, $path)
    {
        try {
            DB::beginTransaction();
            $documentModel = Documents::findOrFail($request->documentId);
            if ($documentModel == null) {
                throw new RepositoryException('Document Not Found.');
            }

            $model = DocumentVersions::create([
                'url' => $documentModel->url,
                // Use provided originalName from request; fallback to current document name
                'originalName' => $request->input('originalName') ?: $documentModel->name,
                'documentId' => $documentModel->id,
                'createdBy' => $documentModel->createdBy,
                'modifiedBy' => $documentModel->modifiedBy,
                'location' => $documentModel->location,
                'hostOrganizer' => $request->input('hostOrganizer'),
                'eventDates' => $request->input('eventDates'),
                'venue' => $request->input('venue'),
            ]);

            $model->createdDate = $documentModel->createdDate;
            $model->modifiedDate = $documentModel->modifiedDate;

            $model->save();

            $userId = Auth::parseToken()->getPayload()->get('userId');
            $documentModel->url = $path;
            $documentModel->createdDate = Carbon::now()->addSeconds(2);
            $documentModel->modifiedDate = Carbon::now()->addSeconds(2);
            $documentModel->createdBy = $userId;

            // also update base document with the latest event fields
            $documentModel->hostOrganizer = $request->input('hostOrganizer');
            $documentModel->eventDates = $request->input('eventDates');
            $documentModel->venue = $request->input('venue');
            $documentModel->save();

            $result = $this->parseResult($model);

            DB::commit();
            return $result;
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json([
                'message' => 'Error in saving data.',
            ], 409);
        }
    }

    public function restoreDocumentVersion($id, $versionId)
    {
        try {
            DB::beginTransaction();
            $documentModel = Documents::findOrFail($id);
            if ($documentModel == null) {
                throw new RepositoryException('Document Not Found.');
            }

            $version = DocumentVersions::findOrFail($versionId);

            if ($version  == null) {
                throw new RepositoryException('Document version Not Found.');
            }

            $newVersion = DocumentVersions::create([
                'url' => $documentModel->url,
                'documentId' => $documentModel->id,
                'createdBy' => $documentModel->createdBy,
                'modifiedBy' => $documentModel->modifiedBy,
                'location' => $documentModel->location,
            ]);

            $newVersion->createdDate = $documentModel->createdDate;
            $newVersion->modifiedDate = $documentModel->modifiedDate;

            $newVersion->save();

            $userId = Auth::parseToken()->getPayload()->get('userId');
            $documentModel->url = $version->url;
            $documentModel->createdBy = $userId;
            $documentModel->modifiedDate = Carbon::now()->addSeconds(2);
            $documentModel->createdDate = Carbon::now()->addSeconds(2);

            $documentModel->save();

            $result = $this->parseResult($newVersion);

            DB::commit();
            return $result;
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json([
                'message' => 'Error in saving data.',
            ], 409);
        }
    }

    public function archiveVersionById($versionId)
    {
        try {
            DB::beginTransaction();
            $version = DocumentVersions::findOrFail($versionId);
            if (!$version) {
                throw new RepositoryException('Document version Not Found.');
            }
            $version->isDeleted = 1;
            $version->deleted_at = Carbon::now();
            $version->save();
            DB::commit();
            return true;
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json([
                'message' => 'Error in saving data.',
            ], 409);
        }
    }

    public function unarchiveVersionById($versionId)
    {
        try {
            DB::beginTransaction();
            // Need to bypass global isDeleted scope to find archived rows
            $version = DocumentVersions::withoutGlobalScope('isDeleted')->withTrashed()->findOrFail($versionId);
            if (!$version) {
                throw new RepositoryException('Document version Not Found.');
            }
            $version->isDeleted = 0;
            $version->deleted_at = null;
            $version->save();
            DB::commit();
            return true;
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json([
                'message' => 'Error in saving data.',
            ], 409);
        }
    }

    public function saveOwnDocumentVersion($request, $path)
    {
        try {
            DB::beginTransaction();
            $documentModel = Documents::findOrFail($request->documentId);
            if ($documentModel == null) {
                throw new RepositoryException('Document Not Found.');
            }

            // Create a new version entry for the user's own version
            $model = DocumentVersions::create([
                'url' => $path,
                // Use provided originalName from request; fallback to current document name
                'originalName' => $request->input('originalName') ?: $documentModel->name,
                'documentId' => $documentModel->id,
                'createdBy' => Auth::parseToken()->getPayload()->get('userId'),
                'modifiedBy' => Auth::parseToken()->getPayload()->get('userId'),
                'location' => $request->location ?? 'local',
                'hostOrganizer' => $request->input('hostOrganizer'),
                'eventDates' => $request->input('eventDates'),
                'venue' => $request->input('venue'),
                // Professional Experience
                'peInstitution' => $request->input('peInstitution'),
                'peDates' => $request->input('peDates'),
                'peYears' => $request->input('peYears'),
                // Other Credentials / Qualifications
                'ocSchoolAttended' => $request->input('ocSchoolAttended'),
                'ocYearDate' => $request->input('ocYearDate'),
                // Community Involvement - On Campus
                'ciOnRole' => $request->input('ciOnRole'),
                'ciOnInclusiveDates' => $request->input('ciOnInclusiveDates'),
                // Community Involvement - Off Campus
                'ciOffAgencyOrganization' => $request->input('ciOffAgencyOrganization'),
                'ciOffNatureOfActivity' => $request->input('ciOffNatureOfActivity'),
                'ciOffInclusiveDates' => $request->input('ciOffInclusiveDates'),
                // Research
                'resConferenceOrganizer' => $request->input('resConferenceOrganizer'),
                'resVenueDate' => $request->input('resVenueDate'),
                // TOR fields
                'torDegree' => $request->input('torDegree'),
                'torMinorMajor' => $request->input('torMinorMajor'),
                'torSchoolAttended' => $request->input('torSchoolAttended'),
                'torYearGraduated' => $request->input('torYearGraduated'),
                'torAwardsReceived' => $request->input('torAwardsReceived'),
                'torSpecialOrderNumber' => $request->input('torSpecialOrderNumber'),
                // Creative Efforts fields
                'creTitle' => $request->input('creTitle'),
                'creDesignation' => $request->input('creDesignation'),
                'creInclusiveDates' => $request->input('creInclusiveDates'),
                'creVenue' => $request->input('creVenue'),
            ]);

            $model->createdDate = Carbon::now();
            $model->modifiedDate = Carbon::now();
            $model->save();

            // Do not change original document URL for own versions, but we can store metadata
            $documentModel->hostOrganizer = $request->input('hostOrganizer');
            $documentModel->eventDates = $request->input('eventDates');
            $documentModel->venue = $request->input('venue');
            $documentModel->save();

            $result = $this->parseResult($model);

            DB::commit();
            return $result;
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json([
                'message' => 'Error in saving data.',
            ], 409);
        }
    }

    /**
     * Replace the file of an existing version; optionally update metadata fields.
     */
    public function replaceVersionFile($versionId, $path, $request)
    {
        try {
            DB::beginTransaction();
            $version = DocumentVersions::findOrFail($versionId);
            if (!$version) {
                throw new RepositoryException('Document version Not Found.');
            }
            $data = [
                'url' => $path,
            ];
            if (!is_null($request->input('originalName'))) {
                $data['originalName'] = $request->input('originalName');
            }
            if (!is_null($request->input('extraData'))) {
                $data['extraData'] = $request->input('extraData');
            }
            // Also accept known category fields when present (same list as updateVersionFields)
            $fields = [
                // Professional Experience
                'peInstitution','peDates','peYears',
                // Other Credentials / Qualifications
                'ocSchoolAttended','ocYearDate',
                // Community Involvement - On Campus
                'ciOnRole','ciOnInclusiveDates',
                // Community Involvement - Off Campus
                'ciOffAgencyOrganization','ciOffNatureOfActivity','ciOffInclusiveDates',
                // Research
                'resConferenceOrganizer','resVenueDate',
            ];
            foreach ($fields as $f) {
                if (!is_null($request->input($f))) {
                    $data[$f] = $request->input($f);
                }
            }

            $ok = DocumentVersions::where('id', $versionId)->update($data);
            DB::commit();
            return (bool) $ok;
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json([
                'message' => 'Error in saving data.',
            ], 409);
        }
    }

    public function updateVersionFields($versionId, $request)
    {
        $fields = [
            // Display title/name
            'originalName',
            // Professional Experience
            'peInstitution','peDates','peYears',
            // Other Credentials / Qualifications
            'ocSchoolAttended','ocYearDate',
            // Community Involvement - On Campus
            'ciOnRole','ciOnInclusiveDates',
            // Community Involvement - Off Campus
            'ciOffAgencyOrganization','ciOffNatureOfActivity','ciOffInclusiveDates',
            // Research
            'resConferenceOrganizer','resVenueDate',
        ];
        $data = [];
        foreach ($fields as $f) {
            if (!is_null($request->input($f))) {
                $data[$f] = $request->input($f);
            }
        }
        // Dynamic extra data (JSON)
        if (!is_null($request->input('extraData'))) {
            $data['extraData'] = $request->input('extraData');
        }
        if (count($data) === 0) {
            return false;
        }
        return DocumentVersions::where('id', $versionId)->update($data);
    }
}