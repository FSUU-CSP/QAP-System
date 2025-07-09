<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class UserProfile extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'name',
        'email',
        'phoneNumber',
        'rank_position',
        'program_office',
        'place_of_birth',
        'date_of_birth',
        'home_address',
        'telephone',
        'civil_status',
        'profile_picture',
    ];

    public function user()
    {
        return $this->belongsTo(Users::class, 'user_id');
    }
} 