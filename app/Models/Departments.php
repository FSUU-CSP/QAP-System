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

class Departments extends Model
{
    use HasFactory, SoftDeletes;
    use Notifiable, Uuids;
    
    const CREATED_AT = 'createdDate';
    const UPDATED_AT = 'modifiedDate';
    
    protected $table = 'departments';
    public $incrementing = false;

    protected $fillable = [
        'name', 'description', 'code', 'isActive', 'createdBy', 'modifiedBy', 'isDeleted'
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

    // removed: facultyFolders relationship (FacultyFolders no longer used)

    public function users()
    {
        return $this->hasMany(Users::class, 'departmentId');
    }

    public function documentDepartmentPermissions()
    {
        return $this->hasMany(DocumentDepartmentPermissions::class, 'departmentId');
    }

    public function createdByUser()
    {
        return $this->belongsTo(Users::class, 'createdBy');
    }

    public function modifiedByUser()
    {
        return $this->belongsTo(Users::class, 'modifiedBy');
    }
} 