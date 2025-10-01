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
        
        // Check if user is Super Admin (and Admin/Dean when those roles are added)
        $isAdmin = $userRoles->contains(function ($userRole) {
            return $userRole->role && 
                   ($userRole->role->name === 'Super Admin' || $userRole->role->name === 'Admin' || $userRole->role->name === 'Dean');
        });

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
                DB::raw("CONCAT(users.firstName,' ', users.lastName) as createdByUser")
            ])
            ->leftJoin('users', 'documentVersions.createdBy', '=', 'users.id')
            ->where('documentVersions.documentId', $id);

        // If user is not admin, only show their own versions
        if (!$isAdmin) {
            $query->where('documentVersions.createdBy', $userId);
        }

        $documentsVersions = $query->orderBy('documentVersions.modifiedDate', 'desc')->get();

        $data = $model->modifiedDate->format("Y-m-d H:i:s e");

        // Only include current version if user has permission to see it
        // (either they created it or they're an admin)
        $includeCurrentVersion = $isAdmin || $model->createdBy === $userId;
        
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
}
