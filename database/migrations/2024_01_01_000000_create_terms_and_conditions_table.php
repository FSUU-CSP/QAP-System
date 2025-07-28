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
        Schema::create('terms_and_conditions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->text('content');
            $table->boolean('isActive')->default(true);
            $table->uuid('createdBy')->nullable();
            $table->uuid('modifiedBy')->nullable();
            $table->timestamp('createdDate')->nullable();
            $table->timestamp('modifiedDate')->nullable();
            $table->boolean('isDeleted')->default(false);
        });
    }

    /**
     * Reverse the migrations.
     *
     * @return void
     */
    public function down()
    {
        Schema::dropIfExists('terms_and_conditions');
    }
}; 