<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;

class CleanAuditLogs extends Command
{
    protected $signature = 'audit:clean
        {--days= : Override retention days from config}
        {--dry-run : Preview records without deleting them}
        {--table=all : all|request_audit|login_audit|activity|security_events|failed_logins}';

    protected $description = 'Delete audit and security logs older than the configured retention period';

    public function handle(): int
    {
        $retentionDays = (int) ($this->option('days') ?? config('security.audit.retention_days', 365));
        if ($retentionDays < 1) {
            $this->error('Retention days must be at least 1.');
            return self::INVALID;
        }

        $tables = [
            'request_audit' => 'audit.activity_logs',
            'login_audit' => 'audit.login_attempts',
            'activity' => 'activity_log',
            'security_events' => 'security_events',
            'failed_logins' => 'failed_login_attempts',
        ];
        $selection = (string) $this->option('table');

        if ($selection !== 'all' && !array_key_exists($selection, $tables)) {
            $this->error('Unknown table selector. Use: ' . implode(', ', array_merge(['all'], array_keys($tables))));
            return self::INVALID;
        }

        $dryRun = (bool) $this->option('dry-run');
        $cutoff = now()->subDays($retentionDays);
        $selectedTables = $selection === 'all' ? $tables : [$selection => $tables[$selection]];
        $total = 0;

        $this->info("Retention: {$retentionDays} days; cutoff: {$cutoff->toIso8601String()}");

        foreach ($selectedTables as $alias => $table) {
            if (!Schema::hasTable($table)) {
                $this->warn("{$alias}: table {$table} is absent; skipped");
                continue;
            }

            // ASVS V16.4.2: audit.* tables are append-only for the app's
            // normal runtime role (gurita_app has no DELETE there by
            // design), so this operator-triggered retention purge runs
            // through the admin connection instead.
            $query = DB::connection('pgsql_admin')->table($table)->where('created_at', '<', $cutoff);
            $count = (clone $query)->count();
            $this->line("{$alias}: {$count} record(s)");

            if (!$dryRun && $count > 0) {
                $query->delete();
            }

            $total += $count;
        }

        Log::info('Audit retention task completed', [
            'dry_run' => $dryRun,
            'retention_days' => $retentionDays,
            'selected_table' => $selection,
            'records' => $total,
        ]);

        $this->info($dryRun ? "Dry run: {$total} record(s) would be deleted." : "Deleted {$total} record(s).");
        return self::SUCCESS;
    }
}
