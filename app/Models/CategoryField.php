<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Notifications\Notifiable;
use Illuminate\Database\Eloquent\SoftDeletes;
use App\Traits\Uuids;

class CategoryField extends Model
{
    use HasFactory, Notifiable, Uuids;

    protected $table = 'category_fields';
    public $incrementing = false;
    protected $keyType = 'string';

    protected $fillable = [
        'id', 'category_id', 'field_key', 'label', 'input_type', 'required', 'placeholder', 'sort_order',
    ];
}



