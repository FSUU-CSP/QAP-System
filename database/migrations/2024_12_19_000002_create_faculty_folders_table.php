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
        Schema::create('faculty_folders', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('name')->nullable(false);
            $table->text('description')->nullable();
            $table->uuid('departmentId')->nullable(false);
            $table->uuid('parentFolderId')->nullable(); // For nested folders
            $table->enum('folderType', ['department', 'faculty', 'individual'])->default('department');
            $table->uuid('assignedUserId')->nullable(); // For individual faculty folders
            $table->string('path')->nullable(); // Full path like "CSP/Faculties/Pereyra"
            $table->boolean('isActive')->default(true);
            $table->boolean('isDeleted')->default(false);
            $table->uuid('createdBy')->nullable(false);
            $table->uuid('modifiedBy')->nullable(false);
            $table->string('deletedBy')->nullable();
            $table->dateTime('createdDate');
            $table->dateTime('modifiedDate');
            $table->softDeletes()->nullable();
            
            $table->foreign('departmentId')->references('id')->on('departments');
            $table->foreign('assignedUserId')->references('id')->on('users');
            $table->foreign('createdBy')->references('id')->on('users');
            $table->foreign('modifiedBy')->references('id')->on('users');
        });
    }

    /**
     * Reverse the migrations.
     *
     * @return void
     */
    public function down()
    {
        Schema::dropIfExists('faculty_folders');
    }
}; 