<?php

namespace App\Models;

use Ramsey\Uuid\Uuid;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Notifications\Notifiable;
use App\Traits\Uuids;
use Illuminate\Support\Facades\Auth;

class DocumentDepartmentPermissions extends Model
{
    use HasFactory;
    use Notifiable, Uuids;

    protected $primaryKey = "id";
    protected $table = 'documentDepartmentPermissions';
    public $incrementing = false;

    const CREATED_AT = 'createdDate';
    const UPDATED_AT = 'modifiedDate';

    protected $dates = ['startDate', 'endDate'];

    protected $fillable = [
        'documentId', 'departmentId', 'isTimeBound', 'startDate', 'endDate', 'isAllowDownload',
        'createdBy', 'modifiedBy', 'isDeleted'
    ];

    public function department()
    {
        return $this->belongsTo(Departments::class, 'departmentId');
    }

    public function document()
    {
        return $this->belongsTo(Documents::class, 'documentId');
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
    }
}


