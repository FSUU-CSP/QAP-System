<?php

namespace App\Repositories\Implementation;

use App\Models\DailyReminders;
use App\Models\FrequencyEnum;
use App\Models\HalfYearlyReminders;
use App\Models\QuarterlyReminders;
use App\Models\Reminders;
use App\Models\ReminderUsers;
use App\Models\Users;
use App\Models\DocumentUserPermissions;
use App\Models\DocumentRolePermissions;
use App\Models\DocumentDepartmentPermissions;
use App\Models\UserRoles;
use Illuminate\Support\Facades\Auth;
use App\Repositories\Implementation\BaseRepository;
use App\Repositories\Contracts\ReminderRepositoryInterface;
use App\Repositories\Exceptions\RepositoryException;
use Illuminate\Support\Facades\DB;
use App\Models\UserNotifications;
use App\Models\Documents;

class ReminderRepository extends BaseRepository implements ReminderRepositoryInterface
{

    /**
     * @var Model
     */
    protected $model;

    /**
     * BaseRepository constructor.
     *
     * @param Model $model
     */
    public static function model()
    {
        return Reminders::class;
    }
    public function getReminders($attributes)
    {
        $query = Reminders::select([
            'reminders.createdDate', 'reminders.startDate', 'reminders.endDate', 'reminders.id', 'reminders.subject', 'reminders.message',
            'reminders.frequency', 'reminders.documentId', 'documents.name as documentName'
        ])->leftjoin('documents', 'reminders.documentId', '=', 'documents.id');

        $orderByArray =  explode(' ', $attributes->orderBy);
        $orderBy = $orderByArray[0];
        $direction = $orderByArray[1] ?? 'asc';

        if ($orderBy == 'subject') {
            $query = $query->orderBy('subject', $direction);
        } else if ($orderBy == 'message') {
            $query = $query->orderBy('message', $direction);
        } else if ($orderBy == 'startDate') {
            $query = $query->orderBy('startDate', $direction);
        } else if ($orderBy == 'endDate') {
            $query = $query->orderBy('endDate', $direction);
        } else if ($orderBy == 'documentName') {
            $query = $query->orderBy('documents.name', $direction);
        }

        if ($attributes->subject) {
            $query = $query->where('subject',  'like', '%' . $attributes->subject . '%');
        }

        if ($attributes->message) {
            $query = $query->where('message', 'like', '%' . $attributes->message . '%');
        }

        if ($attributes->frequency != '') {
            $query = $query->where('frequency', $attributes->frequency);
        }
        $results = $query->skip($attributes->skip)->take($attributes->pageSize)->get();
        return $results;
    }

    public function getRemindersCount($attributes)
    {
        $query = Reminders::query()
            ->leftjoin('documents', 'reminders.documentId', '=', 'documents.id');


        if ($attributes->subject) {
            $query = $query->where('subject',  'like', '%' . $attributes->subject . '%');
        }

        if ($attributes->message) {
            $query = $query->where('message', 'like', '%' . $attributes->message . '%');
        }
        if ($attributes->frequency != '') {
            $query = $query->where('frequency',  $attributes->frequency);
        }

        $count = $query->count();
        return $count;
    }

