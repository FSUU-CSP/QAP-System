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
            // Hyperlink settings
            $table->string('undergraduate_degree_hyperlink')->nullable()->after('additional_notes');
            $table->string('graduate_degree_hyperlink')->nullable()->after('undergraduate_degree_hyperlink');
            $table->string('post_graduate_degree_hyperlink')->nullable()->after('graduate_degree_hyperlink');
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
                'undergraduate_degree_hyperlink',
                'graduate_degree_hyperlink',
                'post_graduate_degree_hyperlink'
            ]);
        });
    }
};
