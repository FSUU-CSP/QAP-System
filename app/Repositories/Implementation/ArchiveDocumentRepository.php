<?php

namespace App\Repositories\Implementation;

use App\Models\DocumentAuditTrails;
use App\Models\DocumentComments;
use App\Models\Documents;
use App\Models\DocumentMetaDatas;
use App\Models\DocumentRolePermissions;
use App\Models\DocumentTokens;
use App\Models\DocumentUserPermissions;
use App\Models\DocumentVersions;
use App\Models\Reminders;
use App\Models\ReminderSchedulers;
use App\Models\SendEmails;
use App\Models\UserNotifications;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use App\Repositories\Implementation\BaseRepository;
use App\Repositories\Contracts\ArchiveDocumentRepositoryInterface;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Storage;

//use Your Model

/**
 * Class UserRepository.
 */
class ArchiveDocumentRepository extends BaseRepository implements ArchiveDocumentRepositoryInterface
{
    /**
     * @var Model
     */
    protected $model;

    /**
     * BaseRepository constructor..
     *
     * @param Model $model
     */


    public static function model()
    {
        return Documents::class;
    }

    public function getArchiveDocuments($attributes)
    {
        try {
            // Archived parent documents
            $docQuery = Documents::withoutGlobalScope('isDeleted')->onlyTrashed()
                ->where('documents.isDeleted', '=', 1)
                ->join('categories', 'documents.categoryId', '=', 'categories.id')
                ->join('users', 'documents.deletedBy', '=', 'users.id');

            // Archived document versions (submissions)
            $verQuery = DocumentVersions::withoutGlobalScope('isDeleted')->onlyTrashed()
                ->where('documentVersions.isDeleted', '=', 1)
                ->join('documents', 'documentVersions.documentId', '=', 'documents.id')
                ->join('categories', 'documents.categoryId', '=', 'categories.id')
                ->leftJoin('users', 'documentVersions.modifiedBy', '=', 'users.id');

            $orderByArray = explode(' ', $attributes->orderBy ?? 'deletedAt desc');
            $orderBy = $orderByArray[0] ?: 'deletedAt';
            $direction = $orderByArray[1] ?? 'desc';

            if ($attributes->categoryId) {
                $docQuery = $docQuery->where('categoryId', $attributes->categoryId)
                    ->orWhere('categories.parentId', $attributes->categoryId);
                $verQuery = $verQuery->where('documents.categoryId', $attributes->categoryId)
                    ->orWhere('categories.parentId', $attributes->categoryId);
            }

            if ($attributes->name) {
                $needle = '%' . $attributes->name . '%';
                $docQuery = $docQuery->where(function ($q) use ($needle) {
                    $q->where('documents.name', 'like', $needle)
                        ->orWhere('documents.description', 'like', $needle);
                });
                $verQuery = $verQuery->where(function ($q) use ($needle) {
                    $q->where('documentVersions.originalName', 'like', $needle)
                        ->orWhere('documents.name', 'like', $needle);
                });
            }

            if ($attributes->location) {
                $docQuery = $docQuery->where('documents.location', '=', $attributes->location);
                $verQuery = $verQuery->where('documentVersions.location', '=', $attributes->location);
            }

            if ($attributes->metaTags) {
                $metaTags = $attributes->metaTags;
                $docQuery = $docQuery->whereExists(function ($query) use ($metaTags) {
                    $query->select(DB::raw(1))
                        ->from('documentMetaDatas')
                        ->whereRaw('documentMetaDatas.documentId = documents.id')
                        ->where('documentMetaDatas.metatag', 'like', '%' . $metaTags . '%');
                });
                $verQuery = $verQuery->whereExists(function ($query) use ($metaTags) {
                    $query->select(DB::raw(1))
                        ->from('documentMetaDatas')
                        ->whereRaw('documentMetaDatas.documentId = documents.id')
                        ->where('documentMetaDatas.metatag', 'like', '%' . $metaTags . '%');
                });
            }

            if ($attributes->deletedDateString) {
                $startDate = Carbon::parse($attributes->deletedDateString)->setTimezone('UTC');
                $endDate = Carbon::parse($attributes->deletedDateString)->setTimezone('UTC')->addDays(1)->addSeconds(-1);
                $docQuery = $docQuery->whereBetween('documents.deleted_at', [$startDate, $endDate]);
                $verQuery = $verQuery->whereBetween('documentVersions.deleted_at', [$startDate, $endDate]);
            }

            // Fetch results and normalize shapes to DocumentInfo
            $docResults = $docQuery->get([
                'documents.id',
                'documents.name',
                'documents.url',
                'documents.description',
                'documents.location',
                DB::raw('documents.deletedBy as deletedBy'),
                DB::raw('documents.deleted_at as deletedAt'),
                'categories.id as categoryId',
                'categories.name as categoryName',
                DB::raw("CONCAT(users.firstName,' ', users.lastName) as deletedByName"),
                DB::raw('0 as isVersion'),
            ])->map(function ($row) {
                $row->isVersion = false;
                return $row;
            });

            $verResults = $verQuery->get([
                DB::raw('documentVersions.id as id'),
                DB::raw('COALESCE(documentVersions.originalName, documents.name) as name'),
                DB::raw('documentVersions.url as url'),
                DB::raw('documents.description as description'),
                DB::raw('documentVersions.location as location'),
                DB::raw('documentVersions.modifiedBy as deletedBy'),
                DB::raw('documentVersions.deleted_at as deletedAt'),
                DB::raw('documents.id as parentDocumentId'),
                DB::raw('documents.categoryId as categoryId'),
                DB::raw('categories.name as categoryName'),
                DB::raw("CONCAT(COALESCE(users.firstName,''),' ',COALESCE(users.lastName,'')) as deletedByName"),
                DB::raw('1 as isVersion'),
            ])->map(function ($row) {
                $row->isVersion = true;
                return $row;
            });

            $merged = $docResults->merge($verResults)->all();

            // Sort merged results
            usort($merged, function ($a, $b) use ($orderBy, $direction) {
                $dir = strtolower($direction) === 'asc' ? 1 : -1;
                $av = property_exists($a, $orderBy) ? $a->{$orderBy} : ($a->deletedAt ?? null);
                $bv = property_exists($b, $orderBy) ? $b->{$orderBy} : ($b->deletedAt ?? null);
                if ($av == $bv) return 0;
                return ($av < $bv) ? -1 * $dir : 1 * $dir;
            });

            // Apply pagination slice
            $slice = array_slice($merged, (int)$attributes->skip, (int)$attributes->pageSize);
            return collect($slice);
        } catch (\Throwable $th) {
            throw $th;
        }
    }

