<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class ClearAiTestData extends Command
{
    /**
     * Usage examples:
     *   php artisan ai:test:clear
     *   php artisan ai:test:clear --dry-run
     *   php artisan ai:test:clear --yes
     */
    protected $signature = 'ai:test:clear
        {--dry-run : Preview counts without deleting anything}
        {--yes : Skip the interactive confirmation prompt}
        {--keep-recent=0 : Keep at most this many most-recent rows per table (0 means delete all)}';

    protected $description = 'Clear AI usage, blocked attempts, and IDS test data so the admin AI Monitoring page no longer shows stale harness entries';

    public function handle(): int
    {
        $dryRun = (bool) $this->option('dry-run');
        $keep = max(0, (int) $this->option('keep-recent'));

        $tables = [
            'ai_usage_logs' => 'Pencatatan penggunaan AI',
            'ai_blocked_attempts' => 'Konten AI yang diblokir',
            'ai_requests' => 'Antrian permintaan AI',
            'ai_rate_limits' => 'Pembatas laju AI',
        ];

        $tableRows = [];
        foreach ($tables as $table => $label) {
            if (!Schema::hasTable($table)) {
                $tableRows[] = [$table, $label, '-', 'tidak ada'];
                continue;
            }
            $count = DB::table($table)->count();
            $tableRows[] = [$table, $label, (string) $count, $count > 0 ? 'akan diproses' : 'kosong'];
        }

        $this->info('AI test-data clear report');
        $this->table(['Tabel', 'Keterangan', 'Jumlah baris', 'Status'], $tableRows);

        $hasData = false;
        foreach ($tableRows as $row) {
            if ($row[2] !== '-' && is_numeric($row[2]) && (int) $row[2] > 0) {
                $hasData = true;
                break;
            }
        }

        if (! $hasData) {
            $this->info('Tidak ada data test AI yang perlu dihapus.');
            return self::SUCCESS;
        }

        if ($dryRun) {
            $this->warn('Mode dry-run: tidak ada perubahan yang dilakukan.');
            return self::SUCCESS;
        }

        if (! $this->option('yes') && ! $this->confirm('Hapus seluruh data test AI di tabel-tabel di atas?', false)) {
            $this->info('Dibatalkan oleh pengguna.');
            return self::SUCCESS;
        }

        $deleted = 0;
        foreach (array_keys($tables) as $table) {
            if (!Schema::hasTable($table)) {
                continue;
            }
            $count = DB::table($table)->count();
            if ($count === 0) {
                continue;
            }
            if ($keep > 0) {
                $recent = DB::table($table)
                    ->orderByDesc('created_at')
                    ->limit($keep)
                    ->pluck('id');
                DB::table($table)
                    ->whereNotIn('id', $recent)
                    ->delete();
                $this->line("{$table}: dipertahankan {$keep} baris terbaru, sisanya dihapus");
            } else {
                DB::table($table)->truncate();
                $this->line("{$table}: {$count} baris dihapus");
                $deleted += $count;
            }
        }

        $this->info("Selesai. Total baris dihapus: {$deleted}");
        return self::SUCCESS;
    }
}
