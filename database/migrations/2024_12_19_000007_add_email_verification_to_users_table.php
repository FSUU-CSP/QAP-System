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
        Schema::table('users', function (Blueprint $table) {
            $table->string('verification_code', 6)->nullable()->after('emailConfirmed');
            $table->timestamp('verification_expires_at')->nullable()->after('verification_code');
            $table->timestamp('email_verified_at')->nullable()->after('verification_expires_at');
            $table->enum('status', ['pending', 'verified', 'approved', 'active'])->default('pending')->after('email_verified_at');
            $table->text('rejection_reason')->nullable()->after('status');
        });
    }

    /**
     * Reverse the migrations.
     *
     * @return void
     */
    public function down()
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn([
                'verification_code',
                'verification_expires_at',
                'email_verified_at',
                'status',
                'rejection_reason'
            ]);
        });
    }
};