    public function addReminders($request)
    {
        try {
            DB::beginTransaction();

            if ($request['frequency'] == '') {
                $request['frequency'] = FrequencyEnum::OneTime->value;
            }

            if (!$request['isRepeated']) {
                $request['frequency'] = FrequencyEnum::OneTime->value;
            }

            $model = $this->model->newInstance($request);
            $saved = $model->save();

            // Build recipient list from explicit users and selected departments (server-side safeguard)
            $explicitUsers = array_map(function ($u) {
                // support either { userId } or raw id strings
                return is_array($u) ? ($u['userId'] ?? $u['id'] ?? null) : $u;
            }, (array)($request['reminderUsers'] ?? []));
            $explicitUsers = array_filter($explicitUsers);

            $selectedDepartments = (array)($request['selectedDepartments'] ?? $request['departmentIds'] ?? []);
            $departmentIds = array_map(function ($d) {
                return is_array($d) ? ($d['id'] ?? null) : $d;
            }, $selectedDepartments);
            $departmentIds = array_filter($departmentIds);

            $deptUserIds = [];
            if (!empty($departmentIds)) {
                $deptUserIds = Users::whereIn('departmentId', $departmentIds)
                    ->where('isDeleted', 0)
                    ->where('emailConfirmed', 1)
                    ->where('status', 'verified')
                    ->pluck('id')
                    ->toArray();
            }

            // If a document is specified, automatically include all users who have access via
            // explicit user share, role share, or department share
            $docUserIds = [];
            if (!empty($request['documentId'])) {
                $documentId = $request['documentId'];
                // Explicit user shares
                $docUserIds = DocumentUserPermissions::where('documentId', $documentId)
                    ->pluck('userId')->toArray();
                // Role-based shares -> users with those roles
                $roleIds = DocumentRolePermissions::where('documentId', $documentId)
                    ->pluck('roleId')->toArray();
                if (!empty($roleIds)) {
                    $roleUserIds = UserRoles::whereIn('roleId', $roleIds)->pluck('userId')->toArray();
                    $docUserIds = array_merge($docUserIds, $roleUserIds);
                }
                // Department shares -> users in those departments
                $docDeptIds = DocumentDepartmentPermissions::where('documentId', $documentId)
                    ->pluck('departmentId')->toArray();
                if (!empty($docDeptIds)) {
                    $docDeptUserIds = Users::whereIn('departmentId', $docDeptIds)
                        ->where('isDeleted', 0)
                        ->where('emailConfirmed', 1)
                        ->where('status', 'verified')
                        ->pluck('id')->toArray();
                    $docUserIds = array_merge($docUserIds, $docDeptUserIds);
                }
            }

            $recipientUserIds = array_values(array_unique(array_merge($explicitUsers, $deptUserIds, $docUserIds)));
            if (empty($recipientUserIds)) {
                $currentUserId = Auth::parseToken()->getPayload()->get('userId');
                $recipientUserIds = [$currentUserId];
            }
            $model->reminderUsers()->createMany(array_map(function ($uid) use ($model) {
                return ['userId' => $uid, 'reminderId' => $model->id];
            }, $recipientUserIds));

            if (isset($request['dailyReminders'])) {
                $model->dailyReminders()->createMany($request['dailyReminders']);
            }

            if (isset($request['halfYearlyReminders'])) {
                $model->halfYearlyReminders()->createMany($request['halfYearlyReminders']);
            }

            if (isset($request['quarterlyReminders'])) {
                $model->quarterlyReminders()->createMany($request['quarterlyReminders']);
            }

            // Create in-system notifications immediately so users see it in the bell
            try {
                $subject = $model->subject ?? 'Reminder';
                $docName = null;
                if (!empty($request['documentId'])) {
                    try { $docName = Documents::where('id', $request['documentId'])->value('name'); } catch (\Throwable $t) {}
                }
                $baseMessage = 'New reminder assigned: <b>' . e($subject) . '</b>';
                if ($docName) {
                    $baseMessage .= ' for "<b>' . e($docName) . '</b>"';
                }
                // Append deep-link token to allow UI to open specific reminder
                $baseMessage .= ' r:' . $model->id;
                foreach ($recipientUserIds as $uid) {
                    try {
                        UserNotifications::create([
                            'userId' => $uid,
                            'isRead' => 0,
                            'message' => $baseMessage,
                            'documentId' => $request['documentId'] ?? null
                        ]);
                    } catch (\Throwable $t) {}
                }
            } catch (\Throwable $t) {}

            DB::commit();
            return $saved;
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json([
                'message' => 'Error in saving data.',
            ], 409);
        }
    }

