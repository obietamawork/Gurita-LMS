<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Align the database with the grading API, which accepts numeric scores.
     */
    public function up(): void
    {
        Schema::table('submissions', function (Blueprint $table) {
            $table->decimal('score', 8, 2)->nullable()->change();
        });
    }

    /**
     * Rolling back intentionally rounds fractional values to the legacy schema.
     */
    public function down(): void
    {
        if (DB::getDriverName() === 'pgsql') {
            DB::statement('ALTER TABLE submissions ALTER COLUMN score TYPE INTEGER USING ROUND(score)::INTEGER');

            return;
        }

        Schema::table('submissions', function (Blueprint $table) {
            $table->integer('score')->nullable()->change();
        });
    }
};