    public function getArchiveDocumentsCount($attributes)
    {
        // Count archived documents
        $docQuery = Documents::withoutGlobalScope('isDeleted')->onlyTrashed()
            ->where('documents.isDeleted', '=', 1)
            ->join('categories', 'documents.categoryId', '=', 'categories.id');

        // Count archived versions
        $verQuery = DocumentVersions::withoutGlobalScope('isDeleted')->onlyTrashed()
            ->where('documentVersions.isDeleted', '=', 1)
            ->join('documents', 'documentVersions.documentId', '=', 'documents.id')
            ->join('categories', 'documents.categoryId', '=', 'categories.id');

        if ($attributes->categoryId) {
            $docQuery = $docQuery->where('categoryId', $attributes->categoryId)
                ->orWhere('categories.parentId', $attributes->categoryId);
            $verQuery = $verQuery->where('documents.categoryId', $attributes->categoryId)
                ->orWhere('categories.parentId', $attributes->categoryId);
        }

        if ($attributes->name) {
            $needle = '%' . $attributes->name . '%';
            $docQuery = $docQuery->where(function ($q) use ($needle) {
                $q->where('documents.name', 'like', $needle)
                    ->orWhere('documents.description', 'like', $needle);
            });
            $verQuery = $verQuery->where(function ($q) use ($needle) {
                $q->where('documentVersions.originalName', 'like', $needle)
                    ->orWhere('documents.name', 'like', $needle);
            });
        }

        if ($attributes->location) {
            $docQuery = $docQuery->where('documents.location', '=', $attributes->location);
            $verQuery = $verQuery->where('documentVersions.location', '=', $attributes->location);
        }

        if ($attributes->metaTags) {
            $metaTags = $attributes->metaTags;
            $docQuery = $docQuery->whereExists(function ($query) use ($metaTags) {
                $query->select(DB::raw(1))
                    ->from('documentMetaDatas')
                    ->whereRaw('documentMetaDatas.documentId = documents.id')
                    ->where('documentMetaDatas.metatag', 'like', '%' . $metaTags . '%');
            });
            $verQuery = $verQuery->whereExists(function ($query) use ($metaTags) {
                $query->select(DB::raw(1))
                    ->from('documentMetaDatas')
                    ->whereRaw('documentMetaDatas.documentId = documents.id')
                    ->where('documentMetaDatas.metatag', 'like', '%' . $metaTags . '%');
            });
        }

        if ($attributes->deletedDateString) {
            $startDate = Carbon::parse($attributes->deletedDateString)->setTimezone('UTC');
            $endDate = Carbon::parse($attributes->deletedDateString)->setTimezone('UTC')->addDays(1)->addSeconds(-1);
            $docQuery = $docQuery->whereBetween('documents.deleted_at', [$startDate, $endDate]);
            $verQuery = $verQuery->whereBetween('documentVersions.deleted_at', [$startDate, $endDate]);
        }

        return $docQuery->count() + $verQuery->count();
    }

