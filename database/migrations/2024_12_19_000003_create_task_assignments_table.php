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
        Schema::create('task_assignments', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('title')->nullable(false);
            $table->text('description')->nullable();
            $table->uuid('documentId')->nullable(false);
            $table->uuid('assignedToUserId')->nullable(false);
            $table->uuid('assignedByUserId')->nullable(false);
            $table->uuid('folderId')->nullable(false);
            $table->enum('status', ['pending', 'in_progress', 'completed', 'overdue'])->default('pending');
            $table->dateTime('dueDate')->nullable();
            $table->dateTime('completedDate')->nullable();
            $table->text('notes')->nullable();
            $table->boolean('isActive')->default(true);
            $table->boolean('isDeleted')->default(false);
            $table->uuid('createdBy')->nullable(false);
            $table->uuid('modifiedBy')->nullable(false);
            $table->string('deletedBy')->nullable();
            $table->dateTime('createdDate');
            $table->dateTime('modifiedDate');
            $table->softDeletes()->nullable();
            
            $table->foreign('documentId')->references('id')->on('documents');
            $table->foreign('assignedToUserId')->references('id')->on('users');
            $table->foreign('assignedByUserId')->references('id')->on('users');
            $table->foreign('folderId')->references('id')->on('faculty_folders');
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
        Schema::dropIfExists('task_assignments');
    }
}; 