<?php

namespace App\Console\Commands;

use App\Models\AcademicYear;
use App\Models\Assignment;
use App\Models\Category;
use App\Models\Course;
use App\Models\Department;
use App\Models\GradeLevel;
use App\Models\Lesson;
use App\Models\Module;
use App\Models\Question;
use App\Models\Quiz;
use App\Models\Semester;
use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/**
 * Idempotently seed (or refresh) the "Pemrograman Web Dasar" course: 4
 * modules (HTML, CSS, JavaScript, Agentic Coding), each with exactly 1
 * lesson and 1 quiz (~5 questions), plus a single take-home assignment
 * attached only to the Agentic Coding lesson.
 *
 * Targeting logic: the course is looked up by exact TITLE match
 * ("Pemrograman Web Dasar"), never by a hardcoded/generated slug, because a
 * pre-existing production row may already carry a slug with a random
 * suffix (e.g. `pemrograman-web-dasar-fo7xw6`) picked up by an earlier,
 * different seeding path. If found, that row is updated in place — its id
 * and existing slug are left untouched (real enrollments/links may depend
 * on the slug). If no course with that title exists (e.g. a fresh/empty
 * DB), a new course is created with the clean slug `pemrograman-web-dasar`.
 *
 * If the found course already has module/lesson/quiz/assignment structure
 * that doesn't match this command's target modules (a rough draft, or
 * leftovers from a previous manual edit), that obsolete structure is
 * deleted first — scoped strictly to that one course's modules — before
 * the 4 target modules are (re)created. Re-running the command against an
 * already-seeded course only updates existing rows in place; it does not
 * delete+recreate what already matches.
 */
class SeedPemrogramanWebDasar extends Command
{
    protected $signature = 'courses:seed-pwd
        {--teacher-email= : Email guru pengampu; jika kosong, guru pertama (berdasarkan id) akan dipilih otomatis}';

    protected $description = 'Seed/perbarui kursus "Pemrograman Web Dasar" beserta modul, materi, kuis, dan tugas (idempotent)';

    private const COURSE_TITLE = 'Pemrograman Web Dasar';

    private const FALLBACK_SLUG = 'pemrograman-web-dasar';

    public function handle(): int
    {
        $teacher = $this->resolveTeacher();
        if (! $teacher) {
            return self::FAILURE;
        }

        $modulesSpec = $this->moduleDefinitions();
        $targetModuleTitles = collect($modulesSpec)->pluck('module_title')->all();

        $summary = DB::transaction(function () use ($teacher, $modulesSpec, $targetModuleTitles) {
            $course = $this->resolveCourse($teacher);

            $this->purgeObsoleteStructure($course, $targetModuleTitles);

            $rows = [];
            foreach ($modulesSpec as $index => $spec) {
                $rows[] = $this->seedModule($course, $index + 1, $spec);
            }

            return ['course' => $course, 'rows' => $rows];
        });

        $this->printSummary($summary['course'], $summary['rows']);

        return self::SUCCESS;
    }

    // ------------------------------------------------------------------
    // Teacher resolution
    // ------------------------------------------------------------------

    private function resolveTeacher(): ?User
    {
        $email = $this->option('teacher-email');

        if ($email) {
            $teacher = User::where('email', $email)->first();

            if (! $teacher) {
                $this->error("Pengguna dengan email {$email} tidak ditemukan.");

                return null;
            }

            if (! $teacher->hasRole('teacher')) {
                $this->error("Pengguna {$email} ditemukan, tetapi tidak memiliki role 'teacher'.");

                return null;
            }

            $this->info("Guru pengampu: {$teacher->name} ({$teacher->email})");

            return $teacher;
        }

        $teacher = User::role('teacher')->orderBy('id')->first();

        if (! $teacher) {
            $this->error(
                "Tidak ada pengguna dengan role 'teacher' di database. "
                . 'Jalankan ulang perintah ini dengan opsi --teacher-email=<email guru>.'
            );

            return null;
        }

        $this->info("Guru pengampu dipilih otomatis: {$teacher->name} ({$teacher->email})");

        return $teacher;
    }

    // ------------------------------------------------------------------
    // Course resolution (title-match, not slug-match) + obsolete-structure purge
    // ------------------------------------------------------------------

    private function resolveCourse(User $teacher): Course
    {
        $category = Category::query()->orderBy('name')->first();
        $department = Department::query()->orderBy('name')->first();
        $gradeLevel = GradeLevel::query()->orderBy('level')->first();
        $academicYear = AcademicYear::query()->where('is_active', true)->first()
            ?? AcademicYear::query()->first();
        $semester = Semester::query()->where('is_active', true)->first()
            ?? Semester::query()->first();

        foreach ([
            'category' => $category,
            'department' => $department,
            'grade level' => $gradeLevel,
            'academic year' => $academicYear,
            'semester' => $semester,
        ] as $label => $value) {
            if (! $value) {
                $this->warn("Tidak ada data {$label} di database; field terkait pada course akan dibiarkan kosong (null).");
            }
        }

        $description = 'Pemrograman Web Dasar adalah kursus pengantar pengembangan web bagi siswa SMK yang '
            . 'membahas HTML, CSS, dan JavaScript sebagai fondasi, lalu ditutup dengan modul Agentic Coding yang '
            . 'memperkenalkan cara bekerja bersama AI coding agent. Empat materi inti course ini (HTML, CSS, '
            . 'JavaScript, dan Agentic Coding) dirancang dengan estimasi total waktu belajar 120 menit (2 jam), '
            . 'mencakup membaca materi dan mengerjakan kuis di tiap modul. Proyek akhir (tugas take-home di modul '
            . 'Agentic Coding) terpisah dari estimasi 120 menit tersebut karena dikerjakan mandiri di luar sesi kelas.';

        $attributes = [
            'teacher_id' => $teacher->id,
            'description' => $description,
            'short_description' => 'Kursus pengantar HTML, CSS, JavaScript, hingga coding berbantuan AI agent (agentic coding).',
            'category_id' => $category?->id,
            'department_id' => $department?->id,
            'grade_level_id' => $gradeLevel?->id,
            'academic_year_id' => $academicYear?->id,
            'semester_id' => $semester?->id,
            'visibility' => 'public',
            'status' => 'published',
            'is_featured' => false,
            'price' => 0,
            'is_free' => true,
            'certificate_enabled' => true,
            'duration_hours' => 2, // 120 minutes across the 4 core lessons+quizzes; the take-home assignment is separate
            'requirements' => [
                'Laptop/komputer dengan browser modern',
                'Text editor (contoh: Visual Studio Code)',
                'Tidak perlu pengalaman pemrograman sebelumnya',
            ],
            'what_you_will_learn' => [
                'Menulis struktur halaman web dengan HTML, termasuk semantic HTML',
                'Menata tampilan dengan CSS: selector, box model, dan layout flexbox dasar',
                'Menambahkan interaktivitas ke halaman web dengan JavaScript',
                'Mengarahkan AI coding agent secara efektif sebagai "arsitek" dalam agentic coding',
            ],
            'tags' => ['html', 'css', 'javascript', 'web development', 'agentic coding', 'ai'],
        ];

        $existing = Course::where('title', self::COURSE_TITLE)->first();

        if ($existing) {
            $this->info(
                "Course \"".self::COURSE_TITLE."\" sudah ada (id={$existing->id}, slug={$existing->slug}). "
                . 'Memperbarui course yang ada; id dan slug TIDAK diubah.'
            );

            $existing->fill($attributes);
            $existing->save();

            return $existing->fresh();
        }

        $course = Course::create(array_merge($attributes, [
            'title' => self::COURSE_TITLE,
            'slug' => self::FALLBACK_SLUG,
        ]));

        $this->info("Course baru dibuat: \"{$course->title}\" (id={$course->id}, slug={$course->slug}).");

        return $course;
    }