    public function restoreDocument($id)
    {
        try {
            $document = Documents::withoutGlobalScope('isDeleted')->onlyTrashed()->findOrFail($id);
            $document->isDeleted = 0;
            $document->deletedBy = null;
            $document->deleted_at = null;
            $document->save();
            return response()->json([]);
        } catch (\Throwable $th) {
            return response()->json([
                'message' => 'Error in saving data.',
            ], 409);
        }
    }

    public function deleteDocument($id)
    {
        try {

            DB::beginTransaction();

            $document = Documents::withoutGlobalScope('isDeleted')->withTrashed()->findOrFail($id);
            $medatDatas = DocumentMetaDatas::where('documentId', $id)->get();
            $comments = DocumentComments::where('documentId', $id)->get();
            $userNotifications = UserNotifications::where('documentId', $id)->get();
            $reminders = Reminders::withoutGlobalScope('isDeleted')->where('documentId', $id)->get();
            $reminderSchedulers = ReminderSchedulers::where('documentId', $id)->get();
            $documentVersions = DocumentVersions::withoutGlobalScope('isDeleted')->where('documentId', $id)->get();
            $userPermissions = DocumentUserPermissions::where('documentId', $id)->get();
            $rolePermissions = DocumentRolePermissions::where('documentId', $id)->get();
            $sendEmail = SendEmails::withoutGlobalScope('isDeleted')->where('documentId', $id)->get();
            $tokens = DocumentTokens::where('documentId', $id)->get();

            foreach ($medatDatas as $medatData) {
                $medatData->forceDelete();
            }
            foreach ($comments as $comment) {
                $comment->forceDelete();
            }

            foreach ($userNotifications as $userNotification) {
                $userNotification->forceDelete();
            }

            foreach ($reminders as $reminder) {
                $reminder->forceDelete();
            }

            foreach ($reminderSchedulers as $reminderScheduler) {
                $reminderScheduler->forceDelete();
            }

            foreach ($documentVersions as $documentVersion) {
                $documentVersion->forceDelete();
            }

            foreach ($userPermissions as $userPermission) {
                $userPermission->forceDelete();
            }

            foreach ($rolePermissions as $rolePermission) {
                $rolePermission->forceDelete();
            }

            foreach ($sendEmail as $sendEmail) {
                $sendEmail->forceDelete();
            }

            foreach ($tokens as $token) {
                $token->forceDelete();
            }

            $path = $document->url;
            $location = $document->location;

            $userId = Auth::parseToken()->getPayload()->get('userId');
            $document->isDeleted = true;
            $document->ispermanentDelete = true;
            $document->deletedBy = $userId;
            $document->deleted_at = Carbon::now();
            $document->save();

            DB::commit();

            try {
                Storage::disk($location)->delete($path);
            } catch (\Throwable $th) {
            }

            foreach ($documentVersions as $documentVersion) {

                $versionUrl = $documentVersion->url;
                $versionLocation = $documentVersion->location;

                try {
                    Storage::disk($versionLocation)->delete($versionUrl);
                } catch (\Throwable $th) {
                }
            }

            return response()->json([]);
        } catch (\Throwable $th) {
            DB::rollBack();
            throw $th;
            return response()->json([
                'message' => $th->getMessage(),
            ], 409);
        }
    }
}
