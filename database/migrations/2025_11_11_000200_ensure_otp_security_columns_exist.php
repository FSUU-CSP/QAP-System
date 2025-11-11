<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Add columns if they don't exist (idempotent safety on production servers)
        Schema::table('users', function (Blueprint $table) {
            if (!Schema::hasColumn('users', 'verification_attempts')) {
                $table->integer('verification_attempts')->default(0);
            }
            if (!Schema::hasColumn('users', 'last_verification_sent_at')) {
                $table->timestamp('last_verification_sent_at')->nullable();
            }
            if (!Schema::hasColumn('users', 'terms_accepted_at')) {
                $table->timestamp('terms_accepted_at')->nullable();
            }
            if (!Schema::hasColumn('users', 'two_factor_secret')) {
                $table->string('two_factor_secret')->nullable();
            }
            if (!Schema::hasColumn('users', 'two_factor_confirmed_at')) {
                $table->timestamp('two_factor_confirmed_at')->nullable();
            }
        });
    }

    public function down(): void
    {
        // Best-effort cleanup; guarded by hasColumn checks to avoid errors without doctrine/dbal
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
            if (Schema::hasColumn('users', 'two_factor_secret')) {
                $table->dropColumn('two_factor_secret');
            }
            if (Schema::hasColumn('users', 'two_factor_confirmed_at')) {
                $table->dropColumn('two_factor_confirmed_at');
            }
        });
    }
};


