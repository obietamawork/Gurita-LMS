<?php

namespace Tests\Unit;

use App\Models\Course;
use PHPUnit\Framework\TestCase;

class CourseProgressTest extends TestCase
{
    public function test_progress_uses_lesson_count_instead_of_module_count(): void
    {
        $this->assertSame(50.0, Course::calculateAverageProgress(1, 1, 2));
    }

    public function test_progress_never_exceeds_one_hundred_percent(): void
    {
        $this->assertSame(100.0, Course::calculateAverageProgress(3, 1, 2));
    }

    public function test_progress_is_zero_without_enrollment_or_lessons(): void
    {
        $this->assertSame(0.0, Course::calculateAverageProgress(5, 0, 2));
        $this->assertSame(0.0, Course::calculateAverageProgress(5, 2, 0));
    }
}