    /**
     * Delete any module/lesson/quiz/question/assignment structure that
     * belongs to $course but is NOT one of this command's target modules
     * (identified by title). Scoped strictly to $course->id — never touches
     * any other course. Also sweeps any leftover lesson_progress/
     * quiz_attempts/submissions rows tied to the obsolete structure as a
     * safety net for dev/smoke-test runs where progress:reset-all hasn't
     * run first (in the real deployment sequence those tables are already
     * empty by the time this seeder runs). All of this is a no-op when
     * there is nothing obsolete to delete, which is what keeps re-running
     * this command against an already-seeded course idempotent.
     */
    private function purgeObsoleteStructure(Course $course, array $targetModuleTitles): void
    {
        $obsoleteModuleIds = Module::where('course_id', $course->id)
            ->whereNotIn('title', $targetModuleTitles)
            ->pluck('id');

        if ($obsoleteModuleIds->isEmpty()) {
            return;
        }

        $this->warn(
            'Struktur modul lama (draft) ditemukan pada course ini ('
            . $obsoleteModuleIds->count() . ' modul) dan akan dihapus sebelum membuat struktur HTML/CSS/JS/Agentic Coding...'
        );

        $lessonIds = DB::table('lessons')->whereIn('module_id', $obsoleteModuleIds)->pluck('id');
        $quizIds = $lessonIds->isEmpty()
            ? collect()
            : DB::table('quizzes')->whereIn('lesson_id', $lessonIds)->pluck('id');
        $assignmentIds = $lessonIds->isEmpty()
            ? collect()
            : DB::table('assignments')->whereIn('lesson_id', $lessonIds)->pluck('id');

        // Safety net: scoped cleanup of leftover progress rows tied to the
        // obsolete structure only. No-op when nothing matches.
        if ($quizIds->isNotEmpty()) {
            DB::table('quiz_attempts')->whereIn('quiz_id', $quizIds)->delete();
        }
        if ($lessonIds->isNotEmpty()) {
            DB::table('lesson_progress')->whereIn('lesson_id', $lessonIds)->delete();
        }
        if ($assignmentIds->isNotEmpty()) {
            DB::table('submissions')->whereIn('assignment_id', $assignmentIds)->delete();
        }

        // Child-before-parent deletes, scoped strictly to this course's obsolete modules.
        if ($quizIds->isNotEmpty()) {
            DB::table('questions')->whereIn('quiz_id', $quizIds)->delete();
            DB::table('quizzes')->whereIn('id', $quizIds)->delete();
        }
        if ($assignmentIds->isNotEmpty()) {
            DB::table('assignments')->whereIn('id', $assignmentIds)->delete();
        }
        if ($lessonIds->isNotEmpty()) {
            DB::table('lessons')->whereIn('id', $lessonIds)->delete();
        }

        DB::table('modules')->whereIn('id', $obsoleteModuleIds)->delete();
    }

    // ------------------------------------------------------------------
    // Module / lesson / quiz / question / assignment seeding
    // ------------------------------------------------------------------

