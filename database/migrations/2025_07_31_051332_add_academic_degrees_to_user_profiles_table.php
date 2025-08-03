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
            // Undergraduate fields
            $table->string('undergraduate_degree')->nullable()->after('civil_status');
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
                'graduate_special_order'
            ]);
        });
    }
};
