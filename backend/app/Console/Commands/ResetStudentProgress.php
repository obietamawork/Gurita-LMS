<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;

/**
 * Reset ALL students' progress system-wide while keeping course/module/lesson/
 * quiz/question/assignment structure, enrollment rows, and user accounts intact.
 *
 * This is deliberately NOT the same as ClearCourses: nothing about course
 * structure is deleted, students are not unenrolled, and user accounts are
 * never touched. It only wipes activity/attempt data and resets the
 * progress-tracking columns on enrollments back to their "fresh" state.
 *
 * Tables affected:
 *   - quiz_attempts    -> all rows deleted
 *   - question_answers -> all rows deleted, ONLY if the table actually exists
 *                          (QuizAttempt::answers()/Question::answers() reference
 *                          a QuestionAnswer model that has no migration backing
 *                          it as of this writing; guarded with Schema::hasTable)
 *   - lesson_progress  -> all rows deleted
 *   - submissions      -> all rows deleted; any files referenced in the `files`
 *                          JSON column are removed from the `public` disk first
 *   - enrollments      -> NOT deleted. progress/grade/certificate_issued/
 *                          certificate_url/completed_at are reset in place, and
 *                          status is flipped from 'completed' back to 'active'
 *                          (cancelled/expired rows are left untouched)
 */
class ResetStudentProgress extends Command
{
    protected $signature = 'progress:reset-all
        {--dry-run : Tampilkan ringkasan tanpa melakukan perubahan}
        {--yes : Lewati konfirmasi interaktif}';

    protected $description = 'Reset progres seluruh siswa di SEMUA course (percobaan kuis, progres materi, submission tugas, statistik enrollment) tanpa menghapus struktur course atau data enrollment';

    /** @var string[] Tables that must exist for this command to make sense. */
    private array $requiredTables = [
        'quiz_attempts',
        'lesson_progress',
        'submissions',
        'enrollments',
    ];

    public function handle(): int
    {
        $dryRun = (bool) $this->option('dry-run');

        foreach ($this->requiredTables as $table) {
            if (! Schema::hasTable($table)) {
                $this->error("Tabel {$table} tidak ditemukan di database.");

                return self::FAILURE;
            }
        }

        $counts = $this->collectCounts();

        $this->info('Ringkasan data progres siswa yang akan direset (SEMUA course)');
        $this->table(
            ['Tabel', 'Aksi', 'Jumlah baris'],
            collect($counts)
                ->map(fn ($row, $table) => [$table, $row['action'], (string) $row['count']])
                ->values()
                ->all()
        );

        $total = (int) collect($counts)->sum('count');
        if ($total === 0) {
            $this->info('Tidak ada data progres siswa yang perlu direset.');

            return self::SUCCESS;
        }

        if ($dryRun) {
            $this->warn('Mode dry-run: tidak ada perubahan yang dilakukan.');

            return self::SUCCESS;
        }

        if (! $this->option('yes')
            && ! $this->confirm(
                'Reset SELURUH progres siswa (percobaan kuis, progres materi, submission tugas, dan '
                . 'statistik enrollment seperti persentase progres/nilai/sertifikat) di SEMUA course? '
                . 'Struktur course/modul/materi/kuis/tugas, data enrollment (siswa tetap terdaftar), '
                . 'dan akun pengguna TIDAK akan dihapus. Tindakan ini tidak dapat dibatalkan.',
                false
            )
        ) {
            $this->info('Dibatalkan oleh pengguna.');

            return self::SUCCESS;
        }

        $result = DB::transaction(fn () => $this->executeReset());

        $this->info('Selesai. Ringkasan perubahan:');
        $this->table(
            ['Tabel / Aksi', 'Jumlah baris'],
            collect($result)
                ->map(fn ($count, $label) => [$label, (string) $count])
                ->values()
                ->all()
        );

        return self::SUCCESS;
    }

