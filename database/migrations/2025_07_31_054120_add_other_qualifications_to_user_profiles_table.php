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
            // Other Qualifications - Row 1
            $table->string('other_qualification_1_title')->nullable()->after('graduate_special_order');
            $table->string('other_qualification_1_school')->nullable()->after('other_qualification_1_title');
            $table->string('other_qualification_1_year')->nullable()->after('other_qualification_1_school');
            
            // Other Qualifications - Row 2
            $table->string('other_qualification_2_title')->nullable()->after('other_qualification_1_year');
            $table->string('other_qualification_2_school')->nullable()->after('other_qualification_2_title');
            $table->string('other_qualification_2_year')->nullable()->after('other_qualification_2_school');
            
            // Other Qualifications - Row 3
            $table->string('other_qualification_3_title')->nullable()->after('other_qualification_2_year');
            $table->string('other_qualification_3_school')->nullable()->after('other_qualification_3_title');
            $table->string('other_qualification_3_year')->nullable()->after('other_qualification_3_school');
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
                'other_qualification_1_title',
                'other_qualification_1_school',
                'other_qualification_1_year',
                'other_qualification_2_title',
                'other_qualification_2_school',
                'other_qualification_2_year',
                'other_qualification_3_title',
                'other_qualification_3_school',
                'other_qualification_3_year'
            ]);
        });
    }
};
