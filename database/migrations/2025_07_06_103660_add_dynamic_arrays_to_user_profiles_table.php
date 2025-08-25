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
        Schema::table('user_profiles', function (Blueprint $table) {
            // Dynamic arrays stored as JSON
            $table->json('qualifications')->nullable()->after('additional_notes');
            $table->json('teaching_fsuu')->nullable()->after('qualifications');
            $table->json('teaching_outside')->nullable()->after('teaching_fsuu');
        });
    }

    /**
     * Reverse the migrations.
     *
     * @return void
     */
    public function down()
    {
        Schema::table('user_profiles', function (Blueprint $table) {
            $table->dropColumn([
                'qualifications',
                'teaching_fsuu',
                'teaching_outside'
            ]);
        });
    }
};
