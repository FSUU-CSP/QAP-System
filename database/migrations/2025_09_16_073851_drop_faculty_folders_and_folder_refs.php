<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Run the migrations.
     *
     * @return void
     */
    public function up()
    {
        // documents.folderId → drop FK then column (if present)
        if (Schema::hasTable('documents') && Schema::hasColumn('documents', 'folderId')) {
            try { DB::statement('ALTER TABLE documents DROP FOREIGN KEY documents_folderid_foreign'); } catch (\Throwable $e) {}
            try { DB::statement('ALTER TABLE documents DROP FOREIGN KEY documents_folder_id_foreign'); } catch (\Throwable $e) {}
            Schema::table('documents', function (Blueprint $table) {
                if (Schema::hasColumn('documents', 'folderId')) {
                    $table->dropColumn('folderId');
                }
            });
        }

        // task_assignments.folderId → drop FK then column (if present)
        if (Schema::hasTable('task_assignments') && Schema::hasColumn('task_assignments', 'folderId')) {
            try { DB::statement('ALTER TABLE task_assignments DROP FOREIGN KEY task_assignments_folderid_foreign'); } catch (\Throwable $e) {}
            try { DB::statement('ALTER TABLE task_assignments DROP FOREIGN KEY task_assignments_folder_id_foreign'); } catch (\Throwable $e) {}
            Schema::table('task_assignments', function (Blueprint $table) {
                if (Schema::hasColumn('task_assignments', 'folderId')) {
                    $table->dropColumn('folderId');
                }
            });
        }

        // drop faculty_folders table if exists
        if (Schema::hasTable('faculty_folders')) {
            Schema::drop('faculty_folders');
        }
    }

    /**
     * Reverse the migrations.
     *
     * @return void
     */
    public function down()
    {
        // recreate minimal faculty_folders table so rollback works
        if (!Schema::hasTable('faculty_folders')) {
            Schema::create('faculty_folders', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->string('name');
                $table->text('description')->nullable();
                $table->uuid('departmentId')->nullable();
                $table->uuid('parentFolderId')->nullable();
                $table->string('path')->nullable();
                $table->boolean('isActive')->default(true);
                $table->boolean('isDeleted')->default(false);
                $table->timestamp('createdDate')->nullable();
                $table->timestamp('modifiedDate')->nullable();
                $table->softDeletes();
            });
        }

        // add back folderId columns (without FKs)
        if (Schema::hasTable('documents') && !Schema::hasColumn('documents', 'folderId')) {
            Schema::table('documents', function (Blueprint $table) {
                $table->uuid('folderId')->nullable()->after('categoryId');
            });
        }
        if (Schema::hasTable('task_assignments') && !Schema::hasColumn('task_assignments', 'folderId')) {
            Schema::table('task_assignments', function (Blueprint $table) {
                $table->uuid('folderId')->nullable()->after('documentId');
            });
        }
    }
};
