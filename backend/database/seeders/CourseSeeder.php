<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Str;
use App\Models\User;
use App\Models\Course;
use App\Models\Category;
use App\Models\Module;
use App\Models\Lesson;

class CourseSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $teachers = User::role('teacher')->get();
        $categories = Category::all();

        // Sample courses data
        $coursesData = [
            [
                'title' => 'Laravel 11 dari Nol sampai Mahir',
                'slug' => 'laravel-11-dari-nol-sampai-mahir',
                'description' => 'Pelajari framework Laravel 11 dari dasar hingga fitur-fitur advanced. Kursus ini mencakup routing, controllers, Eloquent ORM, authentication, API development, dan deployment.',
                'short_description' => 'Kuasai Laravel 11 framework dengan panduan lengkap dari dasar hingga mahir.',
                'level' => 'beginner',
                'category_slug' => 'web-development',
                'is_featured' => true,
                'status' => 'published',
                'price' => 0,
                'is_free' => true,
                'modules' => [
                    [
                        'title' => 'Pengenalan Laravel',
                        'description' => 'Memahami apa itu Laravel dan persiapan development environment',
                        'lessons' => [
                            ['title' => 'Apa itu Laravel?', 'type' => 'video', 'duration' => 15],
                            ['title' => 'Instalasi Laravel', 'type' => 'video', 'duration' => 20],
                            ['title' => 'Struktur Folder Laravel', 'type' => 'text', 'duration' => 10],
                        ],
                    ],
                    [
                        'title' => 'Routing dan Controllers',
                        'description' => 'Memahami sistem routing dan controllers di Laravel',
                        'lessons' => [
                            ['title' => 'Basic Routing', 'type' => 'video', 'duration' => 25],
                            ['title' => 'Route Parameters', 'type' => 'video', 'duration' => 20],
                            ['title' => 'Controllers', 'type' => 'video', 'duration' => 30],
                            ['title' => 'Quiz: Routing', 'type' => 'quiz', 'duration' => 15],
                        ],
                    ],
                    [
                        'title' => 'Eloquent ORM',
                        'description' => 'Database operations dengan Eloquent ORM',
                        'lessons' => [
                            ['title' => 'Migrations', 'type' => 'video', 'duration' => 25],
                            ['title' => 'Models', 'type' => 'video', 'duration' => 20],
                            ['title' => 'Relationships', 'type' => 'video', 'duration' => 35],
                            ['title' => 'Tugas: CRUD Operations', 'type' => 'assignment', 'duration' => 60],
                        ],
                    ],
                ],
            ],
            [
                'title' => 'React.js Modern Web Development',
                'slug' => 'reactjs-modern-web-development',
                'description' => 'Bangun aplikasi web modern dengan React.js. Pelajari hooks, state management, routing, dan integrasi dengan backend API.',
                'short_description' => 'Kuasai React.js untuk membangun aplikasi web interaktif dan modern.',
                'level' => 'intermediate',
                'category_slug' => 'web-development',
                'is_featured' => true,
                'status' => 'published',
                'price' => 299000,
                'is_free' => false,
                'modules' => [
                    [
                        'title' => 'Fundamental React',
                        'description' => 'Dasar-dasar React.js',
                        'lessons' => [
                            ['title' => 'Introduction to React', 'type' => 'video', 'duration' => 20],
                            ['title' => 'JSX dan Components', 'type' => 'video', 'duration' => 30],
                            ['title' => 'Props dan State', 'type' => 'video', 'duration' => 35],
                        ],
                    ],
                    [
                        'title' => 'React Hooks',
                        'description' => 'Penggunaan hooks di React',
                        'lessons' => [
                            ['title' => 'useState dan useEffect', 'type' => 'video', 'duration' => 40],
                            ['title' => 'Custom Hooks', 'type' => 'video', 'duration' => 30],
                            ['title' => 'useContext dan useReducer', 'type' => 'video', 'duration' => 35],
                        ],
                    ],
                ],
            ],
            [
                'title' => 'Python untuk Data Science',
                'slug' => 'python-untuk-data-science',
                'description' => 'Pelajari Python untuk analisis data, visualisasi, dan machine learning dasar. Menggunakan library populer seperti Pandas, NumPy, dan Matplotlib.',
                'short_description' => 'Analisis data dengan Python menggunakan Pandas, NumPy, dan Matplotlib.',
                'level' => 'beginner',
                'category_slug' => 'data-science',
                'is_featured' => false,
                'status' => 'published',
                'price' => 199000,
                'is_free' => false,
                'modules' => [
                    [
                        'title' => 'Python Basics',
                        'description' => 'Dasar pemrograman Python',
                        'lessons' => [
                            ['title' => 'Setup Environment', 'type' => 'video', 'duration' => 15],
                            ['title' => 'Variabel dan Tipe Data', 'type' => 'video', 'duration' => 25],
                            ['title' => 'Control Flow', 'type' => 'video', 'duration' => 30],
                        ],
                    ],
                    [
                        'title' => 'Pandas dan NumPy',
                        'description' => 'Library untuk manipulasi data',
                        'lessons' => [
                            ['title' => 'Introduction to NumPy', 'type' => 'video', 'duration' => 35],
                            ['title' => 'DataFrames dengan Pandas', 'type' => 'video', 'duration' => 40],
                            ['title' => 'Data Cleaning', 'type' => 'video', 'duration' => 45],
                        ],
                    ],
                ],
            ],
        ];

        foreach ($coursesData as $index => $courseData) {
            $teacher = $teachers[$index % count($teachers)];
            $category = $categories->where('slug', $courseData['category_slug'])->first();

            $course = Course::create([
                'teacher_id' => $teacher->id,
                'category_id' => $category?->id,
                'title' => $courseData['title'],
                'slug' => $courseData['slug'],
                'description' => $courseData['description'],
                'short_description' => $courseData['short_description'],
                'level' => $courseData['level'],
                'status' => $courseData['status'],
                'price' => $courseData['price'],
                'is_free' => $courseData['is_free'],
                'is_featured' => $courseData['is_featured'],
                'published_at' => $courseData['status'] === 'published' ? now() : null,
            ]);

            // Create modules and lessons
            foreach ($courseData['modules'] as $moduleIndex => $moduleData) {
                $module = Module::create([
                    'course_id' => $course->id,
                    'title' => $moduleData['title'],
                    'description' => $moduleData['description'],
                    'order' => $moduleIndex + 1,
                    'is_published' => true,
                ]);

                foreach ($moduleData['lessons'] as $lessonIndex => $lessonData) {
                    Lesson::create([
                        'module_id' => $module->id,
                        'title' => $lessonData['title'],
                        'type' => $lessonData['type'],
                        'duration_minutes' => $lessonData['duration'],
                        'order' => $lessonIndex + 1,
                        'is_published' => true,
                        'is_free_preview' => $moduleIndex === 0 && $lessonIndex === 0, // First lesson as preview
                        'content' => $lessonData['type'] === 'text' ? 'Sample lesson content...' : null,
                    ]);
                }
            }
        }

        $this->command->info('Courses with modules and lessons created successfully!');
    }
}
