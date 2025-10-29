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

class DocumentVersions extends Model
{
    use HasFactory, SoftDeletes;
    use Notifiable, Uuids;
    const CREATED_AT = 'createdDate';
    const UPDATED_AT = 'modifiedDate';
    protected  $table = 'documentVersions';
    public $incrementing = false;

    protected $fillable = [
        'documentId', 'url', 'createdBy',
        'modifiedBy', 'isDeleted', 'location', 'originalName',
        'hostOrganizer', 'eventDates', 'venue',
        'torDegree','torMinorMajor','torSchoolAttended','torYearGraduated','torAwardsReceived','torSpecialOrderNumber',
        'creTitle','creDesignation','creInclusiveDates','creVenue',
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
        'extraData'
    ];

    public function users()
    {
        return $this->belongsTo(Users::class, 'userId');
    }

    public function documents()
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

        static::addGlobalScope('isDeleted', function (Builder $builder) {
            $builder->where('documentVersions.isDeleted', '=', 0);
        });
    }
}
