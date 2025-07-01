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

class FacultyFolders extends Model
{
    use HasFactory, SoftDeletes;
    use Notifiable, Uuids;
    
    const CREATED_AT = 'createdDate';
    const UPDATED_AT = 'modifiedDate';
    
    protected $table = 'faculty_folders';
    public $incrementing = false;

    protected $fillable = [
        'name', 'description', 'departmentId', 'parentFolderId', 'folderType', 
        'assignedUserId', 'path', 'isActive', 'createdBy', 'modifiedBy', 'isDeleted'
    ];

    protected $casts = [
        'createdDate' => 'date',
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

    public function department()
    {
        return $this->belongsTo(Departments::class, 'departmentId');
    }

    public function parentFolder()
    {
        return $this->belongsTo(FacultyFolders::class, 'parentFolderId');
    }

    public function childFolders()
    {
        return $this->hasMany(FacultyFolders::class, 'parentFolderId');
    }

    public function assignedUser()
    {
        return $this->belongsTo(Users::class, 'assignedUserId');
    }

    public function documents()
    {
        return $this->hasMany(Documents::class, 'folderId');
    }

    public function taskAssignments()
    {
        return $this->hasMany(TaskAssignments::class, 'folderId');
    }

    public function createdByUser()
    {
        return $this->belongsTo(Users::class, 'createdBy');
    }

    public function modifiedByUser()
    {
        return $this->belongsTo(Users::class, 'modifiedBy');
    }

    // Helper method to get full path
    public function getFullPath()
    {
        $path = $this->name;
        $parent = $this->parentFolder;
        
        while ($parent) {
            $path = $parent->name . '/' . $path;
            $parent = $parent->parentFolder;
        }
        
        return $path;
    }
} 