<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up()
    {
        Schema::table('documentVersions', function (Blueprint $table) {
            if (!Schema::hasColumn('documentVersions', 'torDegree')) {
                $table->string('torDegree')->nullable()->after('originalName');
            }
            if (!Schema::hasColumn('documentVersions', 'torMinorMajor')) {
                $table->string('torMinorMajor')->nullable()->after('torDegree');
            }
            if (!Schema::hasColumn('documentVersions', 'torSchoolAttended')) {
                $table->string('torSchoolAttended')->nullable()->after('torMinorMajor');
            }
            if (!Schema::hasColumn('documentVersions', 'torYearGraduated')) {
                $table->string('torYearGraduated')->nullable()->after('torSchoolAttended');
            }
            if (!Schema::hasColumn('documentVersions', 'torAwardsReceived')) {
                $table->string('torAwardsReceived')->nullable()->after('torYearGraduated');
            }
            if (!Schema::hasColumn('documentVersions', 'torSpecialOrderNumber')) {
                $table->string('torSpecialOrderNumber')->nullable()->after('torAwardsReceived');
            }

            if (!Schema::hasColumn('documentVersions', 'creTitle')) {
                $table->string('creTitle')->nullable()->after('torSpecialOrderNumber');
            }
            if (!Schema::hasColumn('documentVersions', 'creDesignation')) {
                $table->string('creDesignation')->nullable()->after('creTitle');
            }
            if (!Schema::hasColumn('documentVersions', 'creInclusiveDates')) {
                $table->string('creInclusiveDates')->nullable()->after('creDesignation');
            }
            if (!Schema::hasColumn('documentVersions', 'creVenue')) {
                $table->string('creVenue')->nullable()->after('creInclusiveDates');
            }
        });
    }

    public function down()
    {
        Schema::table('documentVersions', function (Blueprint $table) {
            foreach ([
                'torDegree','torMinorMajor','torSchoolAttended','torYearGraduated','torAwardsReceived','torSpecialOrderNumber',
                'creTitle','creDesignation','creInclusiveDates','creVenue'
            ] as $col) {
                if (Schema::hasColumn('documentVersions', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};


