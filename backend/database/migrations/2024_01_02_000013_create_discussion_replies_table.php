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
        Schema::create('discussion_replies', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('discussion_id')->constrained('discussions')->onDelete('cascade');
            $table->foreignUuid('user_id')->constrained('users')->onDelete('cascade');
            $table->uuid('parent_id')->nullable();
            $table->longText('content');
            $table->boolean('is_solution')->default(false)->comment('Marked as the solution by teacher/author');
            $table->integer('upvotes_count')->default(0);
            $table->timestamps();
            $table->softDeletes();

            $table->index('discussion_id');
            $table->index('user_id');
            $table->index('parent_id');
            $table->index('is_solution');
        });

        // Add self-referencing foreign key after table creation
        Schema::table('discussion_replies', function (Blueprint $table) {
            $table->foreign('parent_id')
                ->references('id')
                ->on('discussion_replies')
                ->onDelete('cascade');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('discussion_replies');
    }
};
