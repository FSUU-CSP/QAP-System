<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up()
    {
        Schema::table('documentVersions', function (Blueprint $table) {
            if (!Schema::hasColumn('documentVersions', 'hostOrganizer')) {
                $table->string('hostOrganizer')->nullable()->after('location');
            }
            if (!Schema::hasColumn('documentVersions', 'eventDates')) {
                $table->string('eventDates')->nullable()->after('hostOrganizer');
            }
            if (!Schema::hasColumn('documentVersions', 'venue')) {
                $table->string('venue')->nullable()->after('eventDates');
            }
            if (!Schema::hasColumn('documentVersions', 'originalName')) {
                $table->string('originalName')->nullable()->after('url');
            }
        });

        Schema::table('documents', function (Blueprint $table) {
            if (!Schema::hasColumn('documents', 'hostOrganizer')) {
                $table->string('hostOrganizer')->nullable()->after('location');
            }
            if (!Schema::hasColumn('documents', 'eventDates')) {
                $table->string('eventDates')->nullable()->after('hostOrganizer');
            }
            if (!Schema::hasColumn('documents', 'venue')) {
                $table->string('venue')->nullable()->after('eventDates');
            }
        });
    }

    public function down()
    {
        Schema::table('documentVersions', function (Blueprint $table) {
            if (Schema::hasColumn('documentVersions', 'hostOrganizer')) {
                $table->dropColumn('hostOrganizer');
            }
            if (Schema::hasColumn('documentVersions', 'eventDates')) {
                $table->dropColumn('eventDates');
            }
            if (Schema::hasColumn('documentVersions', 'venue')) {
                $table->dropColumn('venue');
            }
            if (Schema::hasColumn('documentVersions', 'originalName')) {
                $table->dropColumn('originalName');
            }
        });

        Schema::table('documents', function (Blueprint $table) {
            if (Schema::hasColumn('documents', 'hostOrganizer')) {
                $table->dropColumn('hostOrganizer');
            }
            if (Schema::hasColumn('documents', 'eventDates')) {
                $table->dropColumn('eventDates');
            }
            if (Schema::hasColumn('documents', 'venue')) {
                $table->dropColumn('venue');
            }
        });
    }
};


