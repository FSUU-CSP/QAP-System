<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up()
    {
        Schema::create('documentPublicAuditLogs', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('documentId');
            $table->string('operationName', 50);
            $table->string('ip', 64)->nullable();
            $table->text('userAgent')->nullable();
            $table->string('token', 191)->nullable();
            $table->dateTime('createdDate');
        });
    }

    public function down()
    {
        Schema::dropIfExists('documentPublicAuditLogs');
    }
};


