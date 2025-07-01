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
        Schema::create('departments', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('name')->nullable(false);
            $table->text('description')->nullable();
            $table->string('code')->unique()->nullable(false); // e.g., 'CSP', 'NUR'
            $table->boolean('isActive')->default(true);
            $table->boolean('isDeleted')->default(false);
            $table->uuid('createdBy')->nullable(false);
            $table->uuid('modifiedBy')->nullable(false);
            $table->string('deletedBy')->nullable();
            $table->dateTime('createdDate');
            $table->dateTime('modifiedDate');
            $table->softDeletes()->nullable();
            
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
        Schema::dropIfExists('departments');
    }
}; 