    public function updateReminders($request, $id)
    {
        try {
            DB::beginTransaction();
            $model = $this->model->find($id);
            $model->subject = $request->subject;
            $model->documentId = $request->documentId;
            $model->message = $request->message;
            $model->frequency = $request->frequency;
            $model->dayOfWeek = $request->dayOfWeek;
            $model->isRepeated = $request->isRepeated;
            $model->isEmailNotification = $request->isEmailNotification;
            $model->startDate = $request->startDate;
            $model->endDate = $request->endDate;
            $reminderUsers = $request->reminderUsers;
            $dailyReminders = $request->dailyReminders;
            $halfYearlyReminders = $request->halfYearlyReminders;
            $quarterlyReminders = $request->quarterlyReminders;

            $saved = $model->save();
            $this->resetModel();
            $result = $this->parseResult($model);

            $reminderUser = ReminderUsers::where('reminderId', '=', $id)->get('id');
            ReminderUsers::destroy($reminderUser);

            $dailyReminder = DailyReminders::where('reminderId', '=', $id)->get('id');
            DailyReminders::destroy($dailyReminder);

            $halfYearlyReminder = HalfYearlyReminders::where('reminderId', '=', $id)->get('id');
            HalfYearlyReminders::destroy($halfYearlyReminder);

            $quarterlyReminder = QuarterlyReminders::where('reminderId', '=', $id)->get('id');
            QuarterlyReminders::destroy($quarterlyReminder);

            // Recompute recipients on update as well (explicit users + selected departments + document shares)
            $explicitUsers = array_map(function ($u) {
                return is_array($u) ? ($u['userId'] ?? $u['id'] ?? null) : $u;
            }, (array)($reminderUsers ?? []));
            $explicitUsers = array_filter($explicitUsers);

            $selectedDepartments = (array)($request['selectedDepartments'] ?? $request['departmentIds'] ?? []);
            $departmentIds = array_map(function ($d) {
                return is_array($d) ? ($d['id'] ?? null) : $d;
            }, $selectedDepartments);
            $departmentIds = array_filter($departmentIds);

            $deptUserIds = [];
            if (!empty($departmentIds)) {
                $deptUserIds = Users::whereIn('departmentId', $departmentIds)
                    ->where('isDeleted', 0)
                    ->where('emailConfirmed', 1)
                    ->where('status', 'verified')
                    ->pluck('id')
                    ->toArray();
            }
            $docUserIds = [];
            if (!empty($request['documentId'])) {
                $documentId = $request['documentId'];
                $docUserIds = DocumentUserPermissions::where('documentId', $documentId)
                    ->pluck('userId')->toArray();
                $roleIds = DocumentRolePermissions::where('documentId', $documentId)
                    ->pluck('roleId')->toArray();
                if (!empty($roleIds)) {
                    $roleUserIds = UserRoles::whereIn('roleId', $roleIds)->pluck('userId')->toArray();
                    $docUserIds = array_merge($docUserIds, $roleUserIds);
                }
                $docDeptIds = DocumentDepartmentPermissions::where('documentId', $documentId)
                    ->pluck('departmentId')->toArray();
                if (!empty($docDeptIds)) {
                    $docDeptUserIds = Users::whereIn('departmentId', $docDeptIds)
                        ->where('isDeleted', 0)
                        ->where('emailConfirmed', 1)
                        ->where('status', 'verified')
                        ->pluck('id')->toArray();
                    $docUserIds = array_merge($docUserIds, $docDeptUserIds);
                }
            }
            $recipientUserIds = array_values(array_unique(array_merge($explicitUsers, $deptUserIds, $docUserIds)));
            if (empty($recipientUserIds)) {
                $currentUserId = Auth::parseToken()->getPayload()->get('userId');
                $recipientUserIds = [$currentUserId];
            }
            $model->reminderUsers()->createMany(array_map(function ($uid) use ($model) {
                return ['userId' => $uid, 'reminderId' => $model->id];
            }, $recipientUserIds));

            if (isset($dailyReminders)) {
                $model->dailyReminders()->createMany($dailyReminders);
            }

            if (isset($halfYearlyReminders)) {
                $model->halfYearlyReminders()->createMany($halfYearlyReminders);
            }

            if (isset($quarterlyReminders)) {
                $model->quarterlyReminders()->createMany($quarterlyReminders);
            }

            if (!$saved) {
                throw new RepositoryException('Error in saving data.');
            }

            // Notify recipients of reminder update as an in-system notification
            try {
                $subject = $model->subject ?? 'Reminder';
                $docName = null;
                if (!empty($request['documentId'])) {
                    try { $docName = Documents::where('id', $request['documentId'])->value('name'); } catch (\Throwable $t) {}
                }
                $baseMessage = 'Reminder updated: <b>' . e($subject) . '</b>';
                if ($docName) {
                    $baseMessage .= ' for "<b>' . e($docName) . '</b>"';
                }
                $baseMessage .= ' r:' . $model->id;
                foreach ($recipientUserIds as $uid) {
                    try {
                        UserNotifications::create([
                            'userId' => $uid,
                            'isRead' => 0,
                            'message' => $baseMessage,
                            'documentId' => $request['documentId'] ?? null
                        ]);
                    } catch (\Throwable $t) {}
                }
            } catch (\Throwable $t) {}

            DB::commit();
            return $result;
        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json([
                'message' => 'Error in saving data.',
            ], 409);
        }
    }

