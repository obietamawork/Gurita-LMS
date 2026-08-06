<?php

namespace App\Console\Commands;

use App\Models\Enrollment;
use Illuminate\Console\Command;

class BackfillCompletedEnrollments extends Command
{
    protected $signature = 'enrollments:backfill-completed
        {--dry-run : Preview the affected rows without updating them}';

    protected $description = 'One-off backfill: mark active enrollments that already reached 100% progress as completed. '
        . 'Run once before the dashboard starts trusting status=completed as the sole "Kursus Selesai" signal.';

    public function handle(): int
    {
        $dryRun = (bool) $this->option('dry-run');

        $query = Enrollment::query()
            ->where('status', 'active')
            ->where('progress', '>=', 100);

        $count = (clone $query)->count();
        $this->info("Enrollments with progress >= 100 still marked active: {$count}");

        if ($count === 0) {
            $this->info('Nothing to backfill.');
            return self::SUCCESS;
        }

        if ($dryRun) {
            $this->info('Dry run: no rows updated.');
            return self::SUCCESS;
        }

        $updated = $query->update([
            'status' => 'completed',
            'completed_at' => now(),
            'updated_at' => now(),
        ]);

        $this->info("Updated {$updated} enrollment(s) to status=completed.");
        return self::SUCCESS;
    }
}
