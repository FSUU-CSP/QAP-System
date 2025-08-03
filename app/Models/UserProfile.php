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
        'rank',
        'position',
        'program_office',
        'place_of_birth',
        'date_of_birth',
        'home_address',
        'telephone',
        'civil_status',
        'profile_picture',
        // Undergraduate fields
        'undergraduate_degree',
        'undergraduate_major_minor',
        'undergraduate_school',
        'undergraduate_year_graduated',
        'undergraduate_awards',
        'undergraduate_special_order',
        // Graduate fields
        'graduate_degree',
        'graduate_major_minor',
        'graduate_school',
        'graduate_year_graduated',
        'graduate_awards',
        'graduate_special_order',
        // Other Qualifications fields
        'other_qualification_1_title',
        'other_qualification_1_school',
        'other_qualification_1_year',
        'other_qualification_2_title',
        'other_qualification_2_school',
        'other_qualification_2_year',
        'other_qualification_3_title',
        'other_qualification_3_school',
        'other_qualification_3_year',
    ];

    public function user()
    {
        return $this->belongsTo(Users::class, 'user_id');
    }
} 