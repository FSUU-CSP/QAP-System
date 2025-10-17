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
            // Check if the column exists before trying to drop it
            if (Schema::hasColumn('user_profiles', 'degree_hyperlink_url')) {
                $table->dropColumn('degree_hyperlink_url');
            }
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
            $table->string('degree_hyperlink_url')->nullable()->after('post_graduate_degree_hyperlink');
        });
    }
};
