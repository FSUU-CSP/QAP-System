<?php

namespace App\Repositories\Implementation;

use App\Models\DocumentMetaDatas;
use App\Models\DocumentAuditTrails;
use App\Models\DocumentOperationEnum;
use App\Models\DocumentRolePermissions;
use App\Models\Documents;
use App\Models\DocumentUserPermissions;
use App\Models\DocumentDepartmentPermissions;
use App\Models\Users;
use App\Models\UserNotifications;
use App\Models\UserRoles;
use App\Models\Roles;
use App\Models\UserClaims;
use App\Models\Actions;
use Carbon\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use App\Repositories\Implementation\BaseRepository;
use App\Repositories\Contracts\DocumentRepositoryInterface;
use App\Repositories\Exceptions\RepositoryException;

//use Your Model

/**
 * Class UserRepository.
 */
class DocumentRepository extends BaseRepository implements DocumentRepositoryInterface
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

    public function getDocuments($attributes)
    {
        $userId = Auth::parseToken()->getPayload()->get('userId');
        $userRoles = UserRoles::select('roleId')
            ->where('userId', $userId)
            ->get();
        $roleIds = $userRoles->pluck('roleId')->all();
        $isAdmin = Roles::whereIn('id', $roleIds)
            ->whereIn('name', ['Super Admin', 'Admin'])
            ->exists();
        
        // Determine VIEW_ALL using JWT claims first, then fall back to DB role/user claims.
        // IMPORTANT: Only users WITHOUT a department are considered "global viewers".
        $jwtClaims = [];
        try { $jwtClaims = Auth::parseToken()->getPayload()->get('claims') ?? []; } catch (\Throwable $e) {}
        $claimsArr = is_array($jwtClaims) ? $jwtClaims : [];
        $hasViewAllClaim = in_array('DOCUMENT_SUBMISSIONS_VIEW_ALL', $claimsArr, true)
            || \App\Models\RoleClaims::whereIn('roleId', $roleIds)->where('claimType', 'DOCUMENT_SUBMISSIONS_VIEW_ALL')->exists()
            || DB::table('userClaims')->where('userId', $userId)->where('claimType', 'DOCUMENT_SUBMISSIONS_VIEW_ALL')->exists();
        
        $userDepartmentId = Users::where('id', $userId)->value('departmentId');

        // View-all is only effective for "global viewers" (no department).
        $canViewAllSubmissions = empty($userDepartmentId) && ($hasViewAllClaim || $isAdmin);
        $hasDepartmentViewAll = !empty($userDepartmentId) && $hasViewAllClaim;

        $query = Documents::select([
            'documents.id', 'documents.name', 'documents.url', 'documents.createdDate', 'documents.description', 'documents.location',
            'categories.id as categoryId', 'categories.name as categoryName',
            DB::raw("CONCAT(users.firstName,' ', users.lastName) as createdByName"),
    
        ])
            ->selectRaw('(
                SELECT COUNT(*) FROM userNotifications un
                WHERE un.documentId = documents.id
                  AND un.userId = ?
                  AND un.isRead = 0
                  AND un.message LIKE ?
                  AND (
                      EXISTS (SELECT 1 FROM documents dd WHERE dd.id = documents.id AND dd.createdBy = ?)
                      OR EXISTS (SELECT 1 FROM documentVersions dv WHERE dv.documentId = documents.id AND dv.createdBy = ?)
                  )
            ) as unreadComments', [$userId, '%comment%', $userId, $userId])
            ->join('categories', 'documents.categoryId', '=', 'categories.id')
            ->join('users', 'documents.createdBy', '=', 'users.id');
        
        if (!$canViewAllSubmissions) {
            $query->where(function ($query) use ($userId, $userRoles, $userDepartmentId) {
                $query->whereExists(function ($query) use ($userId) {
                    $query->select(DB::raw(1))
                        ->from('documentUserPermissions')
                        ->whereRaw('documentUserPermissions.documentId = documents.id')
                        ->where('documentUserPermissions.userId', '=', $userId)
                        ->where(function ($query) {
                            $query->where('documentUserPermissions.isTimeBound', '=', '0')
                                ->orWhere(function ($query) {
                                    $date = date('Y-m-d');
                                    $startDate = Carbon::createFromFormat('Y-m-d', $date)->startOfDay();
                                    $endDate = Carbon::createFromFormat('Y-m-d', $date)->endOfDay();
                                    $query->where('documentUserPermissions.isTimeBound', '=', '1')
                                        ->whereDate('documentUserPermissions.startDate', '<=', $startDate)
                                        ->whereDate('documentUserPermissions.endDate', '>=', $endDate);
                                });
                        });
                })->orWhere(function ($orQuery) use ($userRoles, $userDepartmentId) {
                    $orQuery->whereExists(function ($query) use ($userRoles) {
                        $query->select(DB::raw(1))
                            ->from('documentRolePermissions')
                            ->whereRaw('documentRolePermissions.documentId = documents.id')
                            ->whereIn('documentRolePermissions.roleId', $userRoles)
                            ->where(function ($query) {
                                $query->where('documentRolePermissions.isTimeBound', '=', '0')
                                    ->orWhere(function ($query) {
                                        $date = date('Y-m-d');
                                        $startDate = Carbon::createFromFormat('Y-m-d', $date)->startOfDay();
                                        $endDate = Carbon::createFromFormat('Y-m-d', $date)->endOfDay();
                                        $query->where('documentRolePermissions.isTimeBound', '=', '1')
                                            ->whereDate('documentRolePermissions.startDate', '<=', $startDate)
                                            ->whereDate('documentRolePermissions.endDate', '>=', $endDate);
                                    });
                            });
                    })
                    ->where(function ($deptGate) use ($userDepartmentId) {
                        $deptGate->whereNotExists(function ($sub) {
                            $sub->select(DB::raw(1))
                                ->from('documentDepartmentPermissions')
                                ->whereRaw('documentDepartmentPermissions.documentId = documents.id');
                        })->orWhereExists(function ($sub) use ($userDepartmentId) {
                            $sub->select(DB::raw(1))
                                ->from('documentDepartmentPermissions')
                                ->whereRaw('documentDepartmentPermissions.documentId = documents.id')
                                ->where('documentDepartmentPermissions.departmentId', '=', $userDepartmentId);
                        });
                    });
                })
          
                ->orWhere(function ($deptOnly) use ($userDepartmentId) {
                    $deptOnly->whereExists(function ($query) use ($userDepartmentId) {
                        $query->select(DB::raw(1))
                            ->from('documentDepartmentPermissions')
                            ->whereRaw('documentDepartmentPermissions.documentId = documents.id')
                            ->where('documentDepartmentPermissions.departmentId', '=', $userDepartmentId)
                            ->where(function ($q) {
                                $q->where('documentDepartmentPermissions.isTimeBound', '=', '0')
                                    ->orWhere(function ($qq) {
                                        $date = date('Y-m-d');
                                        $startDate = Carbon::createFromFormat('Y-m-d', $date)->startOfDay();
                                        $endDate = Carbon::createFromFormat('Y-m-d', $date)->endOfDay();
                                        $qq->where('documentDepartmentPermissions.isTimeBound', '=', '1')
                                            ->whereDate('documentDepartmentPermissions.startDate', '<=', $startDate)
                                            ->whereDate('documentDepartmentPermissions.endDate', '>=', $endDate);
                                    });
                            });
                    });
                });
            });
        }

   
        if ($canViewAllSubmissions) {
            // Global viewer; if a department filter is provided, limit counts to that department
            if (!empty($attributes->departmentId)) {
                $deptIdForCount = $attributes->departmentId;
                $query->selectRaw('(SELECT COUNT(*) FROM documentVersions dv 
                    JOIN users u ON dv.createdBy = u.id 
                    WHERE dv.documentId = documents.id AND u.departmentId = ?) as documentsSubmitted', [$deptIdForCount]);
            } else {
                $query->selectRaw('(SELECT COUNT(*) FROM documentVersions dv WHERE dv.documentId = documents.id) as documentsSubmitted');
            }
        } elseif ($hasDepartmentViewAll || ($isAdmin && $userDepartmentId)) {
         
            $query->selectRaw('(SELECT COUNT(*) FROM documentVersions dv 
                JOIN users u ON dv.createdBy = u.id 
                WHERE dv.documentId = documents.id AND u.departmentId = ?) as documentsSubmitted', [$userDepartmentId]);
        } elseif ($isAdmin && !$userDepartmentId) {
           
            $query->selectRaw('0 as documentsSubmitted');
        } else {
      
            $query->selectRaw('(SELECT COUNT(*) FROM documentVersions dv WHERE dv.documentId = documents.id AND dv.createdBy = ?) as documentsSubmitted', [$userId]);
        }

        $orderByArray =  explode(' ', $attributes->orderBy);
        $orderBy = $orderByArray[0];
        $direction = $orderByArray[1] ?? 'asc';

        if ($orderBy == 'categoryName') {
            $query = $query->orderBy('categories.name', $direction);
        } else if ($orderBy == 'name') {
            $query = $query->orderBy('documents.name', $direction);
        } else if ($orderBy == 'createdDate') {
            $query = $query->orderBy('documents.createdDate', $direction);
        } else if ($orderBy == 'createdBy') {
            $query = $query->orderBy('users.firstName', $direction);
        } else if ($orderBy == 'location') {
            $query = $query->orderBy('documents.location', $direction);
        }

        if ($attributes->categoryId) {
            $catId = $attributes->categoryId;
          
            $query = $query->where(function ($q) use ($catId) {
                $q->where('categoryId', $catId)
                  ->orWhere('categories.parentId', $catId);
            });
        }

   
        if (!$canViewAllSubmissions && !$userDepartmentId) {
          
            $query->whereRaw('1 = 0');
        }
        
    
        // Apply department filter when provided (both for global viewer and scoped users)
        if (!empty($attributes->departmentId)) {
            $deptId = $attributes->departmentId;
            $query = $query->where(function ($q) use ($deptId) {
                $q->where('users.departmentId', '=', $deptId)
                  ->orWhereExists(function ($sub) use ($deptId) {
                      $sub->select(DB::raw(1))
                          ->from('documentVersions')
                          ->join('users as dv_users', 'documentVersions.createdBy', '=', 'dv_users.id')
                          ->whereRaw('documentVersions.documentId = documents.id')
                          ->where('dv_users.departmentId', '=', $deptId);
                  });
            });
        }

        if ($attributes->name) {
            $needle = '%' . $attributes->name . '%';
            $query = $query->where(function ($q) use ($needle) {
                $q->where('documents.name', 'like', $needle)
                  ->orWhere('documents.description', 'like', $needle);
            });
        }

        if ($attributes->location) {
            $query = $query->where('documents.location', '=',  $attributes->location);
        }

        if ($attributes->metaTags) {
            $metaTags = $attributes->metaTags;
            $query = $query->whereExists(function ($query) use ($metaTags) {
                $query->select(DB::raw(1))
                    ->from('documentMetaDatas')
                    ->whereRaw('documentMetaDatas.documentId = documents.id')
                    ->where('documentMetaDatas.metatag', 'like', '%' . $metaTags . '%');
            });
        }

        if ($attributes->createDateString) {

            $startDate = Carbon::parse($attributes->createDateString)->setTimezone('UTC');
            $endDate = Carbon::parse($attributes->createDateString)->setTimezone('UTC')->addDays(1)->addSeconds(-1);

            $query = $query->whereBetween('documents.createdDate', [$startDate, $endDate]);
        }

        // Certificate date filtering (derived from documentVersions fields/extraData)
        if (!empty($attributes->certificateFrom) || !empty($attributes->certificateTo)) {
            $from = !empty($attributes->certificateFrom) ? Carbon::parse($attributes->certificateFrom)->year : null;
            $to = !empty($attributes->certificateTo) ? Carbon::parse($attributes->certificateTo)->year : $from;
            if ($from && !$to) { $to = $from; }
            if ($from || $to) {
                $from = $from ?: $to;
                $to = $to ?: $from;
                $fields = [
                    'eventDates','creInclusiveDates','peDates','ocYearDate','ciOnInclusiveDates','ciOffInclusiveDates','resVenueDate'
                ];
                $query = $query->whereExists(function ($sub) use ($from, $to, $fields) {
                    $sub->select(DB::raw(1))
                        ->from('documentVersions')
                        ->whereRaw('documentVersions.documentId = documents.id')
                        ->where(function ($q2) use ($from, $to, $fields) {
                            // Start group with false, then OR real matches to avoid accidental TRUE
                            $q2->whereRaw('1 = 0');
                            for ($y = $from; $y <= $to; $y++) {
                                foreach ($fields as $f) {
                                    $q2->orWhere("documentVersions.$f", 'like', '%' . $y . '%');
                                }
                                // JSON extra data search for any value containing the year
                                $q2->orWhereRaw("JSON_SEARCH(documentVersions.extraData, 'one', ?) is not null", ['%' . $y . '%']);
                            }
                        });
                });
            }
        }

        $results = $query->skip($attributes->skip)->take($attributes->pageSize)->get();

        return $results;
    }

    public function getDocumentsCount($attributes)
    {
        $userId = Auth::parseToken()->getPayload()->get('userId');
        $userRoles = UserRoles::select('roleId')
            ->where('userId', $userId)
            ->get();
        $roleIds = $userRoles->pluck('roleId')->all();
        $isAdmin = Roles::whereIn('id', $roleIds)
            ->whereIn('name', ['Super Admin', 'Admin'])
            ->exists();
        
        // Determine VIEW_ALL using JWT claims first, then fall back to DB role/user claims
        $jwtClaims = [];
        try { $jwtClaims = Auth::parseToken()->getPayload()->get('claims') ?? []; } catch (\Throwable $e) {}
        $claimsArr = is_array($jwtClaims) ? $jwtClaims : [];
        $hasViewAllClaim = in_array('DOCUMENT_SUBMISSIONS_VIEW_ALL', $claimsArr, true)
            || \App\Models\RoleClaims::whereIn('roleId', $roleIds)->where('claimType', 'DOCUMENT_SUBMISSIONS_VIEW_ALL')->exists()
            || DB::table('userClaims')->where('userId', $userId)->where('claimType', 'DOCUMENT_SUBMISSIONS_VIEW_ALL')->exists();
        
        $userDepartmentId = Users::where('id', $userId)->value('departmentId');

        $query = Documents::query()
            ->join('categories', 'documents.categoryId', '=', 'categories.id')
            ->join('users', 'documents.createdBy', '=', 'users.id');
        
       
        // Only no-department users with the claim (or admins w/o department) are global viewers.
        $canViewAllSubmissions = empty($userDepartmentId) && ($hasViewAllClaim || $isAdmin);
        if (!$canViewAllSubmissions) {
            $query->where(function ($query) use ($userId, $userRoles, $userDepartmentId) {
                $query->whereExists(function ($query) use ($userId) {
                    $query->select(DB::raw(1))
                        ->from('documentUserPermissions')
                        ->whereRaw('documentUserPermissions.documentId = documents.id')
                        ->where('documentUserPermissions.userId', '=', $userId)
                        ->where(function ($query) {
                            $query->where('documentUserPermissions.isTimeBound', '=', '0')
                                ->orWhere(function ($query) {
                                    $date = date('Y-m-d');
                                    $startDate = Carbon::createFromFormat('Y-m-d', $date)->startOfDay();
                                    $endDate = Carbon::createFromFormat('Y-m-d', $date)->endOfDay();
                                    $query->where('documentUserPermissions.isTimeBound', '=', '1')
                                        ->whereDate('documentUserPermissions.startDate', '<=', $startDate)
                                        ->whereDate('documentUserPermissions.endDate', '>=', $endDate);
                                });
                        });
                })->orWhere(function ($orQuery) use ($userRoles, $userDepartmentId) {
                    $orQuery->whereExists(function ($query) use ($userRoles) {
                        $query->select(DB::raw(1))
                            ->from('documentRolePermissions')
                            ->whereRaw('documentRolePermissions.documentId = documents.id')
                            ->whereIn('documentRolePermissions.roleId', $userRoles)
                            ->where(function ($query) {
                                $query->where('documentRolePermissions.isTimeBound', '=', '0')
                                    ->orWhere(function ($query) {
                                        $date = date('Y-m-d');
                                        $startDate = Carbon::createFromFormat('Y-m-d', $date)->startOfDay();
                                        $endDate = Carbon::createFromFormat('Y-m-d', $date)->endOfDay();
                                        $query->where('documentRolePermissions.isTimeBound', '=', '1')
                                            ->whereDate('documentRolePermissions.startDate', '<=', $startDate)
                                            ->whereDate('documentRolePermissions.endDate', '>=', $endDate);
                                    });
                            });
                    })
                    ->where(function ($deptGate) use ($userDepartmentId) {
                        $deptGate->whereNotExists(function ($sub) {
                            $sub->select(DB::raw(1))
                                ->from('documentDepartmentPermissions')
                                ->whereRaw('documentDepartmentPermissions.documentId = documents.id');
                        })->orWhereExists(function ($sub) use ($userDepartmentId) {
                            $sub->select(DB::raw(1))
                                ->from('documentDepartmentPermissions')
                                ->whereRaw('documentDepartmentPermissions.documentId = documents.id')
                                ->where('documentDepartmentPermissions.departmentId', '=', $userDepartmentId);
                        });
                    });
                })
                ->orWhere(function ($deptOnly) use ($userDepartmentId) {
                    $deptOnly->whereExists(function ($query) use ($userDepartmentId) {
                        $query->select(DB::raw(1))
                            ->from('documentDepartmentPermissions')
                            ->whereRaw('documentDepartmentPermissions.documentId = documents.id')
                            ->where('documentDepartmentPermissions.departmentId', '=', $userDepartmentId)
                            ->where(function ($q) {
                                $q->where('documentDepartmentPermissions.isTimeBound', '=', '0')
                                    ->orWhere(function ($qq) {
                                        $date = date('Y-m-d');
                                        $startDate = Carbon::createFromFormat('Y-m-d', $date)->startOfDay();
                                        $endDate = Carbon::createFromFormat('Y-m-d', $date)->endOfDay();
                                        $qq->where('documentDepartmentPermissions.isTimeBound', '=', '1')
                                            ->whereDate('documentDepartmentPermissions.startDate', '<=', $startDate)
                                            ->whereDate('documentDepartmentPermissions.endDate', '>=', $endDate);
                                    });
                            });
                    });
                });
            });
        }

        if ($attributes->categoryId) {
            $query = $query->where('categoryId', $attributes->categoryId)
                ->orWhere('categories.parentId', $attributes->categoryId);
        }

       
        if (!$canViewAllSubmissions && !$userDepartmentId) {
            $query->whereRaw('1 = 0'); // Return no results
        }

        // Apply department filter when provided (both for global viewer and scoped users)
        if (!empty($attributes->departmentId)) {
            $deptId = $attributes->departmentId;
            $query = $query->where(function ($q) use ($deptId) {
                $q->where('users.departmentId', '=', $deptId)
                  ->orWhereExists(function ($sub) use ($deptId) {
                      $sub->select(DB::raw(1))
                          ->from('documentVersions')
                          ->join('users as dv_users', 'documentVersions.createdBy', '=', 'dv_users.id')
                          ->whereRaw('documentVersions.documentId = documents.id')
                          ->where('dv_users.departmentId', '=', $deptId);
                  });
            });
        }

        if ($attributes->name) {
            $query = $query->where('documents.name', 'like', '%' . $attributes->name . '%')
                ->orWhere('documents.description',  'like', '%' . $attributes->name . '%');
        }

        if ($attributes->location) {
            $query = $query->where('documents.location', '=',  $attributes->location);
        }

        if ($attributes->metaTags) {
            $metaTags = $attributes->metaTags;
            $query = $query->whereExists(function ($query) use ($metaTags) {
                $query->select(DB::raw(1))
                    ->from('documentMetaDatas')
                    ->whereRaw('documentMetaDatas.documentId = documents.id')
                    ->where('documentMetaDatas.metatag', 'like', '%' . $metaTags . '%');
            });
        }

        if ($attributes->createDateString) {

            $startDate = Carbon::parse($attributes->createDateString)->setTimezone('UTC');
            $endDate = Carbon::parse($attributes->createDateString)->setTimezone('UTC')->addDays(1)->addSeconds(-1);

            $query = $query->whereBetween('documents.createdDate', [$startDate, $endDate]);
        }

        // Certificate date count filter mirror
        if (!empty($attributes->certificateFrom) || !empty($attributes->certificateTo)) {
            $from = !empty($attributes->certificateFrom) ? Carbon::parse($attributes->certificateFrom)->year : null;
            $to = !empty($attributes->certificateTo) ? Carbon::parse($attributes->certificateTo)->year : $from;
            if ($from && !$to) { $to = $from; }
            if ($from || $to) {
                $from = $from ?: $to;
                $to = $to ?: $from;
                $fields = [
                    'eventDates','creInclusiveDates','peDates','ocYearDate','ciOnInclusiveDates','ciOffInclusiveDates','resVenueDate'
                ];
                $query = $query->whereExists(function ($sub) use ($from, $to, $fields) {
                    $sub->select(DB::raw(1))
                        ->from('documentVersions')
                        ->whereRaw('documentVersions.documentId = documents.id')
                        ->where(function ($q2) use ($from, $to, $fields) {
                            $q2->whereRaw('1 = 0');
                            for ($y = $from; $y <= $to; $y++) {
                                foreach ($fields as $f) {
                                    $q2->orWhere("documentVersions.$f", 'like', '%' . $y . '%');
                                }
                                $q2->orWhereRaw("JSON_SEARCH(documentVersions.extraData, 'one', ?) is not null", ['%' . $y . '%']);
                            }
                        });
                });
            }
        }

        $count = $query->count();
        return $count;
    }


    public function saveDocument($request, $path)
    {
        try {
            DB::beginTransaction();
            $model = $this->model->newInstance($request);
            $model->url = $path;
            $model->categoryId = $request->categoryId;
            $model->name = $request->name;
            $model->location = $request->location;
            $model->description = $request->description;
            $metaDatas = $request->documentMetaDatas;
            $model->save();
            $this->resetModel();
            $result = $this->parseResult($model);

            foreach (json_decode($metaDatas) as $metaTag) {
                DocumentMetaDatas::create(array(
                    'documentId' =>   $result->id,
                    'metatag' =>  $metaTag->metatag,
                ));
            }

            $documentRolePermissions = json_decode($request->documentRolePermissions);
            $rolePermissionsArray = array();
            foreach ($documentRolePermissions as $docuemntrole) {
                $startDate = '';
                $endDate = '';
                if ($docuemntrole->isTimeBound) {
                    $startdate1 = date('Y-m-d', strtotime(str_replace('/', '-', $docuemntrole->startDate)));
                    $enddate1 = date('Y-m-d', strtotime(str_replace('/', '-', $docuemntrole->endDate)));
                    $startDate = Carbon::createFromFormat('Y-m-d', $startdate1)->startOfDay();
                    $endDate = Carbon::createFromFormat('Y-m-d', $enddate1)->endOfDay();
                }

                DocumentRolePermissions::create([
                    'documentId' => $result->id,
                    'endDate' => $endDate  ?? '',
                    'isAllowDownload' => $docuemntrole->isAllowDownload,
                    'isTimeBound' => $docuemntrole->isTimeBound,
                    'roleId' => $docuemntrole->roleId,
                    'startDate' => $startDate ?? ''
                ]);

                DocumentAuditTrails::create([
                    'documentId' => $result->id,
                    'createdDate' =>  Carbon::now(),
                    'operationName' => DocumentOperationEnum::Add_Permission->value,
                    'assignToRoleId' => $docuemntrole->roleId
                ]);

                $userIds = UserRoles::select('userId')
                    ->where('roleId', $docuemntrole->roleId)
                    ->get();

                foreach ($userIds as $userIdObject) {
                    array_push($rolePermissionsArray, [
                        'documentId' => $result->id,
                        'userId' => $userIdObject->userId
                    ]);
                }
            }

            
            $documentDepartmentPermissions = json_decode($request->documentDepartmentPermissions ?? '[]');
            foreach ($documentDepartmentPermissions as $deptPerm) {
                $startDate = '';
                $endDate = '';
                if (!empty($deptPerm->isTimeBound) && $deptPerm->isTimeBound) {
                    $startdate1 = date('Y-m-d', strtotime(str_replace('/', '-', $deptPerm->startDate)));
                    $enddate1 = date('Y-m-d', strtotime(str_replace('/', '-', $deptPerm->endDate)));
                    $startDate = Carbon::createFromFormat('Y-m-d', $startdate1)->startOfDay();
                    $endDate = Carbon::createFromFormat('Y-m-d', $enddate1)->endOfDay();
                }

                DocumentDepartmentPermissions::create([
                    'documentId' => $result->id,
                    'departmentId' => $deptPerm->departmentId,
                    'endDate' => $endDate  ?? '',
                    'isAllowDownload' => $deptPerm->isAllowDownload ?? false,
                    'isTimeBound' => $deptPerm->isTimeBound ?? false,
                    'startDate' => $startDate ?? ''
                ]);
            }

            $documentUserPermissions = json_decode($request->documentUserPermissions);
            foreach ($documentUserPermissions as $docuemntUser) {
                $startDate = '';
                $endDate = '';
                if ($docuemntUser->isTimeBound) {
                    $startdate1 = date('Y-m-d', strtotime(str_replace('/', '-', $docuemntUser->startDate)));
                    $enddate1 = date('Y-m-d', strtotime(str_replace('/', '-', $docuemntUser->endDate)));
                    $startDate = Carbon::createFromFormat('Y-m-d', $startdate1)->startOfDay();
                    $endDate = Carbon::createFromFormat('Y-m-d', $enddate1)->endOfDay();
                }

                DocumentUserPermissions::create([
                    'documentId' => $result->id,
                    'endDate' => $endDate  ?? '',
                    'isAllowDownload' => $docuemntUser->isAllowDownload,
                    'isTimeBound' => $docuemntUser->isTimeBound,
                    'userId' => $docuemntUser->userId,
                    'startDate' => $startDate ?? ''
                ]);

                DocumentAuditTrails::create([
                    'documentId' => $result->id,
                    'createdDate' =>  Carbon::now(),
                    'operationName' => DocumentOperationEnum::Add_Permission->value,
                    'assignToUserId' => $docuemntUser->userId
                ]);


                array_push($rolePermissionsArray, [
                    'documentId' => $result->id,
                    'userId' => $docuemntUser->userId
                ]);
            }


            $rolePermissions = array_unique($rolePermissionsArray, SORT_REGULAR);
            foreach ($rolePermissions as $rolePermission) {
                UserNotifications::create([
                    'documentId' => $result->id,
                    'userId' => $rolePermission['userId']
                ]);

            
                $this->upsertDashboardClaimForUser($rolePermission['userId']);
            }

         
            try {
                $uniqueUserIds = array_values(array_unique(array_map(function ($p) { return $p['userId']; }, $rolePermissions)));
                if (count($uniqueUserIds) > 0) {
                    $recipients = Users::whereIn('id', $uniqueUserIds)
                        ->where('isDeleted', 0)
                        ->pluck('email', 'id')
                        ->toArray();

                    $emailRepo = app('App\\Repositories\\Contracts\\EmailRepositoryInterface');
                    $subject = 'New Document Assigned: ' . ($model->name ?? 'Document');
                    $appUrl = config('app.url');
                    $message = 'You have been granted access to the document: <strong>' . e($model->name) . "</strong>.<br/><br/>"
                        . 'Description: ' . e($model->description ?? '-') . '<br/>'
                        . 'Please log in to the Documentation Control System to view the file.'
                        . ($appUrl ? ('<br/><a href="' . e($appUrl) . '">Open Application</a>') : '');

                    foreach ($recipients as $email) {
                        if (!$email) { continue; }
                        try {
                            $emailRepo->sendEmail([
                                'to_address' => $email,
                                'subject' => $subject,
                                'message' => $message,
                                'path' => null,
                                'location' => null,
                                'doc_url' => null,
                                'file_name' => null,
                            ]);
                        } catch (\Throwable $t) {
                            \Log::error('Failed sending assignment email', ['email' => $email, 'error' => $t->getMessage()]);
                        }
                    }
                }
            } catch (\Throwable $t) {
            
                \Log::error('Assignment email dispatch error', ['error' => $t->getMessage()]);
            }

            $userId = Auth::parseToken()->getPayload()->get('userId');

            $array = array_filter($documentUserPermissions, function ($item) use ($userId) {
                return $item->userId == $userId;
            });

            if (count($array) == 0) {
                DocumentUserPermissions::create(array(
                    'documentId' =>   $result->id,
                    'userId' =>  $userId,
                    'isAllowDownload' => true
                ));
            }
            DB::commit();
            return response()->json((string)$result->id);
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json([
                'message' => 'Error in saving data.',
            ], 409);
        }
    }


    private function upsertDashboardClaimForUser($userId)
    {
        try {
            $existing = UserClaims::where('userId', $userId)
                ->where('claimType', 'DASHBOARD_VIEW_DASHBOARD')
                ->first();
            if ($existing) {
                return;
            }

           
            $actionId = Actions::where('code', 'DASHBOARD_VIEW_DASHBOARD')->value('id');
            if (!$actionId) {
                return; 
            }

            UserClaims::create([
                'userId' => $userId,
                'actionId' => $actionId,
                'claimType' => 'DASHBOARD_VIEW_DASHBOARD',
            ]);
        } catch (\Throwable $t) {
          
        }
    }

    public function updateDocument($request, $id)
    {
        try {
            DB::beginTransaction();
            $model = $this->model->find($id);

            $model->name = $request->name;
            $model->description = $request->description;
            $model->categoryId = $request->categoryId;
            $metaDatas = $request->documentMetaDatas;
            $model->save();
            $this->resetModel();
            $result = $this->parseResult($model);

            $documentMetadatas = DocumentMetaDatas::where('documentId', '=', $id)->get('id');
            DocumentMetaDatas::destroy($documentMetadatas);

            foreach ($metaDatas as $metaTag) {
                DocumentMetaDatas::create(array(
                    'documentId' =>  $id,
                    'metatag' =>  $metaTag['metatag'],
                ));
            }

            DB::commit();
            return $result;;
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json([
                'message' => 'Error in saving data.',
            ], 409);
        }
    }

    public function assignedDocuments($attributes)
    {
        $userId = Auth::parseToken()->getPayload()->get('userId');
        $userRoles = UserRoles::select('roleId')
            ->where('userId', $userId)
            ->get();
        $roleIds = $userRoles->pluck('roleId')->all();
        $isAdmin = Roles::whereIn('id', $roleIds)
            ->whereIn('name', ['Super Admin', 'Admin'])
            ->exists();
        
        // Global viewer (no department) only: compute hasViewAllClaim from JWT/DB, then gate by empty department.
        $jwtClaims = [];
        try { $jwtClaims = Auth::parseToken()->getPayload()->get('claims') ?? []; } catch (\Throwable $e) {}
        $claimsArr = is_array($jwtClaims) ? $jwtClaims : [];
        $hasViewAllClaim = in_array('DOCUMENT_SUBMISSIONS_VIEW_ALL', $claimsArr, true)
            || \App\Models\RoleClaims::whereIn('roleId', $roleIds)->where('claimType', 'DOCUMENT_SUBMISSIONS_VIEW_ALL')->exists()
            || DB::table('userClaims')->where('userId', $userId)->where('claimType', 'DOCUMENT_SUBMISSIONS_VIEW_ALL')->exists();
        $userDepartmentId = Users::where('id', $userId)->value('departmentId');
        $canViewAllSubmissions = empty($userDepartmentId) && ($hasViewAllClaim || $isAdmin);
        $hasDepartmentViewAll = !empty($userDepartmentId) && $hasViewAllClaim;
        $query = Documents::select([
            'documents.id', 'documents.name', 'documents.url', 'documents.createdDate', 'documents.description',
            'categories.id as categoryId', 'categories.name as categoryName', 'documents.location',
            DB::raw("CONCAT(users.firstName,' ', users.lastName) as createdByName"),
            DB::raw("(SELECT max(documentUserPermissions.endDate) FROM documentUserPermissions
                     WHERE documentUserPermissions.documentId = documents.id and documentUserPermissions.isTimeBound =1
                     GROUP BY documentUserPermissions.documentId) as maxUserPermissionEndDate"),
            DB::raw("(SELECT max(documentRolePermissions.endDate) FROM documentRolePermissions
                     WHERE documentRolePermissions.documentId = documents.id and documentRolePermissions.isTimeBound =1
                     GROUP BY documentRolePermissions.documentId) as maxRolePermissionEndDate"),
       
        ])
            ->selectRaw('(
                SELECT COUNT(*) FROM userNotifications un
                WHERE un.documentId = documents.id
                  AND un.userId = ?
                  AND un.isRead = 0
                  AND un.message LIKE ?
                  AND (
                      EXISTS (SELECT 1 FROM documents dd WHERE dd.id = documents.id AND dd.createdBy = ?)
                      OR EXISTS (SELECT 1 FROM documentVersions dv WHERE dv.documentId = documents.id AND dv.createdBy = ?)
                  )
            ) as unreadComments', [$userId, '%comment%', $userId, $userId])
            ->join('categories', 'documents.categoryId', '=', 'categories.id')
            ->join('users', 'documents.createdBy', '=', 'users.id');
        
    
        if (!$canViewAllSubmissions) {
            $query->where(function ($query) use ($userId, $userRoles, $userDepartmentId) {
                $query->whereExists(function ($query) use ($userId) {
                    $query->select(DB::raw(1))
                        ->from('documentUserPermissions')
                        ->whereRaw('documentUserPermissions.documentId = documents.id')
                        ->where('documentUserPermissions.userId', '=', $userId)
                        ->where(function ($query) {
                            $query->where('documentUserPermissions.isTimeBound', '=', '0')
                                ->orWhere(function ($query) {
                                    $date = date('Y-m-d');
                                    $startDate = Carbon::createFromFormat('Y-m-d', $date)->startOfDay();
                                    $endDate = Carbon::createFromFormat('Y-m-d', $date)->endOfDay();
                                    $query->where('documentUserPermissions.isTimeBound', '=', '1')
                                        ->whereDate('documentUserPermissions.startDate', '<=', $startDate)
                                        ->whereDate('documentUserPermissions.endDate', '>=', $endDate);
                                });
                        });
                })->orWhere(function ($orQuery) use ($userRoles, $userDepartmentId) {
                    $orQuery->whereExists(function ($query) use ($userRoles) {
                        $query->select(DB::raw(1))
                            ->from('documentRolePermissions')
                            ->whereRaw('documentRolePermissions.documentId = documents.id')
                            ->whereIn('documentRolePermissions.roleId', $userRoles)
                            ->where(function ($query) {
                                $query->where('documentRolePermissions.isTimeBound', '=', '0')
                                    ->orWhere(function ($query) {
                                        $date = date('Y-m-d');
                                        $startDate = Carbon::createFromFormat('Y-m-d', $date)->startOfDay();
                                        $endDate = Carbon::createFromFormat('Y-m-d', $date)->endOfDay();
                                        $query->where('documentRolePermissions.isTimeBound', '=', '1')
                                            ->whereDate('documentRolePermissions.startDate', '<=', $startDate)
                                            ->whereDate('documentRolePermissions.endDate', '>=', $endDate);
                                    });
                            });
                    })
                    ->where(function ($deptGate) use ($userDepartmentId) {
                        $deptGate->whereNotExists(function ($sub) {
                            $sub->select(DB::raw(1))
                                ->from('documentDepartmentPermissions')
                                ->whereRaw('documentDepartmentPermissions.documentId = documents.id');
                        })->orWhereExists(function ($sub) use ($userDepartmentId) {
                            $sub->select(DB::raw(1))
                                ->from('documentDepartmentPermissions')
                                ->whereRaw('documentDepartmentPermissions.documentId = documents.id')
                                ->where('documentDepartmentPermissions.departmentId', '=', $userDepartmentId);
                        });
                    });
                })
                ->orWhere(function ($deptOnly) use ($userDepartmentId) {
                    $deptOnly->whereExists(function ($query) use ($userDepartmentId) {
                        $query->select(DB::raw(1))
                            ->from('documentDepartmentPermissions')
                            ->whereRaw('documentDepartmentPermissions.documentId = documents.id')
                            ->where('documentDepartmentPermissions.departmentId', '=', $userDepartmentId)
                            ->where(function ($q) {
                                $q->where('documentDepartmentPermissions.isTimeBound', '=', '0')
                                    ->orWhere(function ($qq) {
                                        $date = date('Y-m-d');
                                        $startDate = Carbon::createFromFormat('Y-m-d', $date)->startOfDay();
                                        $endDate = Carbon::createFromFormat('Y-m-d', $date)->endOfDay();
                                        $qq->where('documentDepartmentPermissions.isTimeBound', '=', '1')
                                            ->whereDate('documentDepartmentPermissions.startDate', '<=', $startDate)
                                            ->whereDate('documentDepartmentPermissions.endDate', '>=', $endDate);
                                    });
                            });
                    });
                });
            });
        }

       
        if ($canViewAllSubmissions) {
    
            $query->selectRaw('(SELECT COUNT(*) FROM documentVersions dv WHERE dv.documentId = documents.id) as documentsSubmitted');
        } elseif ($hasDepartmentViewAll || ($isAdmin && $userDepartmentId)) {
        
            $query->selectRaw('(SELECT COUNT(*) FROM documentVersions dv 
                JOIN users u ON dv.createdBy = u.id 
                WHERE dv.documentId = documents.id AND u.departmentId = ?) as documentsSubmitted', [$userDepartmentId]);
        } elseif ($isAdmin && !$userDepartmentId) {
    
            $query->selectRaw('0 as documentsSubmitted');
        } else {
          
            $query->selectRaw('(SELECT COUNT(*) FROM documentVersions dv WHERE dv.documentId = documents.id AND dv.createdBy = ?) as documentsSubmitted', [$userId]);
        }

        $orderByArray =  explode(' ', $attributes->orderBy);
        $orderBy = $orderByArray[0];
        $direction = $orderByArray[1] ?? 'asc';

        if ($orderBy == 'categoryName') {
            $query = $query->orderBy('categories.name', $direction);
        } else if ($orderBy == 'name') {
            $query = $query->orderBy('documents.name', $direction);
        } else if ($orderBy == 'createdDate') {
            $query = $query->orderBy('documents.createdDate', $direction);
        } else if ($orderBy == 'createdBy') {
            $query = $query->orderBy('users.firstName', $direction);
        } else if ($orderBy == 'location') {
            $query = $query->orderBy('documents.location', $direction);
        }

  
        if (!$canViewAllSubmissions && !$userDepartmentId) {
            $query->whereRaw('1 = 0'); 
        }

        if ($attributes->categoryId) {
            $query = $query->where('categoryId', $attributes->categoryId)
                ->orWhere('categories.parentId', $attributes->categoryId);
        }

        if ($attributes->location) {
            $query = $query->where('documents.location', '=',  $attributes->location);
        }

        if ($attributes->name) {
            $query = $query->where('documents.name', 'like', '%' . $attributes->name . '%')
                ->orWhere('documents.description',  'like', '%' . $attributes->name . '%');
        }

        if ($attributes->metaTags) {
            $metaTags = $attributes->metaTags;
            $query = $query->whereExists(function ($query) use ($metaTags) {
                $query->select(DB::raw(1))
                    ->from('documentMetaDatas')
                    ->whereRaw('documentMetaDatas.documentId = documents.id')
                    ->where('documentMetaDatas.metatag', 'like', '%' . $metaTags . '%');
            });
        }

        $results = $query->skip($attributes->skip)->take($attributes->pageSize)->get();

        return $results;
    }

    public function assignedDocumentsCount($attributes)
    {
        $userId = Auth::parseToken()->getPayload()->get('userId');
        $userRoles = UserRoles::select('roleId')
            ->where('userId', $userId)
            ->get();
        $query = Documents::query()
            ->join('categories', 'documents.categoryId', '=', 'categories.id')
            ->join('users', 'documents.createdBy', '=', 'users.id')
            ->where(function ($query) use ($userId, $userRoles) {
                $query->whereExists(function ($query) use ($userId) {
                    $query->select(DB::raw(1))
                        ->from('documentUserPermissions')
                        ->whereRaw('documentUserPermissions.documentId = documents.id')
                        ->where('documentUserPermissions.userId', '=', $userId)
                        ->where(function ($query) {
                            $query->where('documentUserPermissions.isTimeBound', '=', '0')
                                ->orWhere(function ($query) {
                                    $date = date('Y-m-d');
                                    $startDate = Carbon::createFromFormat('Y-m-d', $date)->startOfDay();
                                    $endDate = Carbon::createFromFormat('Y-m-d', $date)->endOfDay();
                                    $query->where('documentUserPermissions.isTimeBound', '=', '1')
                                        ->whereDate('documentUserPermissions.startDate', '<=', $startDate)
                                        ->whereDate('documentUserPermissions.endDate', '>=', $endDate);
                                });
                        });
                })->orWhereExists(function ($query) use ($userRoles) {
                    $query->select(DB::raw(1))
                        ->from('documentRolePermissions')
                        ->whereRaw('documentRolePermissions.documentId = documents.id')
                        ->whereIn('documentRolePermissions.roleId', $userRoles)
                        ->where(function ($query) {
                            $query->where('documentRolePermissions.isTimeBound', '=', '0')
                                ->orWhere(function ($query) {
                                    $date = date('Y-m-d');
                                    $startDate = Carbon::createFromFormat('Y-m-d', $date)->startOfDay();
                                    $endDate = Carbon::createFromFormat('Y-m-d', $date)->endOfDay();
                                    $query->where('documentRolePermissions.isTimeBound', '=', '1')
                                        ->whereDate('documentRolePermissions.startDate', '<=', $startDate)
                                        ->whereDate('documentRolePermissions.endDate', '>=', $endDate);
                                });
                        });
                });
            });

        if ($attributes->categoryId) {
            $query = $query->where('categoryId', $attributes->categoryId)
                ->orWhere('categories.parentId', $attributes->categoryId);
        }

        if ($attributes->location) {
            $query = $query->where('documents.location', '=',  $attributes->location);
        }

        if ($attributes->name) {
            $query = $query->where('documents.name', 'like', '%' . $attributes->name . '%')
                ->orWhere('documents.description',  'like', '%' . $attributes->name . '%');
        }

        if ($attributes->metaTags) {
            $metaTags = $attributes->metaTags;
            $query = $query->whereExists(function ($query) use ($metaTags) {
                $query->select(DB::raw(1))
                    ->from('documentMetaDatas')
                    ->whereRaw('documentMetaDatas.documentId = documents.id')
                    ->where('documentMetaDatas.metatag', 'like', '%' . $metaTags . '%');
            });
        }

        $count = $query->count();
        return $count;
    }

    public function getDocumentByCategory()
    {
        $userId = Auth::parseToken()->getPayload()->get('userId');
        $userRoleIds = UserRoles::select('roleId')
            ->where('userId', $userId)
            ->pluck('roleId')
            ->toArray();
       
        $isAdmin = Roles::whereIn('id', $userRoleIds)
            ->whereIn('name', ['Super Admin', 'Admin'])
            ->exists();
        $userDepartmentId = Users::where('id', $userId)->value('departmentId');
        // Determine VIEW_ALL using JWT claims first, then fall back to DB role/user claims
        $jwtClaims = [];
        try { $jwtClaims = Auth::parseToken()->getPayload()->get('claims') ?? []; } catch (\Throwable $e) {}
        $claimsArr = is_array($jwtClaims) ? $jwtClaims : [];
        $hasViewAllClaim = in_array('DOCUMENT_SUBMISSIONS_VIEW_ALL', $claimsArr, true)
            || \App\Models\RoleClaims::whereIn('roleId', $userRoleIds)->where('claimType', 'DOCUMENT_SUBMISSIONS_VIEW_ALL')->exists()
            || DB::table('userClaims')->where('userId', $userId)->where('claimType', 'DOCUMENT_SUBMISSIONS_VIEW_ALL')->exists();
        // Global viewer (no department) OR admin without department
        $canViewAllSubmissions = empty($userDepartmentId) && ($hasViewAllClaim || $isAdmin);
        $hasDepartmentViewAll = !empty($userDepartmentId) && $hasViewAllClaim;

      
        $query = Documents::select([
                'documents.categoryId',
                'categories.name as categoryName',
                DB::raw('COUNT(documentVersions.id) as documentCount')
            ])
            ->join('documentVersions', 'documentVersions.documentId', '=', 'documents.id')
            ->join('categories', 'documents.categoryId', '=', 'categories.id')
            ->where(function ($query) use ($userId, $userRoleIds, $userDepartmentId) {
 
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
              
                ->orWhere(function ($orQuery) use ($userRoleIds, $userDepartmentId) {
                    $orQuery->whereExists(function ($q) use ($userRoleIds) {
                        $q->select(DB::raw(1))
                            ->from('documentRolePermissions')
                            ->whereRaw('documentRolePermissions.documentId = documents.id')
                            ->whereIn('documentRolePermissions.roleId', $userRoleIds)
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
       
        // Apply viewer scoping for dashboard pie chart
        if ($canViewAllSubmissions) {
            // no additional scope (global)
        } elseif ($hasDepartmentViewAll || ($isAdmin && $userDepartmentId)) {
            // limit to versions created by users in the same department
            $deptId = $userDepartmentId;
            $query = $query->whereExists(function ($sub) use ($deptId) {
                $sub->select(DB::raw(1))
                    ->from('users as dv_users')
                    ->whereRaw('dv_users.id = documentVersions.createdBy')
                    ->where('dv_users.departmentId', '=', $deptId);
            });
        } else {
            // non-admins without VIEW_ALL: only their own versions
            $query = $query->where('documentVersions.createdBy', '=', $userId);
        }
        $results = $query->groupBy('documents.categoryId', 'categories.name')->get();

        return $results;
    }

    public function getDocumentbyId($id)
    {
        $userId = Auth::parseToken()->getPayload()->get('userId');
        $userRoles = UserRoles::select('roleId')
            ->where('userId', $userId)
            ->get();
        $userDepartmentId = Users::where('id', $userId)->value('departmentId');
        $query = Documents::select(['documents.*'])
            ->where('documents.id',  '=', $id)
            ->where(function ($query) use ($userId, $userRoles, $id, $userDepartmentId) {
                $query->whereExists(function ($query) use ($userId, $id) {
                    $query->select(DB::raw(1))
                        ->from('documentUserPermissions')
                        ->where('documentUserPermissions.documentId', '=', $id)
                        ->where('documentUserPermissions.userId', '=', $userId)
                        ->where(function ($query) {
                            $query->where('documentUserPermissions.isTimeBound', '=', '0')
                                ->orWhere(function ($query) {
                                    $date = date('Y-m-d');
                                    $startDate = Carbon::createFromFormat('Y-m-d', $date)->startOfDay();
                                    $endDate = Carbon::createFromFormat('Y-m-d', $date)->endOfDay();
                                    $query->where('documentUserPermissions.isTimeBound', '=', '1')
                                        ->whereDate('documentUserPermissions.startDate', '<=', $startDate)
                                        ->whereDate('documentUserPermissions.endDate', '>=', $endDate);
                                });
                        });
                })->orWhere(function ($orQuery) use ($userRoles, $id, $userDepartmentId) {
                    $orQuery->whereExists(function ($query) use ($userRoles, $id) {
                        $query->select(DB::raw(1))
                            ->from('documentRolePermissions')
                            ->where('documentRolePermissions.documentId', '=', $id)
                            ->whereIn('documentRolePermissions.roleId', $userRoles)
                            ->where(function ($query) {
                                $query->where('documentRolePermissions.isTimeBound', '=', '0')
                                    ->orWhere(function ($query) {
                                        $date = date('Y-m-d');
                                        $startDate = Carbon::createFromFormat('Y-m-d', $date)->startOfDay();
                                        $endDate = Carbon::createFromFormat('Y-m-d', $date)->endOfDay();
                                        $query->where('documentRolePermissions.isTimeBound', '=', '1')
                                            ->whereDate('documentRolePermissions.startDate', '<=', $startDate)
                                            ->whereDate('documentRolePermissions.endDate', '>=', $endDate);
                                    });
                            });
                    })
                    ->where(function ($deptGate) use ($userDepartmentId) {
                        $deptGate->whereNotExists(function ($sub) {
                            $sub->select(DB::raw(1))
                                ->from('documentDepartmentPermissions')
                                ->whereRaw('documentDepartmentPermissions.documentId = documents.id');
                        })->orWhereExists(function ($sub) use ($userDepartmentId) {
                            $sub->select(DB::raw(1))
                                ->from('documentDepartmentPermissions')
                                ->whereRaw('documentDepartmentPermissions.documentId = documents.id')
                                ->where('documentDepartmentPermissions.departmentId', '=', $userDepartmentId);
                        });
                    });
                });
            });

        $document = $query->first();

        if ($document == null) {
            return null;
        }

        $docUserPermissionQuery = DocumentUserPermissions::where('documentUserPermissions.documentId',  '=', $id)
            ->where('documentUserPermissions.userId', '=', $userId)
            ->where('documentUserPermissions.isAllowDownload', '=', true)
            ->where(function ($query) {
                $query->where('documentUserPermissions.isTimeBound', '=', '0')
                    ->orWhere(function ($query) {
                        $date = date('Y-m-d');
                        $startDate = Carbon::createFromFormat('Y-m-d', $date)->startOfDay();
                        $endDate = Carbon::createFromFormat('Y-m-d', $date)->endOfDay();
                        $query->where('documentUserPermissions.isTimeBound', '=', '1')
                            ->whereDate('documentUserPermissions.startDate', '<=', $startDate)
                            ->whereDate('documentUserPermissions.endDate', '>=', $endDate);
                    });
            });

        $userPermissionCount = $docUserPermissionQuery->count();
        if ($userPermissionCount > 0) {
            $document['isAllowDownload'] = true;
            return $document;
        }

        $docRolePermissionQuery = DocumentRolePermissions::where('documentRolePermissions.documentId',  '=', $id)
            ->where('documentRolePermissions.isAllowDownload', '=', true)
            ->whereIn('documentRolePermissions.roleId', $userRoles)
            ->where(function ($query) {
                $query->where('documentRolePermissions.isTimeBound', '=', '0')
                    ->orWhere(function ($query) {
                        $date = date('Y-m-d');
                        $startDate = Carbon::createFromFormat('Y-m-d', $date)->startOfDay();
                        $endDate = Carbon::createFromFormat('Y-m-d', $date)->endOfDay();
                        $query->where('documentRolePermissions.isTimeBound', '=', '1')
                            ->whereDate('documentRolePermissions.startDate', '<=', $startDate)
                            ->whereDate('documentRolePermissions.endDate', '>=', $endDate);
                    });
            });

        $rolePermissionCount = $docRolePermissionQuery->count();
        if ($rolePermissionCount > 0) {
            $document['isAllowDownload'] = true;
            return $document;
        } else {
            $document['isAllowDownload'] = false;
            return $document;
        }
    }
}
