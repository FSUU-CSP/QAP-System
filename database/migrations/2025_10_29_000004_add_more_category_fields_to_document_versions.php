<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('documentVersions', function (Blueprint $table) {
            // Professional Experience
            $table->string('peInstitution')->nullable();
            $table->string('peDates')->nullable();
            $table->string('peYears')->nullable();
            // Other Credentials / Qualifications
            $table->string('ocSchoolAttended')->nullable();
            $table->string('ocYearDate')->nullable();
            // Community Involvement - On Campus
            $table->string('ciOnRole')->nullable();
            $table->string('ciOnInclusiveDates')->nullable();
            // Community Involvement - Off Campus
            $table->string('ciOffAgencyOrganization')->nullable();
            $table->string('ciOffNatureOfActivity')->nullable();
            $table->string('ciOffInclusiveDates')->nullable();
            // Research
            $table->string('resConferenceOrganizer')->nullable();
            $table->string('resVenueDate')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('documentVersions', function (Blueprint $table) {
            $table->dropColumn([
                'peInstitution','peDates','peYears',
                'ocSchoolAttended','ocYearDate',
                'ciOnRole','ciOnInclusiveDates',
                'ciOffAgencyOrganization','ciOffNatureOfActivity','ciOffInclusiveDates',
                'resConferenceOrganizer','resVenueDate'
            ]);
        });
    }
};