    /** @return array{module:string,lesson:string,quiz_questions:int,assignment:?string} */
    private function seedModule(Course $course, int $order, array $spec): array
    {
        $module = Module::updateOrCreate(
            ['course_id' => $course->id, 'title' => $spec['module_title']],
            [
                'description' => $spec['module_description'],
                'order' => $order,
                'is_published' => true,
                'duration_minutes' => $spec['duration_minutes'],
            ]
        );

        $lesson = Lesson::updateOrCreate(
            ['module_id' => $module->id, 'title' => $spec['lesson_title']],
            [
                'description' => $spec['lesson_description'],
                'type' => 'text',
                'content' => $spec['content'],
                'duration_minutes' => $spec['duration_minutes'],
                'order' => 1,
                'is_published' => true,
                'is_free_preview' => false,
            ]
        );

        // Safety net for a prior buggy run of this command that attached the
        // Quiz/Assignment directly to this materi (type='text') lesson: the
        // frontend only renders the quiz/assignment UI when the LESSON's own
        // `type` is 'quiz'/'assignment' (see LessonPage.tsx), so a Quiz or
        // Assignment row hanging off a type='text' lesson is invisible to
        // students no matter how it's linked in the database. Clean up any
        // such stale rows before creating the correctly-typed sibling
        // lessons below.
        $staleQuiz = Quiz::where('lesson_id', $lesson->id)->first();
        if ($staleQuiz) {
            Question::where('quiz_id', $staleQuiz->id)->delete();
            $staleQuiz->delete();
        }
        Assignment::where('lesson_id', $lesson->id)->delete();

        $quizSpec = $spec['quiz'];
        $quizLesson = Lesson::updateOrCreate(
            ['module_id' => $module->id, 'title' => $quizSpec['title']],
            [
                'description' => $quizSpec['description'],
                'type' => 'quiz',
                'content' => $quizSpec['instructions'],
                'duration_minutes' => 10,
                'order' => 2,
                'is_published' => true,
                'is_free_preview' => false,
            ]
        );

        $quiz = Quiz::updateOrCreate(
            ['lesson_id' => $quizLesson->id],
            [
                'title' => $quizSpec['title'],
                'description' => $quizSpec['description'],
                'instructions' => $quizSpec['instructions'],
                'time_limit_minutes' => 10,
                'passing_score' => 70,
                'shuffle_questions' => false,
                'shuffle_answers' => false,
                'show_correct_answers' => true,
                'is_published' => true,
            ]
        );

        // Replace questions wholesale on every run (mirrors the pattern
        // already used by QuizController when questions are re-imported) so
        // re-running the command can't accumulate duplicate questions.
        Question::where('quiz_id', $quiz->id)->delete();
        $questionsForResources = [];
        foreach ($quizSpec['questions'] as $qIndex => $q) {
            Question::create([
                'quiz_id' => $quiz->id,
                'type' => 'multiple_choice',
                'question' => $q['question'],
                'explanation' => $q['explanation'] ?? null,
                'options' => $q['options'],
                'correct_answer' => $q['correct_answer'],
                'points' => 20,
                'order' => $qIndex + 1,
            ]);

            // Same shape teachers get when authoring a quiz lesson through
            // Edit Course (EditCoursePage.tsx `quiz_questions`/QuizController
            // `ensureQuizFromLesson`), so this quiz reads/writes exactly like
            // a browser-authored one instead of looking empty in the editor.
            $questionsForResources[] = [
                'type' => 'multiple_choice',
                'question' => $q['question'],
                'explanation' => $q['explanation'] ?? null,
                'options' => $q['options'],
                'correct_answer' => $q['correct_answer'],
                'points' => 20,
            ];
        }

        // Store both the native draft format (quiz_questions/quiz_settings —
        // what the Edit Course UI reads and, on save, wholesale-overwrites
        // `resources` with) AND quiz_id (what lets the frontend link
        // directly to /learn/{course}/quiz/{quizId} without an extra
        // "bootstrap" click). If a teacher edits+saves this quiz later,
        // `resources.quiz_id` gets dropped by that overwrite, but the
        // lesson's "Mulai Kuis (Tersimpan)" bootstrap button self-heals: it
        // calls QuizController::ensureQuizFromLesson, which finds this same
        // Quiz row by lesson_id and rebuilds its Question rows from
        // resources.quiz_questions — the edited content the teacher just
        // saved.
        $quizLesson->update([
            'resources' => [
                'quiz_id' => $quiz->id,
                'quiz_questions' => $questionsForResources,
                'quiz_settings' => ['max_attempts' => 1],
            ],
        ]);

        $assignmentTitle = null;
        if (! empty($spec['assignment'])) {
            $assignmentSpec = $spec['assignment'];
            $assignmentLesson = Lesson::updateOrCreate(
                ['module_id' => $module->id, 'title' => $assignmentSpec['title']],
                [
                    'description' => $assignmentSpec['description'],
                    'type' => 'assignment',
                    'content' => $assignmentSpec['instructions'],
                    'order' => 3,
                    'is_published' => true,
                    'is_free_preview' => false,
                ]
            );

            $dueDate = now()->addDays(7);

            $assignment = Assignment::updateOrCreate(
                ['lesson_id' => $assignmentLesson->id],
                [
                    'title' => $assignmentSpec['title'],
                    'description' => $assignmentSpec['description'],
                    'instructions' => $assignmentSpec['instructions'],
                    'max_score' => 100,
                    'due_date' => $dueDate,
                    'allow_late_submission' => false,
                    'allowed_file_types' => ['zip'],
                    'max_file_size_mb' => 20,
                    'max_files' => 1,
                    'is_published' => true,
                ]
            );
            $assignmentTitle = $assignment->title;

            // Same shape Edit Course's assignment tab reads via
            // resources.assignment_data (EditCoursePage.tsx). Note this is
            // display-only: unlike quizzes there is no sync-back path for
            // assignments (no AssignmentController, and
            // LessonController::getOrCreateLessonAssignment only creates
            // once and never re-reads resources for an existing row), so
            // editing these fields in Edit Course and saving will NOT
            // actually change the live Assignment settings. Flagged here
            // rather than silently left inconsistent.
            $assignmentLesson->update([
                'resources' => [
                    'assignment_data' => [
                        'instructions' => $assignmentSpec['instructions'],
                        'max_score' => 100,
                        'due_date' => $dueDate->toIso8601String(),
                        'allow_late' => false,
                        'max_file_size' => 20,
                        'file_types' => ['zip'],
                    ],
                ],
            ]);
        }

        return [
            'module' => $module->title,
            'lesson' => $lesson->title,
            'quiz_questions' => count($quizSpec['questions']),
            'assignment' => $assignmentTitle,
        ];
    }

    private function printSummary(Course $course, array $rows): void
    {
        $this->newLine();
        $this->info("Course: {$course->title} (id={$course->id}, slug={$course->slug}, status={$course->status})");
        $this->table(
            ['Modul', 'Materi (Lesson)', 'Jumlah Soal Kuis', 'Tugas'],
            collect($rows)->map(fn ($row) => [
                $row['module'],
                $row['lesson'],
                (string) $row['quiz_questions'],
                $row['assignment'] ?? '-',
            ])->all()
        );
    }

    // ------------------------------------------------------------------
    // Content definitions
    // ------------------------------------------------------------------

    private function moduleDefinitions(): array
    {
        return [
            $this->htmlModule(),
            $this->cssModule(),
            $this->javascriptModule(),
            $this->agenticCodingModule(),
        ];
    }

