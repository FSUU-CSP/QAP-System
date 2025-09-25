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
        // Use raw SQL to reorder columns without requiring doctrine/dbal
        try {
            if (Schema::hasColumn('user_profiles', 'rank')) {
                \DB::statement('ALTER TABLE user_profiles MODIFY COLUMN rank VARCHAR(255) NULL AFTER user_id');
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
        // No-op: leaving the order as-is on rollback is harmless
    }
};
