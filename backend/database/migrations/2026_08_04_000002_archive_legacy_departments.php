<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    private const CANONICAL_CODES = ['AKL', 'MPLB', 'PM', 'TKJT', 'DKV', 'BSN'];

    public function up(): void
    {
        $legacyIds = DB::table('departments')
            ->whereNotIn('code', self::CANONICAL_CODES)
            ->pluck('id');

        DB::table('classrooms')
            ->whereIn('department_id', $legacyIds)
            ->update(['is_active' => false, 'updated_at' => now()]);

        DB::table('departments')
            ->whereIn('id', $legacyIds)
            ->update([
                'is_active' => false,
                'deleted_at' => now(),
                'updated_at' => now(),
            ]);
    }

    public function down(): void
    {
        DB::table('departments')
            ->whereNotIn('code', self::CANONICAL_CODES)
            ->update(['deleted_at' => null, 'updated_at' => now()]);
    }
};