    private function htmlModule(): array
    {
        return [
            'module_title' => 'HTML — Struktur Halaman Web',
            'module_description' => 'Mengenal HTML sebagai fondasi setiap halaman web: tag, elemen, dan cara HTML membentuk struktur/skeleton halaman.',
            'lesson_title' => 'HTML — Struktur Halaman Web',
            'lesson_description' => 'Anatomi tag HTML, elemen-elemen umum, semantic HTML, dan bagaimana HTML membentuk struktur halaman.',
            'duration_minutes' => 25,
            'content' => <<<'TEXT'
## Apa itu HTML?

HTML (HyperText Markup Language) adalah bahasa markup yang digunakan untuk membangun struktur sebuah halaman web. HTML bukan bahasa pemrograman dalam arti memiliki logika seperti perulangan atau percabangan — HTML tugasnya adalah menandai (markup) bagian-bagian konten: mana yang judul, mana yang paragraf, mana yang gambar, mana yang tautan, dan seterusnya. Browser membaca file HTML lalu menampilkannya sebagai halaman web yang bisa dilihat pengguna.

Bayangkan HTML seperti kerangka (skeleton) sebuah rumah: dia menentukan di mana pintu, di mana jendela, di mana ruangan berada — belum ada cat, belum ada furnitur. Tampilan visual (warna, tata letak, jarak) menjadi tugas CSS, dan interaktivitas (klik tombol, animasi) menjadi tugas JavaScript, yang akan dipelajari di modul berikutnya.

## Anatomi Tag dan Elemen

Elemen HTML pada umumnya terdiri dari:

- **Tag pembuka**, contoh `<p>`
- **Konten**, teks atau elemen lain di dalamnya
- **Tag penutup**, contoh `</p>`

Gabungan tag pembuka, konten, dan tag penutup disebut **elemen**. Contoh elemen paragraf lengkap: `<p>Ini adalah paragraf.</p>`.

Sebuah tag juga bisa memiliki **atribut** yang memberi informasi tambahan, ditulis di dalam tag pembuka dalam format `nama="nilai"`. Contoh: `<a href="https://example.com">Kunjungi situs</a>` — di sini `href` adalah atribut yang menentukan tujuan tautan.

Ada juga **void element** (elemen tanpa tag penutup dan tanpa konten di dalamnya), misalnya `<img>` dan `<br>`.

Elemen HTML juga bisa **bersarang (nested)** — satu elemen berada di dalam elemen lain, membentuk struktur pohon (tree). Nesting yang rapi (tag dibuka lalu ditutup sesuai urutan) membuat halaman lebih mudah dipelihara.

## Elemen HTML yang Umum Digunakan

- **Heading**: `<h1>` sampai `<h6>` untuk judul dan sub-judul, dari yang paling penting (`h1`) ke yang paling kecil (`h6`).
- **Paragraf**: `<p>` untuk blok teks biasa.
- **List**: `<ul>` (unordered/tanpa urutan) dan `<ol>` (ordered/berurutan), masing-masing berisi item `<li>`.
- **Link**: `<a href="...">teks tautan</a>` untuk menghubungkan ke halaman lain atau bagian lain di halaman yang sama.
- **Gambar**: `<img src="lokasi-gambar.jpg" alt="deskripsi gambar">` — atribut `alt` penting untuk aksesibilitas (dibacakan oleh screen reader) dan tetap tampil jika gambar gagal dimuat.
- **Form dasar**: `<form>` sebagai pembungkus, `<label>` sebagai label untuk input, `<input>` untuk kolom isian (misalnya `type="text"` atau `type="email"`), dan `<button>` untuk tombol aksi seperti submit.

## Semantic HTML

Semantic HTML berarti memilih tag yang menjelaskan **makna** konten, bukan hanya tampilannya. Alih-alih menumpuk `<div>` di mana-mana, HTML modern menyediakan tag semantic seperti:

- `<header>` — bagian kepala halaman atau bagian, biasanya berisi judul/navigasi
- `<nav>` — kumpulan tautan navigasi
- `<main>` — konten utama halaman (hanya satu per halaman)
- `<section>` — bagian konten yang berdiri sendiri dengan tema tertentu
- `<article>` — konten yang bisa berdiri sendiri, misalnya satu artikel blog
- `<aside>` — konten pendukung/sampingan, misalnya sidebar
- `<footer>` — bagian kaki halaman atau bagian, biasanya berisi hak cipta/kontak

Manfaat semantic HTML: memudahkan mesin pencari memahami struktur halaman (SEO), memudahkan pengguna screen reader menavigasi halaman (aksesibilitas), dan membuat kode lebih mudah dibaca oleh sesama developer.

## HTML sebagai Kerangka (Skeleton) Halaman

Setiap dokumen HTML memiliki struktur dasar:

```
<!DOCTYPE html>
<html lang="id">
  <head>
    <meta charset="UTF-8">
    <title>Judul Halaman</title>
  </head>
  <body>
    <!-- Semua konten yang terlihat ditulis di sini -->
  </body>
</html>
```

- `<!DOCTYPE html>` memberi tahu browser bahwa dokumen ini menggunakan HTML5.
- `<html>` adalah elemen akar (root) dari seluruh dokumen.
- `<head>` berisi informasi meta (judul tab browser, encoding karakter, tautan ke file CSS, dan sebagainya) yang tidak tampil langsung di halaman.
- `<body>` berisi seluruh konten yang benar-benar dilihat pengguna: heading, paragraf, gambar, form, dan elemen semantic yang sudah dibahas di atas.

Struktur inilah yang menjadi "skeleton" halaman: kerangka yang nantinya diberi gaya oleh CSS dan diberi perilaku interaktif oleh JavaScript.

## Rangkuman

HTML menyusun struktur dan makna konten sebuah halaman web menggunakan tag dan elemen. Menguasai elemen-elemen dasar (heading, paragraf, list, link, gambar, form) serta kebiasaan memakai semantic HTML adalah pondasi sebelum lanjut ke CSS (menata tampilan) dan JavaScript (menambah interaktivitas) di modul-modul berikutnya.
TEXT,
            'quiz' => [
                'title' => 'Kuis: HTML — Struktur Halaman Web',
                'description' => 'Kuis pilihan ganda untuk menguji pemahaman kamu tentang dasar-dasar HTML.',
                'instructions' => 'Jawab seluruh 5 soal pilihan ganda berikut berdasarkan materi HTML yang sudah dipelajari. Nilai minimal kelulusan adalah 70.',
                'questions' => [
                    [
                        'question' => 'Apa kepanjangan dari HTML?',
                        'options' => [
                            ['key' => 'A', 'text' => 'HyperText Markup Language'],
                            ['key' => 'B', 'text' => 'High Tech Modern Language'],
                            ['key' => 'C', 'text' => 'Hyperlink Text Making Language'],
                            ['key' => 'D', 'text' => 'Home Tool Markup Language'],
                        ],
                        'correct_answer' => 'A',
                        'explanation' => 'HTML adalah singkatan dari HyperText Markup Language.',
                    ],
                    [
                        'question' => 'Tag yang digunakan untuk membuat sebuah paragraf teks adalah?',
                        'options' => [
                            ['key' => 'A', 'text' => '<p>'],
                            ['key' => 'B', 'text' => '<para>'],
                            ['key' => 'C', 'text' => '<text>'],
                            ['key' => 'D', 'text' => '<paragraph>'],
                        ],
                        'correct_answer' => 'A',
                    ],
                    [
                        'question' => 'Elemen semantic HTML manakah yang digunakan untuk menandai area navigasi (kumpulan tautan menu)?',
                        'options' => [
                            ['key' => 'A', 'text' => '<div>'],
                            ['key' => 'B', 'text' => '<nav>'],
                            ['key' => 'C', 'text' => '<span>'],
                            ['key' => 'D', 'text' => '<menu-section>'],
                        ],
                        'correct_answer' => 'B',
                    ],
                    [
                        'question' => 'Atribut pada elemen <img> yang berfungsi mendeskripsikan gambar untuk aksesibilitas (dan tampil jika gambar gagal dimuat) adalah?',
                        'options' => [
                            ['key' => 'A', 'text' => 'src'],
                            ['key' => 'B', 'text' => 'alt'],
                            ['key' => 'C', 'text' => 'title'],
                            ['key' => 'D', 'text' => 'href'],
                        ],
                        'correct_answer' => 'B',
                    ],
                    [
                        'question' => 'Elemen manakah yang termasuk void element (tidak memiliki tag penutup)?',
                        'options' => [
                            ['key' => 'A', 'text' => '<p>'],
                            ['key' => 'B', 'text' => '<div>'],
                            ['key' => 'C', 'text' => '<img>'],
                            ['key' => 'D', 'text' => '<ul>'],
                        ],
                        'correct_answer' => 'C',
                    ],
                ],
            ],
            'assignment' => null,
        ];
    }

