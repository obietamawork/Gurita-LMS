<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Clear all course data from the LMS database. This is intended for resetting
 * synthetic or test seed data; it is destructive and irreversible.
 *
 * Cascade order (parent -> child):
 *   courses
 *     -> announcements
 *     -> course_classroom
 *     -> discussions
 *     -> enrollments
 *          -> lesson_progress
 *     -> modules
 *          -> lessons
 *               -> assignments
 *                    -> submissions
 *               -> quizzes
 *                    -> quiz_attempts
 *     -> reviews
 *     -> teacher_assignments
 */
class ClearCourses extends Command
{
    protected $signature = 'courses:clear
        {--dry-run : Preview table counts without deleting anything}
        {--yes : Skip confirmation prompt}
        {--keep-tables= : Comma-separated list of tables to keep (rare)}';

    protected $description = 'Delete all courses and their dependent records (enrollments, modules, lessons, quizzes, etc.)';

    /** @var array<string,string> parent => ordered children to wipe */
    private array $cascade = [
        'courses' => [
            'announcements',
            'course_classroom',
            'discussions',
            'enrollments' => [
                'lesson_progress',
            ],
            'modules' => [
                'lessons' => [
                    'submissions',
                    'assignments' => [
                        'submissions',
                    ],
                    'quizzes' => [
                        'quiz_attempts',
                    ],
                ],
            ],
            'reviews',
            'teacher_assignments',
        ],
    ];

    public function handle(): int
    {
        $dryRun = (bool) $this->option('dry-run');

        if (! Schema::hasTable('courses')) {
            $this->error('Tabel courses tidak ditemukan di database.');
            return self::FAILURE;
        }

        $counts = $this->collectCounts();
        $this->info('Ringkasan data terkait courses');
        $this->table(
            ['Tabel', 'Jumlah baris'],
            collect($counts)
                ->map(fn ($count, $table) => [$table, (string) $count])
                ->values()
                ->all()
        );

        $total = array_sum($counts);
        if ($total === 0) {
            $this->info('Tidak ada data kursus yang perlu dihapus.');
            return self::SUCCESS;
        }

        if ($dryRun) {
            $this->warn('Mode dry-run: tidak ada perubahan yang dilakukan.');
            return self::SUCCESS;
        }

        if (! $this->option('yes')
            && ! $this->confirm(
                'Hapus SELURUH data kursus dan data terkait (enrollments, modules, lessons, quizzes, dll)? Tindakan ini tidak dapat dibatalkan.',
                false
            )
        ) {
            $this->info('Dibatalkan oleh pengguna.');
            return self::SUCCESS;
        }

        $deleted = $this->executeCascade();

        $this->info('Selesai. Total baris dihapus: '.array_sum($deleted));
        foreach ($deleted as $table => $count) {
            $this->line("  - {$table}: {$count} baris");
        }

        return self::SUCCESS;
    }

    /**
     * Walk the cascade tree and return ordered list of [table, label] pairs.
     */
    private function walk(array $node, array &$acc): void
    {
        foreach ($node as $key => $value) {
            if (is_string($key)) {
                $acc[] = $key;
                if (is_array($value)) {
                    $this->walk($value, $acc);
                }
            }
        }
    }

    /**
     * Returns the full ordered list of tables to clear.
     */
    private function orderedTables(): array
    {
        $acc = [];
        $this->walk($this->cascade, $acc);
        // Reverse so we delete child records first (descendants before parents).
        return array_reverse(array_unique($acc));
    }

    /** @return array<string,int> */
    private function collectCounts(): array
    {
        $totals = [];
        foreach ($this->orderedTables() as $table) {
            if (! Schema::hasTable($table)) {
                continue;
            }
            $totals[$table] = $this->scopeCountToCourses($table);
        }
        return $totals;
    }

    /**
     * Build a query that counts only rows connected to courses.
     */
    private function scopeCountToCourses(string $table): int
    {
        $query = DB::table($table);
        switch ($table) {
            case 'courses':
                return $query->count();
            case 'announcements':
            case 'course_classroom':
            case 'discussions':
            case 'enrollments':
            case 'modules':
            case 'reviews':
            case 'teacher_assignments':
                return $query->whereIn('course_id', DB::table('courses')->select('id'))->count();
            case 'lesson_progress':
                return $query->whereIn('enrollment_id', DB::table('enrollments')->select('id'))->count();
            case 'lessons':
                return $query->whereIn('module_id', DB::table('modules')->select('id'))->count();
            case 'submissions':
                return $query->where(function ($q) {
                    $q->whereIn('assignment_id', DB::table('assignments')->select('id'))
                        ->orWhereIn('lesson_id', DB::table('lessons')->select('id'));
                })->count();
            case 'assignments':
                return $query->whereIn('lesson_id', DB::table('lessons')->select('id'))->count();
            case 'quizzes':
                return $query->whereIn('lesson_id', DB::table('lessons')->select('id'))->count();
            case 'quiz_attempts':
                return $query->whereIn('quiz_id', DB::table('quizzes')->select('id'))->count();
            default:
                return $query->count();
        }
    }

    /**
     * Build a delete query that removes only rows connected to courses.
     */
    private function scopeDeleteToCourses(string $table): int
    {
        $query = DB::table($table);
        switch ($table) {
            case 'courses':
                return $query->delete();
            case 'announcements':
            case 'course_classroom':
            case 'discussions':
            case 'enrollments':
            case 'modules':
            case 'reviews':
            case 'teacher_assignments':
                return $query->whereIn('course_id', DB::table('courses')->select('id'))->delete();
            case 'lesson_progress':
                return $query->whereIn('enrollment_id', DB::table('enrollments')->select('id'))->delete();
            case 'lessons':
                return $query->whereIn('module_id', DB::table('modules')->select('id'))->delete();
            case 'submissions':
                return $query->where(function ($q) {
                    $q->whereIn('assignment_id', DB::table('assignments')->select('id'))
                        ->orWhereIn('lesson_id', DB::table('lessons')->select('id'));
                })->delete();
            case 'assignments':
                return $query->whereIn('lesson_id', DB::table('lessons')->select('id'))->delete();
            case 'quizzes':
                return $query->whereIn('lesson_id', DB::table('lessons')->select('id'))->delete();
            case 'quiz_attempts':
                return $query->whereIn('quiz_id', DB::table('quizzes')->select('id'))->delete();
            default:
                return $query->delete();
        }
    }

    /** @return array<string,int> */
    private function executeCascade(): array
    {
        $deleted = [];
        DB::transaction(function () use (&$deleted) {
            foreach ($this->orderedTables() as $table) {
                if (! Schema::hasTable($table)) {
                    continue;
                }
                $count = $this->scopeDeleteToCourses($table);
                if ($count > 0) {
                    $deleted[$table] = $count;
                }
            }
        });
        return $deleted;
    }
}
