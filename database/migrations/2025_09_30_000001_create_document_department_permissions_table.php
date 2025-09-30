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
        Schema::create('documentDepartmentPermissions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('documentId')->nullable(false);
            $table->foreign('documentId')->references('id')->on('documents');
            $table->uuid('departmentId')->nullable(false);
            $table->foreign('departmentId')->references('id')->on('departments');
            $table->dateTime('startDate')->nullable();
            $table->dateTime('endDate')->nullable();
            $table->boolean('isTimeBound')->default(false);
            $table->boolean('isAllowDownload')->default(false);
            $table->uuid('createdBy')->nullable(false);
            $table->foreign('createdBy')->references('id')->on('users');
            $table->string('modifiedBy')->nullable();
            $table->string('deletedBy')->nullable();
            $table->boolean('isDeleted')->default(false);
            $table->dateTime('createdDate')->nullable();
            $table->dateTime('modifiedDate')->nullable();
            $table->softDeletes()->nullable();
        });
    }

    /**
     * Reverse the migrations.
     *
     * @return void
     */
    public function down()
    {
        Schema::dropIfExists('documentDepartmentPermissions');
    }
};


