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

class Documents extends Model
{
    use HasFactory, SoftDeletes;
    use Notifiable, Uuids;
    const CREATED_AT = 'createdDate';
    const UPDATED_AT = 'modifiedDate';
    protected $table = 'documents';
    public $incrementing = false;

    protected $fillable = [
        'categoryId', 'assignedToUserId', 'documentType', 'fileSize', 'mimeType', 'isTaskDocument',
        'name', 'description', 'url', 'createdBy', 'modifiedBy', 'isDeleted', 'location', 'isPermanentDelete',
        'hostOrganizer', 'eventDates', 'venue'
    ];

    protected $casts = [
        'createdDate' => 'date',
        'isTaskDocument' => 'boolean',
        'isDeleted' => 'boolean',
        'isPermanentDelete' => 'boolean',
    ];

    public function categories()
    {
        return $this->belongsTo(Categories::class, 'categoryId', 'id');
    }

    // folder relationship removed (FacultyFolders not used)


    public function assignedToUser()
    {
        return $this->belongsTo(Users::class, 'assignedToUserId', 'id');
    }

    public function users()
    {
        return $this->belongsTo(Users::class, 'createdBy', 'id');
    }

    public function taskAssignments()
    {
        return $this->hasMany(TaskAssignments::class, 'documentId');
    }

    public function documentMetaDatas()
    {
        return $this->hasMany(DocumentMetaDatas::class, 'documentId');
    }

    public function documentComments()
    {
        return $this->hasMany(DocumentComments::class, 'documentId');
    }

    public function userNotifications()
    {
        return $this->hasMany(UserNotifications::class, 'documentId');
    }

    public function reminderSchedulers()
    {
        return $this->hasMany(ReminderSchedulers::class, 'documentId');
    }

    public function reminders()
    {
        return $this->hasMany(Reminders::class, 'documentId');
    }

    public function documentVersions()
    {
        return $this->hasMany(DocumentVersions::class, 'documentId');
    }

    public function documentUserPermissions()
    {
        return $this->hasMany(DocumentUserPermissions::class, 'documentId');
    }
    public function documentRolePermissions()
    {
        return $this->hasMany(DocumentRolePermissions::class, 'documentId');
    }
    public function documentDepartmentPermissions()
    {
        return $this->hasMany(DocumentDepartmentPermissions::class, 'documentId');
    }

    public function documentAuditTrails()
    {
        return $this->hasMany(DocumentAuditTrails::class, 'documentId');
    }

    protected static function boot()
    {
        parent::boot();
        static::creating(function (Model $model) {
            $userId = Auth::parseToken()->getPayload()->get('userId');
            $model->createdBy = $userId;
            $model->modifiedBy = $userId;
            $model->setAttribute($model->getKeyName(), Uuid::uuid4());
        });
        static::updating(function (Model $model) {
            $userId = Auth::parseToken()->getPayload()->get('userId');
            $model->modifiedBy = $userId;
        });

        static::addGlobalScope('isDeleted', function (Builder $builder) {
            $builder->where('documents.isDeleted', '=', 0);
        });

        static::addGlobalScope('isPermanentDelete', function (Builder $builder) {
            $builder->where('documents.isPermanentDelete', '=', 0);
        });
    }

    // Helper method to get file extension
    public function getFileExtension()
    {
        if ($this->url) {
            return pathinfo($this->url, PATHINFO_EXTENSION);
        }
        return null;
    }

    // Helper method to check if document is a folder
    public function isFolder()
    {
        return $this->documentType === 'folder';
    }

    // Helper method to get file size in human readable format
    public function getHumanReadableFileSize()
    {
        if (!$this->fileSize) {
            return '0 B';
        }

        $size = (int) $this->fileSize;
        $units = ['B', 'KB', 'MB', 'GB', 'TB'];
        
        for ($i = 0; $size > 1024 && $i < count($units) - 1; $i++) {
            $size /= 1024;
        }
        
        return round($size, 2) . ' ' . $units[$i];
    }
}
