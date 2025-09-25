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
        try {
            if (Schema::hasColumn('user_profiles', 'name')) {
                \DB::statement('ALTER TABLE user_profiles MODIFY COLUMN name VARCHAR(255) NULL AFTER user_id');
            }
            if (Schema::hasColumn('user_profiles', 'email')) {
                \DB::statement('ALTER TABLE user_profiles MODIFY COLUMN email VARCHAR(255) NULL AFTER name');
            }
            if (Schema::hasColumn('user_profiles', 'phone_number')) {
                \DB::statement('ALTER TABLE user_profiles MODIFY COLUMN phone_number VARCHAR(255) NULL AFTER email');
            }
            if (Schema::hasColumn('user_profiles', 'rank')) {
                \DB::statement('ALTER TABLE user_profiles MODIFY COLUMN rank VARCHAR(255) NULL AFTER phone_number');
            }
            if (Schema::hasColumn('user_profiles', 'position')) {
                \DB::statement('ALTER TABLE user_profiles MODIFY COLUMN position VARCHAR(255) NULL AFTER rank');
            }
        } catch (\Throwable $e) {
            // Ignore if the driver does not support column ordering; data remains intact
        }
    }

    /**
     * Reverse the migrations.
     *
     * @return void
     */
    public function down()
    {
        // No-op; keep ordering as-is on rollback
    }
};
