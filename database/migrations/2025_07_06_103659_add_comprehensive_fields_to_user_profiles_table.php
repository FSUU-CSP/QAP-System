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
            // Basic fields that are missing (name already exists)
            $table->string('email')->nullable()->after('name');
            $table->string('phoneNumber')->nullable()->after('email');
            
            // Undergraduate fields
            $table->string('undergraduate_degree')->nullable()->after('profile_picture');
            $table->string('undergraduate_major_minor')->nullable()->after('undergraduate_degree');
            $table->string('undergraduate_school')->nullable()->after('undergraduate_major_minor');
            $table->string('undergraduate_year_graduated')->nullable()->after('undergraduate_school');
            $table->string('undergraduate_awards')->nullable()->after('undergraduate_year_graduated');
            $table->string('undergraduate_special_order')->nullable()->after('undergraduate_awards');
            
            // Graduate fields
            $table->string('graduate_degree')->nullable()->after('undergraduate_special_order');
            $table->string('graduate_major_minor')->nullable()->after('graduate_degree');
            $table->string('graduate_school')->nullable()->after('graduate_major_minor');
            $table->string('graduate_year_graduated')->nullable()->after('graduate_school');
            $table->string('graduate_awards')->nullable()->after('graduate_year_graduated');
            $table->string('graduate_special_order')->nullable()->after('graduate_awards');
            
            // Post Graduate fields
            $table->string('post_graduate_degree')->nullable()->after('graduate_special_order');
            $table->string('post_graduate_major_minor')->nullable()->after('post_graduate_degree');
            $table->string('post_graduate_school')->nullable()->after('post_graduate_major_minor');
            $table->string('post_graduate_year_graduated')->nullable()->after('post_graduate_school');
            $table->string('post_graduate_awards')->nullable()->after('post_graduate_year_graduated');
            $table->string('post_graduate_special_order')->nullable()->after('post_graduate_awards');
            
            // Additional fields
            $table->text('additional_notes')->nullable()->after('post_graduate_special_order');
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
                'email', 
                'phoneNumber',
                'undergraduate_degree',
                'undergraduate_major_minor',
                'undergraduate_school',
                'undergraduate_year_graduated',
                'undergraduate_awards',
                'undergraduate_special_order',
                'graduate_degree',
                'graduate_major_minor',
                'graduate_school',
                'graduate_year_graduated',
                'graduate_awards',
                'graduate_special_order',
                'post_graduate_degree',
                'post_graduate_major_minor',
                'post_graduate_school',
                'post_graduate_year_graduated',
                'post_graduate_awards',
                'post_graduate_special_order',
                'additional_notes'
            ]);
        });
    }
};
