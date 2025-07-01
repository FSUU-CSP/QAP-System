<?php

namespace App\Models;

use Ramsey\Uuid\Uuid;
use Illuminate\Support\Facades\Auth;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Notifications\Notifiable;
use App\Traits\Uuids;
use Illuminate\Database\Eloquent\Builder;

class TaskAssignments extends Model
{
    use HasFactory, SoftDeletes;
    use Notifiable, Uuids;
    
    const CREATED_AT = 'createdDate';
    const UPDATED_AT = 'modifiedDate';
    
    protected $table = 'task_assignments';
    public $incrementing = false;

    protected $fillable = [
        'title', 'description', 'documentId', 'assignedToUserId', 'assignedByUserId',
        'folderId', 'status', 'dueDate', 'completedDate', 'notes', 'isActive',
        'createdBy', 'modifiedBy', 'isDeleted'
    ];

    protected $casts = [
        'createdDate' => 'date',
        'dueDate' => 'datetime',
        'completedDate' => 'datetime',
        'isActive' => 'boolean',
        'isDeleted' => 'boolean',
    ];

    protected static function boot()
    {
        parent::boot();
        static::creating(function (Model $model) {
            try {
                $userId = Auth::parseToken()->getPayload()->get('userId');
            } catch (\Exception $e) {
                // Handle case where there's no authenticated user (e.g., during seeding)
                $userId = $model->createdBy ?? null;
            }
            
            $model->createdBy = $userId;
            $model->modifiedBy = $userId;
            $model->setAttribute($model->getKeyName(), Uuid::uuid4());
        });
        static::updating(function (Model $model) {
            try {
                $userId = Auth::parseToken()->getPayload()->get('userId');
            } catch (\Exception $e) {
                // Handle case where there's no authenticated user
                $userId = $model->modifiedBy ?? null;
            }
            
            $model->modifiedBy = $userId;
        });

        static::addGlobalScope('isDeleted', function (Builder $builder) {
            $builder->where('isDeleted', '=', 0);
        });
    }

    public function document()
    {
        return $this->belongsTo(Documents::class, 'documentId');
    }

    public function assignedToUser()
    {
        return $this->belongsTo(Users::class, 'assignedToUserId');
    }

    public function assignedByUser()
    {
        return $this->belongsTo(Users::class, 'assignedByUserId');
    }

    public function folder()
    {
        return $this->belongsTo(FacultyFolders::class, 'folderId');
    }

    public function createdByUser()
    {
        return $this->belongsTo(Users::class, 'createdBy');
    }

    public function modifiedByUser()
    {
        return $this->belongsTo(Users::class, 'modifiedBy');
    }

    // Helper method to check if task is overdue
    public function isOverdue()
    {
        return $this->dueDate && $this->dueDate->isPast() && $this->status !== 'completed';
    }

    // Helper method to get status color
    public function getStatusColor()
    {
        switch ($this->status) {
            case 'pending':
                return 'warning';
            case 'in_progress':
                return 'info';
            case 'completed':
                return 'success';
            case 'overdue':
                return 'danger';
            default:
                return 'secondary';
        }
    }
} 