    /** @return array<string,array{action:string,count:int}> */
    private function collectCounts(): array
    {
        $counts = [];

        $counts['quiz_attempts'] = [
            'action' => 'Hapus semua baris',
            'count' => DB::table('quiz_attempts')->count(),
        ];

        if (Schema::hasTable('question_answers')) {
            $counts['question_answers'] = [
                'action' => 'Hapus semua baris',
                'count' => DB::table('question_answers')->count(),
            ];
        }

        $counts['lesson_progress'] = [
            'action' => 'Hapus semua baris',
            'count' => DB::table('lesson_progress')->count(),
        ];

        $counts['submissions'] = [
            'action' => 'Hapus semua baris + file lampiran di storage',
            'count' => DB::table('submissions')->count(),
        ];

        $counts['enrollments'] = [
            'action' => 'Reset progres/nilai/sertifikat; status completed->active',
            'count' => DB::table('enrollments')->count(),
        ];

        return $counts;
    }

    /** @return array<string,int> */
    private function executeReset(): array
    {
        $result = [];

        $result['quiz_attempts'] = DB::table('quiz_attempts')->delete();

        if (Schema::hasTable('question_answers')) {
            $result['question_answers'] = DB::table('question_answers')->delete();
        }

        $result['lesson_progress'] = DB::table('lesson_progress')->delete();

        [$filesDeleted, $submissionsDeleted] = $this->deleteSubmissions();
        $result['file lampiran submission dihapus dari storage'] = $filesDeleted;
        $result['submissions'] = $submissionsDeleted;

        $result['enrollments (direset)'] = $this->resetEnrollments();

        return $result;
    }

    /**
     * Remove any files referenced by submissions before deleting the rows.
     * File deletion failures are swallowed (try/catch) so a missing/orphaned
     * file on disk never aborts the surrounding DB transaction.
     *
     * @return array{0:int,1:int} [files deleted, rows deleted]
     */
    private function deleteSubmissions(): array
    {
        $filesDeleted = 0;

        DB::table('submissions')
            ->select('id', 'files')
            ->orderBy('id')
            ->chunk(200, function ($rows) use (&$filesDeleted) {
                foreach ($rows as $row) {
                    $files = json_decode((string) $row->files, true);
                    if (! is_array($files) || empty($files)) {
                        continue;
                    }

                    foreach ($files as $file) {
                        $path = is_array($file) ? ($file['path'] ?? null) : $file;
                        if (! is_string($path) || $path === '') {
                            continue;
                        }

                        try {
                            if (Storage::disk('public')->exists($path)) {
                                Storage::disk('public')->delete($path);
                            }
                            $filesDeleted++;
                        } catch (\Throwable $e) {
                            // Never let a missing/unreadable file abort the reset.
                            $this->warn("  Gagal menghapus file '{$path}': {$e->getMessage()}");
                        }
                    }
                }
            });

        $rowsDeleted = DB::table('submissions')->delete();

        return [$filesDeleted, $rowsDeleted];
    }

    /**
     * Reset progress-tracking columns on every enrollment without deleting
     * rows or touching course_id/user_id/enrolled_at. Only flips status from
     * 'completed' back to 'active'; cancelled/expired rows are left as-is
     * since those reflect deliberate enrollment-level decisions.
     *
     * grade/certificate_issued/certificate_url are guarded with
     * Schema::hasColumn because, as of this writing, no migration actually
     * adds those columns to the enrollments table even though they appear in
     * Enrollment::$fillable/$casts (dead model fields) — updating them
     * directly would otherwise throw an "unknown column" SQL error.
     */
    private function resetEnrollments(): int
    {
        $updates = [
            'progress' => 0,
            'completed_at' => null,
        ];

        if (Schema::hasColumn('enrollments', 'grade')) {
            $updates['grade'] = null;
        }

        if (Schema::hasColumn('enrollments', 'certificate_issued')) {
            $updates['certificate_issued'] = false;
        }

        if (Schema::hasColumn('enrollments', 'certificate_url')) {
            $updates['certificate_url'] = null;
        }

        $affected = DB::table('enrollments')->update($updates);

        // Only 'completed' reflects finished progress; cancelled/expired are
        // deliberate enrollment-level states and must not be touched.
        DB::table('enrollments')->where('status', 'completed')->update(['status' => 'active']);

        return $affected;
    }
}
