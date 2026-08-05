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
        Schema::create('questions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('quiz_id')->constrained('quizzes')->onDelete('cascade');
            $table->enum('type', ['multiple_choice', 'multiple_answer', 'true_false', 'short_answer', 'essay'])->default('multiple_choice');
            $table->text('question');
            $table->text('explanation')->nullable()->comment('Explanation shown after answering');
            $table->json('options')->nullable()->comment('Array of options for MC questions');
            $table->json('correct_answer')->nullable()->comment('Correct answer(s)');
            $table->integer('points')->default(1);
            $table->integer('order')->default(0);
            $table->string('image')->nullable();
            $table->boolean('is_required')->default(true);
            $table->timestamps();
            $table->softDeletes();

            $table->index(['quiz_id', 'order']);
            $table->index('type');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('questions');
    }
};