    private function cssModule(): array
    {
        return [
            'module_title' => 'CSS — Menata Tampilan',
            'module_description' => 'Menata tampilan halaman HTML dengan CSS: selector, box model, layout flexbox dasar, warna, tipografi, dan dasar-dasar responsive.',
            'lesson_title' => 'CSS — Menata Tampilan',
            'lesson_description' => 'Selector, box model, layout flexbox dasar, warna/tipografi, cara menghubungkan CSS ke HTML, dan dasar responsive.',
            'duration_minutes' => 25,
            'content' => <<<'TEXT'
## Apa itu CSS?

CSS (Cascading Style Sheets) adalah bahasa yang digunakan untuk mengatur **tampilan** dari elemen HTML: warna, ukuran, jarak, posisi, font, dan lain-lain. Jika HTML adalah kerangka/skeleton halaman, CSS adalah "cat dan dekorasi"-nya — mengubah halaman yang polos menjadi tampilan yang rapi dan enak dilihat.

## Cara Menghubungkan CSS ke HTML

Ada tiga cara utama:

1. **External stylesheet** (paling direkomendasikan): menulis CSS di file terpisah (misalnya `style.css`) lalu menghubungkannya di `<head>` HTML dengan `<link rel="stylesheet" href="style.css">`.
2. **Internal stylesheet**: menulis CSS langsung di dalam tag `<style>...</style>` pada `<head>` dokumen HTML.
3. **Inline style**: menulis CSS langsung pada atribut `style` di suatu elemen, misalnya `<p style="color: red;">teks</p>` — cara ini sebaiknya dihindari untuk proyek besar karena sulit dipelihara.

## Selector

Selector adalah cara CSS "menunjuk" elemen HTML mana yang ingin diberi gaya. Beberapa selector dasar:

- **Element selector**: `p { color: blue; }` — menargetkan semua elemen `<p>`.
- **Class selector**: `.judul { font-weight: bold; }` — menargetkan semua elemen yang memiliki `class="judul"`. Ditulis dengan tanda titik (`.`).
- **ID selector**: `#header { background: white; }` — menargetkan satu elemen dengan `id="header"`. Ditulis dengan tanda pagar (`#`). ID seharusnya unik dalam satu halaman.

Setiap aturan CSS ditulis dalam format `selector { properti: nilai; }`.

## Box Model

Setiap elemen HTML diperlakukan sebagai sebuah "kotak" oleh browser, yang tersusun dari dalam ke luar sebagai berikut:

1. **Content** — isi elemen (teks, gambar, dsb).
2. **Padding** — jarak antara konten dan tepi kotak (di dalam border).
3. **Border** — garis tepi kotak.
4. **Margin** — jarak antara kotak ini dengan elemen lain di luarnya.

Memahami urutan ini (content → padding → border → margin) penting untuk mengatur jarak dan ukuran elemen dengan tepat, misalnya lewat properti `padding`, `border`, dan `margin`.

## Layout Dasar dengan Flexbox

Flexbox adalah salah satu cara paling umum untuk mengatur layout (tata letak) elemen-elemen secara sejajar, baik horizontal maupun vertikal. Untuk mengaktifkannya, elemen pembungkus (container) diberi properti:

```
.container {
  display: flex;
}
```

Setelah itu, elemen anak (child) di dalamnya otomatis akan berjajar secara horizontal (default). Beberapa properti flexbox yang umum digunakan pada container:

- `flex-direction` — arah susunan (`row` atau `column`)
- `justify-content` — perataan sepanjang sumbu utama (misalnya `center`, `space-between`)
- `align-items` — perataan sepanjang sumbu silang (misalnya `center`, `flex-start`)

## Warna dan Tipografi

- Warna bisa ditulis dengan nama (`red`), kode hex (`#ff0000`), atau fungsi `rgb(255, 0, 0)`.
- Properti `color` mengatur warna teks, sedangkan `background-color` mengatur warna latar belakang.
- Properti `font-family` memilih jenis huruf, `font-size` mengatur ukuran huruf, dan `font-weight` mengatur ketebalan huruf (misalnya `bold`).

## Dasar Responsive

Agar tampilan tetap enak dilihat di berbagai ukuran layar (HP, tablet, laptop), CSS menyediakan **media query**, yang menerapkan aturan CSS berbeda tergantung lebar layar. Contoh:

```
@media (max-width: 600px) {
  .container {
    flex-direction: column;
  }
}
```

Aturan di atas mengubah arah flexbox menjadi vertikal (`column`) saat lebar layar 600px atau lebih kecil, misalnya pada layar HP.

## Rangkuman

CSS menata tampilan HTML lewat selector (element, class, ID), memahami box model (content, padding, border, margin), menyusun layout dengan flexbox, mengatur warna dan tipografi, serta membuat tampilan responsive dengan media query.
TEXT,
            'quiz' => [
                'title' => 'Kuis: CSS — Menata Tampilan',
                'description' => 'Kuis pilihan ganda untuk menguji pemahaman kamu tentang dasar-dasar CSS.',
                'instructions' => 'Jawab seluruh 5 soal pilihan ganda berikut berdasarkan materi CSS yang sudah dipelajari. Nilai minimal kelulusan adalah 70.',
                'questions' => [
                    [
                        'question' => 'Properti CSS yang digunakan untuk mengubah warna teks adalah?',
                        'options' => [
                            ['key' => 'A', 'text' => 'text-color'],
                            ['key' => 'B', 'text' => 'color'],
                            ['key' => 'C', 'text' => 'font-color'],
                            ['key' => 'D', 'text' => 'text-style'],
                        ],
                        'correct_answer' => 'B',
                    ],
                    [
                        'question' => 'Urutan box model CSS dari dalam (paling dekat konten) ke luar yang benar adalah?',
                        'options' => [
                            ['key' => 'A', 'text' => 'margin, border, padding, content'],
                            ['key' => 'B', 'text' => 'content, padding, border, margin'],
                            ['key' => 'C', 'text' => 'padding, content, margin, border'],
                            ['key' => 'D', 'text' => 'border, content, padding, margin'],
                        ],
                        'correct_answer' => 'B',
                    ],
                    [
                        'question' => 'Untuk mengaktifkan layout flexbox pada sebuah elemen container, properti yang digunakan adalah?',
                        'options' => [
                            ['key' => 'A', 'text' => 'display: flex;'],
                            ['key' => 'B', 'text' => 'position: flex;'],
                            ['key' => 'C', 'text' => 'layout: flex;'],
                            ['key' => 'D', 'text' => 'flex: true;'],
                        ],
                        'correct_answer' => 'A',
                    ],
                    [
                        'question' => 'Cara yang direkomendasikan untuk menghubungkan file CSS eksternal ke HTML adalah dengan tag?',
                        'options' => [
                            ['key' => 'A', 'text' => '<style src="style.css">'],
                            ['key' => 'B', 'text' => '<link rel="stylesheet" href="style.css">'],
                            ['key' => 'C', 'text' => '<css href="style.css">'],
                            ['key' => 'D', 'text' => '<script src="style.css">'],
                        ],
                        'correct_answer' => 'B',
                    ],
                    [
                        'question' => 'Selector CSS untuk memilih elemen berdasarkan atribut class-nya ditulis dengan awalan?',
                        'options' => [
                            ['key' => 'A', 'text' => '# (pagar)'],
                            ['key' => 'B', 'text' => '. (titik)'],
                            ['key' => 'C', 'text' => '* (bintang)'],
                            ['key' => 'D', 'text' => '& (ampersand)'],
                        ],
                        'correct_answer' => 'B',
                    ],
                ],
            ],
            'assignment' => null,
        ];
    }

