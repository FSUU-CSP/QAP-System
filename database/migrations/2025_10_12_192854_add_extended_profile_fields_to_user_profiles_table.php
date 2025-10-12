<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     *
     * @return void
     */
    public function up()
    {
        Schema::table('user_profiles', function (Blueprint $table) {
            // New JSON fields for extended profile sections
            $table->json('professional_experience')->nullable()->after('teaching_outside');
            $table->json('examinations_passed')->nullable()->after('professional_experience');
            $table->json('productive_scholarships')->nullable()->after('examinations_passed');
            $table->json('seminars_training')->nullable()->after('productive_scholarships');
            $table->json('honors_awards')->nullable()->after('seminars_training');
            $table->json('professional_organizations')->nullable()->after('honors_awards');
            $table->json('scholarship_activities')->nullable()->after('professional_organizations');
            $table->json('paper_presentations')->nullable()->after('scholarship_activities');
            $table->json('publications')->nullable()->after('paper_presentations');
            $table->json('community_on_campus')->nullable()->after('publications');
            $table->json('community_off_campus')->nullable()->after('community_on_campus');
            $table->json('subjects_taught')->nullable()->after('community_off_campus');
            $table->json('short_courses')->nullable()->after('subjects_taught');

            // Semester and School Year fields
            $table->string('semester')->nullable()->after('short_courses');
            $table->string('school_year')->nullable()->after('semester');
        });
    }

    /**
     * Reverse the migrations.
     *
     * @return void
     */
    public function down()
    {
        Schema::table('user_profiles', function (Blueprint $table) {
            $table->dropColumn([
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
                'semester',
                'school_year'
            ]);
        });
    }
};
