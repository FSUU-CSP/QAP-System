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
        // Add isAllowUploadOwnVersion to documentUserPermissions table
        Schema::table('documentUserPermissions', function (Blueprint $table) {
            $table->boolean('isAllowUploadOwnVersion')->default(false)->after('isAllowDownload');
        });

        // Add isAllowUploadOwnVersion to documentRolePermissions table
        Schema::table('documentRolePermissions', function (Blueprint $table) {
            $table->boolean('isAllowUploadOwnVersion')->default(false)->after('isAllowDownload');
        });
    }

    /**
     * Reverse the migrations.
     *
     * @return void
     */
    public function down()
    {
        // Remove isAllowUploadOwnVersion from documentUserPermissions table
        Schema::table('documentUserPermissions', function (Blueprint $table) {
            $table->dropColumn('isAllowUploadOwnVersion');
        });

        // Remove isAllowUploadOwnVersion from documentRolePermissions table
        Schema::table('documentRolePermissions', function (Blueprint $table) {
            $table->dropColumn('isAllowUploadOwnVersion');
        });
    }
};
