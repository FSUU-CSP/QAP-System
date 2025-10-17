<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use App\Traits\Uuids;

class DocumentPublicAuditLogs extends Model
{
    use HasFactory, Uuids;

    protected $primaryKey = 'id';
    protected $table = 'documentPublicAuditLogs';
    public $incrementing = false;
    public $timestamps = false;

    protected $fillable = [
        'documentId', 'operationName', 'ip', 'userAgent', 'token', 'createdDate',
    ];
}


