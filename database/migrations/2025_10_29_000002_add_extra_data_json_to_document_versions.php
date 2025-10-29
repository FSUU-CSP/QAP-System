<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up()
    {
        Schema::table('documentVersions', function (Blueprint $table) {
            if (!Schema::hasColumn('documentVersions', 'extraData')) {
                $table->json('extraData')->nullable()->after('venue');
            }
        });
    }

    public function down()
    {
        Schema::table('documentVersions', function (Blueprint $table) {
            if (Schema::hasColumn('documentVersions', 'extraData')) {
                $table->dropColumn('extraData');
            }
        });
    }
};


