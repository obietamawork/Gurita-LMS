<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class IdsCounts extends Command
{
    protected $signature = 'research:ids-counts';

    protected $description = 'Output IDS occurrence and deduplication counts as JSON';

    public function handle(): int
    {
        $rows = DB::table('suspicious_activities')
            ->select(['activity_type', 'details'])
            ->get();

        $byType = [];
        $rowsByType = [];
        $total = 0;
        $rowCount = 0;

        foreach ($rows as $row) {
            $type = (string) $row->activity_type;
            if ($type === '') {
                continue;
            }

            $rowCount++;
            $rowsByType[$type] = ($rowsByType[$type] ?? 0) + 1;
            $details = json_decode($row->details ?? '{}', true) ?: [];
            $occurrences = max(1, (int) ($details['occurrence_count'] ?? 1));
            $byType[$type] = ($byType[$type] ?? 0) + $occurrences;
            $total += $occurrences;
        }

        ksort($byType);
        ksort($rowsByType);

        $compressionByType = [];
        foreach ($byType as $type => $occurrences) {
            $compressionByType[$type] = round($occurrences / max(1, $rowsByType[$type] ?? 0), 4);
        }

        $this->line((string) json_encode([
            'total' => $total,
            'row_count' => $rowCount,
            'dedup_compression_ratio' => $rowCount > 0 ? round($total / $rowCount, 4) : 0,
            'by_type' => $byType,
            'rows_by_type' => $rowsByType,
            'dedup_compression_ratio_by_type' => $compressionByType,
        ], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));

        return self::SUCCESS;
    }
}
