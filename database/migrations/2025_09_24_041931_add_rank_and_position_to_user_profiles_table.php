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
            if (!Schema::hasColumn('user_profiles', 'rank')) {
                $table->string('rank')->nullable()->after('phone_number');
            }
            if (!Schema::hasColumn('user_profiles', 'position')) {
                $table->string('position')->nullable()->after('rank');
            }
        });

        // Backfill: if old combined column exists, copy to position as a best-effort default
        if (Schema::hasColumn('user_profiles', 'rank_position')) {
            \DB::statement("UPDATE user_profiles SET position = COALESCE(position, rank_position) WHERE rank_position IS NOT NULL");
        }
    }

    /**
     * Reverse the migrations.
     *
     * @return void
     */
    public function down()
    {
        Schema::table('user_profiles', function (Blueprint $table) {
            if (Schema::hasColumn('user_profiles', 'position')) {
                $table->dropColumn('position');
            }
            if (Schema::hasColumn('user_profiles', 'rank')) {
                $table->dropColumn('rank');
            }
        });
    }
};
