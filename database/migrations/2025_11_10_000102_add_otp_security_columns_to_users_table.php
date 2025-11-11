<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            if (!Schema::hasColumn('users', 'verification_attempts')) {
                $table->unsignedSmallInteger('verification_attempts')->default(0)->after('verification_expires_at');
            }
            if (!Schema::hasColumn('users', 'last_verification_sent_at')) {
                $table->timestamp('last_verification_sent_at')->nullable()->after('verification_attempts');
            }
            if (!Schema::hasColumn('users', 'terms_accepted_at')) {
                $table->timestamp('terms_accepted_at')->nullable()->after('rejection_reason');
            }
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            if (Schema::hasColumn('users', 'verification_attempts')) {
                $table->dropColumn('verification_attempts');
            }
            if (Schema::hasColumn('users', 'last_verification_sent_at')) {
                $table->dropColumn('last_verification_sent_at');
            }
            if (Schema::hasColumn('users', 'terms_accepted_at')) {
                $table->dropColumn('terms_accepted_at');
            }
        });
    }
};