    private function javascriptModule(): array
    {
        return [
            'module_title' => 'JavaScript — Interaktivitas',
            'module_description' => 'Menambahkan interaktivitas ke halaman web dengan JavaScript: variabel, tipe data, fungsi, manipulasi DOM, dan event handling.',
            'lesson_title' => 'JavaScript — Interaktivitas',
            'lesson_description' => 'Variabel, tipe data, fungsi, manipulasi DOM, event handling, dan contoh sederhana interaktivitas.',
            'duration_minutes' => 25,
            'content' => <<<'TEXT'
## Apa itu JavaScript?

Jika HTML adalah struktur dan CSS adalah tampilan, JavaScript (JS) adalah **perilaku/interaktivitas** sebuah halaman web. JavaScript memungkinkan halaman merespons aksi pengguna — misalnya saat tombol diklik, form disubmit, atau saat pengguna mengetik sesuatu — tanpa perlu memuat ulang seluruh halaman.

## Variabel dan Tipe Data

Variabel digunakan untuk menyimpan nilai yang bisa dipakai ulang. Di JavaScript modern, variabel dideklarasikan dengan salah satu dari tiga kata kunci:

- `let` — nilainya boleh diubah (reassign) setelah dideklarasikan. Ini yang paling umum dipakai untuk variabel biasa.
- `const` — nilainya **tidak boleh** diassign ulang setelah dideklarasikan. Dipakai untuk nilai yang tetap.
- `var` — cara lama (sebelum ES6), function-scoped; sebaiknya dihindari di kode baru karena perilaku scoping-nya membingungkan.

Contoh: `let nama = "Budi";` lalu `nama = "Sinta";` (valid), tetapi `const pi = 3.14;` lalu `pi = 3;` akan menghasilkan error.

Beberapa tipe data dasar di JavaScript:

- **String** — teks, contoh `"Halo dunia"`
- **Number** — angka, contoh `42` atau `3.14`
- **Boolean** — nilai benar/salah, hanya `true` atau `false`
- **Array** — kumpulan nilai berurutan, contoh `[1, 2, 3]`
- **Object** — kumpulan pasangan key-value, contoh `{ nama: "Budi", umur: 17 }`

## Fungsi

Fungsi adalah blok kode yang bisa dipanggil ulang kapan pun dibutuhkan. Contoh:

```
function sapa(nama) {
  return "Halo, " + nama + "!";
}

sapa("Budi"); // menghasilkan "Halo, Budi!"
```

Fungsi membantu memecah kode menjadi bagian-bagian kecil yang lebih mudah dibaca dan digunakan ulang (reusable), daripada menulis kode yang sama berulang-ulang.

## Manipulasi DOM

DOM (Document Object Model) adalah representasi struktur HTML sebuah halaman yang bisa "diakses" dan "diubah" lewat JavaScript. Beberapa method dasar:

- `document.getElementById("idElemen")` — mengambil satu elemen berdasarkan atribut `id`.
- `document.querySelector(".kelasElemen")` — mengambil elemen pertama yang cocok dengan selector CSS (bisa class, tag, atau id).
- `element.textContent` atau `element.innerHTML` — membaca atau mengubah isi teks/HTML dari sebuah elemen.

Contoh mengubah teks sebuah elemen:

```
const judul = document.getElementById("judul");
judul.textContent = "Judul Baru";
```

## Event Handling

Event adalah "kejadian" yang terjadi pada halaman, seperti klik, mengetik, atau submit form. JavaScript bisa "mendengarkan" event tersebut dan menjalankan kode saat event terjadi, menggunakan `addEventListener`:

```
const tombol = document.getElementById("tombolUbah");
tombol.addEventListener("click", function () {
  judul.textContent = "Teks berubah setelah diklik!";
});
```

## Contoh Sederhana: Tombol yang Mengubah Teks

Gabungan HTML + JavaScript berikut menunjukkan tombol yang mengubah teks saat diklik:

```
<p id="pesan">Klik tombol di bawah ini</p>
<button id="tombolUbah">Klik Saya</button>

<script>
  const pesan = document.getElementById("pesan");
  const tombol = document.getElementById("tombolUbah");

  tombol.addEventListener("click", function () {
    pesan.textContent = "Tombol berhasil diklik!";
  });
</script>
```

Contoh ini menunjukkan pola umum JavaScript di web: ambil elemen dari DOM, dengarkan event pada elemen tersebut, lalu ubah tampilan/isi elemen sebagai responsnya.

## Rangkuman

JavaScript menghidupkan halaman HTML/CSS yang tadinya statis menjadi interaktif: menyimpan data dengan variabel, mengelompokkan logika dengan fungsi, membaca/mengubah elemen lewat manipulasi DOM, dan merespons aksi pengguna lewat event handling.
TEXT,
            'quiz' => [
                'title' => 'Kuis: JavaScript — Interaktivitas',
                'description' => 'Kuis pilihan ganda untuk menguji pemahaman kamu tentang dasar-dasar JavaScript.',
                'instructions' => 'Jawab seluruh 5 soal pilihan ganda berikut berdasarkan materi JavaScript yang sudah dipelajari. Nilai minimal kelulusan adalah 70.',
                'questions' => [
                    [
                        'question' => 'Kata kunci deklarasi variabel manakah yang nilainya TIDAK BISA diubah (diassign ulang) setelah didefinisikan?',
                        'options' => [
                            ['key' => 'A', 'text' => 'var'],
                            ['key' => 'B', 'text' => 'let'],
                            ['key' => 'C', 'text' => 'const'],
                            ['key' => 'D', 'text' => 'function'],
                        ],
                        'correct_answer' => 'C',
                    ],
                    [
                        'question' => 'Method DOM yang digunakan untuk mengambil satu elemen HTML berdasarkan atribut id adalah?',
                        'options' => [
                            ['key' => 'A', 'text' => 'document.getElementById()'],
                            ['key' => 'B', 'text' => 'document.querySelectorId()'],
                            ['key' => 'C', 'text' => 'document.getById()'],
                            ['key' => 'D', 'text' => 'document.selectElement()'],
                        ],
                        'correct_answer' => 'A',
                    ],
                    [
                        'question' => 'Nama event yang digunakan pada addEventListener untuk mendeteksi ketika sebuah tombol diklik adalah?',
                        'options' => [
                            ['key' => 'A', 'text' => 'onhover'],
                            ['key' => 'B', 'text' => 'onchange'],
                            ['key' => 'C', 'text' => 'click'],
                            ['key' => 'D', 'text' => 'onsubmitClick'],
                        ],
                        'correct_answer' => 'C',
                    ],
                    [
                        'question' => 'Tipe data yang hanya bisa bernilai true atau false disebut?',
                        'options' => [
                            ['key' => 'A', 'text' => 'string'],
                            ['key' => 'B', 'text' => 'boolean'],
                            ['key' => 'C', 'text' => 'integer'],
                            ['key' => 'D', 'text' => 'null'],
                        ],
                        'correct_answer' => 'B',
                    ],
                    [
                        'question' => 'Properti elemen DOM yang umum digunakan untuk membaca atau mengubah teks di dalam sebuah elemen HTML adalah?',
                        'options' => [
                            ['key' => 'A', 'text' => 'textContent'],
                            ['key' => 'B', 'text' => 'outerStyle'],
                            ['key' => 'C', 'text' => 'elementValue'],
                            ['key' => 'D', 'text' => 'contentType'],
                        ],
                        'correct_answer' => 'A',
                    ],
                ],
            ],
            'assignment' => null,
        ];
    }

