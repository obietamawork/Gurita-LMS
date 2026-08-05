<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class ResetIdsEvidence extends Command
{
    protected $signature = 'research:reset-ids {--force : Confirm the local/testing reset}';

    protected $description = 'Truncate IDS experiment tables in local/testing only';

    public function handle(): int
    {
        if (!app()->environment(['local', 'testing'])) {
            $this->error('IDS evidence reset is disabled outside local/testing.');
            return self::FAILURE;
        }

        if (!$this->option('force')) {
            $this->error('Pass --force to confirm this destructive local/testing reset.');
            return self::FAILURE;
        }

        $tables = [
            'ids_action_logs',
            'suspicious_activities',
            'security_events',
            'failed_login_attempts',
            'ai_blocked_attempts',
        ];

        foreach ($tables as $table) {
            if (Schema::hasTable($table)) {
                DB::table($table)->truncate();
                $this->line("truncated {$table}");
            }
        }

        return self::SUCCESS;
    }
}
