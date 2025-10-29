<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('user_profiles', function (Blueprint $table) {
            $table->uuid('undergraduate_linked_version_id')->nullable()->after('undergraduate_degree_hyperlink');
            $table->uuid('graduate_linked_version_id')->nullable()->after('undergraduate_linked_version_id');
            $table->uuid('post_graduate_linked_version_id')->nullable()->after('graduate_linked_version_id');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('user_profiles', function (Blueprint $table) {
            $table->dropColumn([
                'undergraduate_linked_version_id',
                'graduate_linked_version_id',
                'post_graduate_linked_version_id',
            ]);
        });
    }
};


