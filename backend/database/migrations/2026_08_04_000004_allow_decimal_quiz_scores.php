<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Preserve fractional scores produced when teacher and AI scores are combined.
     */
    public function up(): void
    {
        Schema::table('quiz_attempts', function (Blueprint $table) {
            $table->decimal('score', 8, 2)->nullable()->change();
            $table->decimal('ai_score', 8, 2)->nullable()->change();
            $table->decimal('manual_score', 8, 2)->nullable()->change();
        });
    }

    /**
     * Rolling back intentionally rounds fractional values to the legacy schema.
     */
    public function down(): void
    {
        if (DB::getDriverName() === 'pgsql') {
            DB::statement('ALTER TABLE quiz_attempts ALTER COLUMN score TYPE INTEGER USING ROUND(score)::INTEGER');
            DB::statement('ALTER TABLE quiz_attempts ALTER COLUMN ai_score TYPE INTEGER USING ROUND(ai_score)::INTEGER');
            DB::statement('ALTER TABLE quiz_attempts ALTER COLUMN manual_score TYPE INTEGER USING ROUND(manual_score)::INTEGER');

            return;
        }

        Schema::table('quiz_attempts', function (Blueprint $table) {
            $table->integer('score')->nullable()->change();
            $table->integer('ai_score')->nullable()->change();
            $table->integer('manual_score')->nullable()->change();
        });
    }
};
