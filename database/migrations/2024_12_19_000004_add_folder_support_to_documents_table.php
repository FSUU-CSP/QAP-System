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
        Schema::table('documents', function (Blueprint $table) {
            $table->uuid('folderId')->nullable()->after('categoryId');
            $table->uuid('assignedToUserId')->nullable()->after('folderId');
            $table->enum('documentType', ['file', 'folder'])->default('file')->after('assignedToUserId');
            $table->string('fileSize')->nullable()->after('documentType');
            $table->string('mimeType')->nullable()->after('fileSize');
            $table->boolean('isTaskDocument')->default(false)->after('mimeType');
            
            $table->foreign('folderId')->references('id')->on('faculty_folders');
            $table->foreign('assignedToUserId')->references('id')->on('users');
        });
    }

    /**
     * Reverse the migrations.
     *
     * @return void
     */
    public function down()
    {
        Schema::table('documents', function (Blueprint $table) {
            $table->dropForeign(['folderId']);
            $table->dropForeign(['assignedToUserId']);
            $table->dropColumn(['folderId', 'assignedToUserId', 'documentType', 'fileSize', 'mimeType', 'isTaskDocument']);
        });
    }
}; 