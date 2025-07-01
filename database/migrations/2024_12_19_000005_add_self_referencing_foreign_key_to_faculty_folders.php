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
        Schema::table('faculty_folders', function (Blueprint $table) {
            $table->foreign('parentFolderId')->references('id')->on('faculty_folders')->onDelete('cascade');
        });
    }

    /**
     * Reverse the migrations.
     *
     * @return void
     */
    public function down()
    {
        Schema::table('faculty_folders', function (Blueprint $table) {
            $table->dropForeign(['parentFolderId']);
        });
    }
}; 