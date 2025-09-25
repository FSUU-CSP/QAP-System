<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up()
    {
        Schema::table('documentComments', function (Blueprint $table) {
            if (!Schema::hasColumn('documentComments', 'versionId')) {
                $table->uuid('versionId')->nullable()->after('documentId');
                $table->foreign('versionId')->references('id')->on('documentVersions');
            }
        });
    }

    public function down()
    {
        Schema::table('documentComments', function (Blueprint $table) {
            if (Schema::hasColumn('documentComments', 'versionId')) {
                $table->dropForeign(['versionId']);
                $table->dropColumn('versionId');
            }
        });
    }
};