    private function agenticCodingModule(): array
    {
        return [
            'module_title' => 'Agentic Coding — Manusia sebagai Arsitek, AI sebagai Pekerja',
            'module_description' => 'Memahami pergeseran peran programmer di era AI agent: dari menulis semua baris kode manual menjadi mengarahkan AI agent secara bertanggung jawab.',
            'lesson_title' => 'Agentic Coding — Manusia sebagai Arsitek, AI sebagai Pekerja',
            'lesson_description' => 'Pergeseran peran programmer, analogi arsitek vs pekerja, dan praktik baik bekerja bersama AI coding agent.',
            'duration_minutes' => 15,
            'content' => <<<'TEXT'
## Pergeseran Peran Programmer

Selama ini, belajar coding identik dengan menulis setiap baris kode secara manual: mengetik tag HTML satu per satu, menulis aturan CSS satu per satu, dan menyusun logika JavaScript baris demi baris — persis seperti yang dipelajari di tiga modul sebelumnya.

Namun perkembangan **AI coding agent** — seperti Claude Code, GitHub Copilot Agent, dan Cursor Agent — mengubah cara kerja programmer modern. AI agent ini bukan sekadar "autocomplete" yang menyarankan satu baris kode; agent bisa memahami instruksi berbahasa manusia, membaca dan menulis banyak file sekaligus, menjalankan perintah, menguji hasilnya, lalu memperbaikinya sendiri jika ada yang salah.

Ini disebut **agentic coding**: gaya bekerja di mana programmer tidak lagi menulis *semua* baris kode secara manual, melainkan **mengarahkan** AI agent untuk mengeksekusi tugas-tugas pengembangan perangkat lunak.

## Analogi: Manusia sebagai Arsitek, AI sebagai Pekerja/Tukang

Cara paling mudah memahami agentic coding adalah lewat analogi membangun rumah:

- **Arsitek (manusia/programmer)** — merancang seperti apa hasil akhirnya, menyusun spesifikasi dan requirement yang jelas, mengambil keputusan-keputusan penting (desain, teknologi yang dipakai, prioritas), lalu **mereview** hasil pekerjaan untuk memastikan sesuai rencana.
- **Pekerja/tukang (AI coding agent)** — mengeksekusi instruksi dari arsitek: menulis kode, menjalankannya, menguji apakah berjalan dengan benar, dan memperbaiki bagian yang error.

Arsitek yang baik tidak harus tahu cara memasang setiap bata satu per satu, tetapi **wajib** tahu apa yang dia inginkan, bisa membaca hasil kerja tukangnya, dan bertanggung jawab penuh jika ada bagian bangunan yang tidak sesuai standar. Analogi yang sama berlaku di agentic coding: programmer tidak harus mengetik setiap baris kode, tetapi tetap harus memahami apa yang sedang dibangun dan bertanggung jawab atas hasil akhirnya.

## Praktik Baik Bekerja dengan AI Agent

1. **Beri instruksi/prompt yang jelas.** Semakin spesifik instruksi yang diberikan (apa yang diinginkan, batasan apa saja, contoh seperti apa), semakin baik hasil yang dikerjakan AI agent. Instruksi yang samar cenderung menghasilkan kode yang tidak sesuai harapan.
2. **Pecah tugas menjadi bagian-bagian kecil.** Daripada meminta "buatkan seluruh aplikasi", lebih efektif meminta satu bagian dulu (misalnya "buat struktur HTML halaman utama"), review hasilnya, baru lanjut ke bagian berikutnya.
3. **Review hasil AI secara kritis — jangan asal terima.** AI agent bisa saja membuat kesalahan, membuat asumsi yang salah, atau menghasilkan kode yang berjalan tapi tidak efisien/aman. Setiap hasil pekerjaan AI perlu diperiksa sebelum dipakai, sama seperti arsitek yang tetap memeriksa hasil kerja tukangnya.
4. **Pahami kode yang dihasilkan.** Tujuan belajar bukan hanya "punya website yang jadi", tetapi memahami *mengapa* kode tersebut bekerja. Programmer yang tidak memahami kode hasil AI akan kesulitan memperbaikinya ketika terjadi masalah di kemudian hari.
5. **Tanggung jawab tetap di tangan manusia.** Apa pun hasil yang dikerjakan AI agent, keputusan akhir untuk menerima, mengubah, atau menolak hasil tersebut ada di tangan programmer (arsitek) — bukan di tangan AI.

## Mengapa Ini Penting

Agentic coding bukan berarti belajar HTML, CSS, dan JavaScript menjadi tidak penting — justru sebaliknya. Untuk bisa menjadi "arsitek" yang baik (memberi instruksi yang tepat dan mereview hasil AI secara kritis), seorang programmer tetap perlu memahami dasar-dasar pemrograman web yang sudah dipelajari di tiga modul sebelumnya. Pengetahuan itulah yang memungkinkan seseorang menilai apakah hasil kerja AI agent sudah benar, aman, dan sesuai kebutuhan.

## Rangkuman

Agentic coding menggeser peran programmer dari "penulis setiap baris kode" menjadi "arsitek" yang merancang, memberi instruksi jelas, memecah tugas, serta mereview kritis hasil kerja AI agent ("pekerja"). Pemahaman dasar pemrograman tetap penting agar seorang arsitek bisa menilai kualitas hasil kerja AI, dan tanggung jawab akhir atas kode yang dihasilkan tetap berada di tangan manusia.
TEXT,
            'quiz' => [
                'title' => 'Kuis: Agentic Coding',
                'description' => 'Kuis pilihan ganda untuk menguji pemahaman kamu tentang konsep agentic coding.',
                'instructions' => 'Jawab seluruh 5 soal pilihan ganda berikut berdasarkan materi Agentic Coding yang sudah dipelajari. Nilai minimal kelulusan adalah 70.',
                'questions' => [
                    [
                        'question' => 'Dalam analogi "arsitek vs pekerja" pada agentic coding, peran manusia programmer digambarkan sebagai?',
                        'options' => [
                            ['key' => 'A', 'text' => 'Pekerja yang mengetik semua baris kode secara manual'],
                            ['key' => 'B', 'text' => 'Arsitek yang merancang, memberi instruksi, dan mereview hasil kerja'],
                            ['key' => 'C', 'text' => 'Penonton pasif yang tidak terlibat sama sekali'],
                            ['key' => 'D', 'text' => 'Tidak memiliki peran dalam proses pengembangan'],
                        ],
                        'correct_answer' => 'B',
                    ],
                    [
                        'question' => 'Apa peran AI coding agent (seperti Claude Code, Copilot Agent, atau Cursor Agent) dalam agentic coding?',
                        'options' => [
                            ['key' => 'A', 'text' => 'Merancang seluruh keputusan bisnis secara mandiri'],
                            ['key' => 'B', 'text' => 'Mengeksekusi tugas coding berdasarkan instruksi dari manusia'],
                            ['key' => 'C', 'text' => 'Menggantikan seluruh tanggung jawab manusia atas hasil kode'],
                            ['key' => 'D', 'text' => 'Hanya menyimpan file tanpa menulis atau menjalankan kode'],
                        ],
                        'correct_answer' => 'B',
                    ],
                    [
                        'question' => 'Manakah yang termasuk praktik baik ketika memberi instruksi (prompt) kepada AI coding agent?',
                        'options' => [
                            ['key' => 'A', 'text' => 'Memberi instruksi yang samar agar AI bebas berkreasi sendiri'],
                            ['key' => 'B', 'text' => 'Memberi instruksi yang jelas dan memecah tugas menjadi bagian-bagian kecil'],
                            ['key' => 'C', 'text' => 'Tidak pernah mereview hasil pekerjaan AI'],
                            ['key' => 'D', 'text' => 'Menghindari usaha memahami kode yang dihasilkan AI'],
                        ],
                        'correct_answer' => 'B',
                    ],
                    [
                        'question' => 'Mengapa penting untuk mereview hasil kode yang dihasilkan AI agent secara kritis, bukan langsung diterima begitu saja?',
                        'options' => [
                            ['key' => 'A', 'text' => 'Karena AI selalu menghasilkan kode yang salah'],
                            ['key' => 'B', 'text' => 'Karena tanggung jawab akhir tetap berada di tangan manusia dan AI bisa membuat kesalahan/asumsi yang salah'],
                            ['key' => 'C', 'text' => 'Karena review sebenarnya tidak diperlukan sama sekali'],
                            ['key' => 'D', 'text' => 'Karena AI tidak dapat menjalankan atau menguji kode'],
                        ],
                        'correct_answer' => 'B',
                    ],
                    [
                        'question' => 'Dalam agentic coding, siapa yang tetap bertanggung jawab penuh atas kualitas dan keputusan akhir dari kode yang dihasilkan?',
                        'options' => [
                            ['key' => 'A', 'text' => 'AI agent sepenuhnya'],
                            ['key' => 'B', 'text' => 'Tidak ada pihak yang bertanggung jawab'],
                            ['key' => 'C', 'text' => 'Manusia (programmer/arsitek)'],
                            ['key' => 'D', 'text' => 'Perusahaan pembuat AI agent tersebut'],
                        ],
                        'correct_answer' => 'C',
                    ],
                ],
            ],
            'assignment' => [
                'title' => 'Proyek Akhir: Membangun Website dengan Bantuan AI Agent',
                'description' => 'Proyek akhir take-home: membangun sebuah website sederhana (HTML, CSS, JavaScript) dengan bantuan AI coding agent, sekaligus mendokumentasikan proses berpikir kamu sebagai "arsitek".',
                'instructions' => <<<'TEXT'
## Tujuan

Menerapkan seluruh materi yang sudah dipelajari (HTML, CSS, JavaScript, dan Agentic Coding) dengan membangun sebuah website sederhana menggunakan bantuan AI coding agent (misalnya Claude Code, GitHub Copilot Agent, Cursor Agent, atau alat sejenis), sekaligus melatih peran kamu sebagai "arsitek" yang mengarahkan AI tersebut.

## Apa yang Harus Dibuat

Pilih dan bangun SATU website sederhana sesuai minat kamu, contohnya:
- Halaman portofolio pribadi
- Landing page untuk sebuah produk/acara fiktif
- Tools/aplikasi web kecil (misalnya kalkulator sederhana, to-do list)

Website harus dibangun menggunakan HTML, CSS, dan JavaScript (sesuai yang sudah dipelajari di modul 1-3), dan proses pengerjaannya harus melibatkan bantuan AI coding agent sebagai "pekerja" yang kamu arahkan sebagai "arsitek".

## Deliverable (Yang Harus Dikumpulkan)

Kumpulkan SATU file ZIP yang berisi:

1. **Seluruh source code** — semua file HTML, CSS, dan JavaScript dari website yang kamu bangun.
2. **Dokumentasi** (file teks/markdown terpisah) yang WAJIB kamu ketik SENDIRI secara manual (bukan hasil AI generate, bukan copy-paste dari AI), berisi:
   - Apa yang kamu bangun dan mengapa memilih ide tersebut
   - Prompt/instruksi apa saja yang kamu berikan ke AI coding agent selama proses pengerjaan
   - Keputusan desain apa yang kamu ambil sendiri sebagai "arsitek" (misalnya struktur halaman, warna, layout, fitur yang dipilih/tidak dipilih)
   - Bagian mana dari hasil AI yang kamu review, ubah, atau tolak, dan alasannya
   - Apa yang kamu pelajari dari proses ini

**PENTING:** Dokumentasi harus ditulis dengan kata-katamu sendiri untuk membuktikan pemahamanmu terhadap proses yang kamu jalani — bukan hasil salin-tempel dari jawaban AI. Dokumentasi yang terindikasi ditulis oleh AI (bukan oleh siswa sendiri) tidak akan dinilai sesuai capaian pembelajaran modul ini.

## Format Pengumpulan

- Kumpulkan sebagai satu file **ZIP** saja (source code + dokumentasi digabung dalam satu ZIP).
- Ukuran file maksimal 20MB.
- Batas waktu pengumpulan: 7 hari dari tanggal tugas ini diberikan. Tugas ini adalah tugas mandiri (take-home) yang terpisah dari sesi belajar di kelas.

## Kriteria Penilaian (Gambaran Umum)

- Website berfungsi dan menerapkan HTML, CSS, dan JavaScript dengan benar
- Dokumentasi lengkap dan jelas menjelaskan proses kolaborasi dengan AI agent
- Terlihat adanya keputusan/pertimbangan mandiri dari siswa (bukan hanya menerima mentah-mentah hasil AI)
- Dokumentasi ditulis dengan pemahaman sendiri, bukan hasil AI generate
TEXT,
            ],
        ];
    }
}