    public function findReminder($id)
    {
        $model = $this->model->with('reminderUsers')
            ->with('quarterlyReminders')
            ->with('halfYearlyReminders')
            ->with('dailyReminders')->findOrFail($id);
        $this->resetModel();
        return $this->parseResult($model);
    }

    public function  getReminderForLoginUser($attributes)
    {
        $userId = Auth::parseToken()->getPayload()->get('userId');
        $query = Reminders::select([
            'reminders.createdDate', 'reminders.startDate', 'reminders.endDate', 'reminders.id', 'reminders.subject', 'reminders.message',
            'reminders.frequency', 'reminders.documentId', 'documents.name as documentName'
        ])
            ->leftJoin('documents', function ($join) {
                $join->on('reminders.documentId', '=', 'documents.id')
                    ->where('documents.isDeleted', '=', false)
                    ->where('documents.isPermanentDelete', '=', false);
            })
            ->orWhereExists(function ($query) use ($userId) {
                $query->select(DB::raw(1))
                    ->from('reminderUsers')
                    ->whereRaw('reminderUsers.reminderId = reminders.id')
                    ->where('reminderUsers.userId', '=', $userId);
            });

        $orderByArray =  explode(' ', $attributes->orderBy);
        $orderBy = $orderByArray[0];
        $direction = $orderByArray[1] ?? 'asc';

        if ($orderBy == 'subject') {
            $query = $query->orderBy('subject', $direction);
        } else if ($orderBy == 'message') {
            $query = $query->orderBy('message', $direction);
        } else if ($orderBy == 'startDate') {
            $query = $query->orderBy('startDate', $direction);
        } else if ($orderBy == 'endDate') {
            $query = $query->orderBy('endDate', $direction);
        } else if ($orderBy == 'documentName') {
            $query = $query->orderBy('documents.name', $direction);
        }

        if ($attributes->subject) {
            $query = $query->where('subject',  'like', '%' . $attributes->subject . '%');
        }

        if ($attributes->message) {
            $query = $query->where('message', 'like', '%' . $attributes->message . '%');
        }

        if ($attributes->frequency != '') {
            $query = $query->where('frequency', $attributes->frequency);
        }
        $results = $query->skip($attributes->skip)->take($attributes->pageSize)->get();
        return $results;
    }

    public function getReminderForLoginUserCount($attributes)
    {
        $userId = Auth::parseToken()->getPayload()->get('userId');
        $query = Reminders::query()
            ->leftJoin('documents', function ($join) {
                $join->on('reminders.documentId', '=', 'documents.id')
                    ->where('documents.isDeleted', '=', false)
                    ->where('documents.isPermanentDelete', '=', false);
            })
            ->orWhereExists(function ($query) use ($userId) {
                $query->select(DB::raw(1))
                    ->from('reminderUsers')
                    ->whereRaw('reminderUsers.reminderId = reminders.id')
                    ->where('reminderUsers.userId', '=', $userId);
            });

        if ($attributes->subject) {
            $query = $query->where('subject',  'like', '%' . $attributes->subject . '%');
        }

        if ($attributes->message) {
            $query = $query->where('message', 'like', '%' . $attributes->message . '%');
        }
        if ($attributes->frequency != '') {
            $query = $query->where('frequency',  $attributes->frequency);
        }

        $count = $query->count();
        return $count;
    }

    public function deleteReminderCurrentUser($id)
    {
        $userId = Auth::parseToken()->getPayload()->get('userId');
        $reminder = $this->model->findOrFail($id);
        if ($reminder->createdBy == $userId) {
            $reminder->delete();
        } else {
            ReminderUsers::where('reminderId', '=', $id)->Where('userId', '=', $userId)->delete();
        }
        return [];
    }
}
