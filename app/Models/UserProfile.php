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
        'phone_number',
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
        // Post Graduate fields
        'post_graduate_degree',
        'post_graduate_major_minor',
        'post_graduate_school',
        'post_graduate_year_graduated',
        'post_graduate_awards',
        'post_graduate_special_order',
        // Additional fields
        'additional_notes',
        // Dynamic arrays
        'qualifications',
        'teaching_fsuu',
        'teaching_outside',
        'professional_experience',
        'examinations_passed',
        'productive_scholarships',
        'seminars_training',
        'honors_awards',
        'professional_organizations',
        'scholarship_activities',
        'paper_presentations',
        'publications',
        'community_on_campus',
        'community_off_campus',
        'subjects_taught',
        'short_courses',
        // Semester and School Year
        'semester',
        'school_year',
        // Hyperlink settings
        'undergraduate_degree_hyperlink',
        'graduate_degree_hyperlink',
        'post_graduate_degree_hyperlink',
        // Linked version ids for preview links
        'undergraduate_linked_version_id',
        'graduate_linked_version_id',
        'post_graduate_linked_version_id',
    ];

    protected $casts = [
        'qualifications' => 'array',
        'teaching_fsuu' => 'array',
        'teaching_outside' => 'array',
        'professional_experience' => 'array',
        'examinations_passed' => 'array',
        'productive_scholarships' => 'array',
        'seminars_training' => 'array',
        'honors_awards' => 'array',
        'professional_organizations' => 'array',
        'scholarship_activities' => 'array',
        'paper_presentations' => 'array',
        'publications' => 'array',
        'community_on_campus' => 'array',
        'community_off_campus' => 'array',
        'subjects_taught' => 'array',
        'short_courses' => 'array',
    ];

    /**
     * Hide any unwanted fields from serialization
     */
    protected $hidden = [];

    /**
     * Override toArray to ensure snake_case format for frontend compatibility
     */
    public function toArray()
    {
        $array = parent::toArray();
        
        // Ensure all fields are in snake_case format
        $snakeCaseArray = [
            'id' => $array['id'] ?? null,
            'user_id' => $array['user_id'] ?? null,
            'name' => $array['name'] ?? null,
            'email' => $array['email'] ?? null,
            'phone_number' => $array['phone_number'] ?? null,
            'rank' => $array['rank'] ?? null,
            'position' => $array['position'] ?? null,
            'program_office' => $array['program_office'] ?? null,
            'place_of_birth' => $array['place_of_birth'] ?? null,
            'date_of_birth' => $array['date_of_birth'] ?? null,
            'home_address' => $array['home_address'] ?? null,
            'telephone' => $array['telephone'] ?? null,
            'civil_status' => $array['civil_status'] ?? null,
            'profile_picture' => $array['profile_picture'] ?? null,
            'undergraduate_degree' => $array['undergraduate_degree'] ?? null,
            'undergraduate_major_minor' => $array['undergraduate_major_minor'] ?? null,
            'undergraduate_school' => $array['undergraduate_school'] ?? null,
            'undergraduate_year_graduated' => $array['undergraduate_year_graduated'] ?? null,
            'undergraduate_awards' => $array['undergraduate_awards'] ?? null,
            'undergraduate_special_order' => $array['undergraduate_special_order'] ?? null,
            'graduate_degree' => $array['graduate_degree'] ?? null,
            'graduate_major_minor' => $array['graduate_major_minor'] ?? null,
            'graduate_school' => $array['graduate_school'] ?? null,
            'graduate_year_graduated' => $array['graduate_year_graduated'] ?? null,
            'graduate_awards' => $array['graduate_awards'] ?? null,
            'graduate_special_order' => $array['graduate_special_order'] ?? null,
            'post_graduate_degree' => $array['post_graduate_degree'] ?? null,
            'post_graduate_major_minor' => $array['post_graduate_major_minor'] ?? null,
            'post_graduate_school' => $array['post_graduate_school'] ?? null,
            'post_graduate_year_graduated' => $array['post_graduate_year_graduated'] ?? null,
            'post_graduate_awards' => $array['post_graduate_awards'] ?? null,
            'post_graduate_special_order' => $array['post_graduate_special_order'] ?? null,
            'additional_notes' => $array['additional_notes'] ?? null,
            'qualifications' => $array['qualifications'] ?? [],
            'teaching_fsuu' => $array['teaching_fsuu'] ?? [],
            'teaching_outside' => $array['teaching_outside'] ?? [],
            'professional_experience' => $array['professional_experience'] ?? [],
            'examinations_passed' => $array['examinations_passed'] ?? [],
            'productive_scholarships' => $array['productive_scholarships'] ?? [],
            'seminars_training' => $array['seminars_training'] ?? [],
            'honors_awards' => $array['honors_awards'] ?? [],
            'professional_organizations' => $array['professional_organizations'] ?? [],
            'scholarship_activities' => $array['scholarship_activities'] ?? [],
            'paper_presentations' => $array['paper_presentations'] ?? [],
            'publications' => $array['publications'] ?? [],
            'community_on_campus' => $array['community_on_campus'] ?? [],
            'community_off_campus' => $array['community_off_campus'] ?? [],
            'subjects_taught' => $array['subjects_taught'] ?? [],
            'short_courses' => $array['short_courses'] ?? [],
            'semester' => $array['semester'] ?? null,
            'school_year' => $array['school_year'] ?? null,
            'undergraduate_degree_hyperlink' => $array['undergraduate_degree_hyperlink'] ?? null,
            'graduate_degree_hyperlink' => $array['graduate_degree_hyperlink'] ?? null,
            'post_graduate_degree_hyperlink' => $array['post_graduate_degree_hyperlink'] ?? null,
            // Linked version ids (snake_case for API)
            'undergraduate_linkedVersionId' => $array['undergraduate_linked_version_id'] ?? null,
            'graduate_linkedVersionId' => $array['graduate_linked_version_id'] ?? null,
            'post_graduate_linkedVersionId' => $array['post_graduate_linked_version_id'] ?? null,
            'created_at' => $array['created_at'] ?? null,
            'updated_at' => $array['updated_at'] ?? null,
        ];
        
        return $snakeCaseArray;
    }

    /**
     * Custom serialization for JSON responses
     */
    public function toJson($options = 0)
    {
        return json_encode($this->toArray(), $options);
    }

    public function user()
    {
        return $this->belongsTo(Users::class, 'user_id');
    }
} 