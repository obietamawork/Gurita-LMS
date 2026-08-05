<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        DB::transaction(function () {
            $lessonIds = DB::table('assignments')
                ->select('lesson_id')
                ->groupBy('lesson_id')
                ->havingRaw('COUNT(*) > 1')
                ->pluck('lesson_id');

            foreach ($lessonIds as $lessonId) {
                $assignments = DB::table('assignments')
                    ->where('lesson_id', $lessonId)
                    ->orderByRaw('CASE WHEN deleted_at IS NULL THEN 0 ELSE 1 END')
                    ->orderBy('created_at')
                    ->get();

                $canonical = $assignments->shift();
                if (! $canonical) {
                    continue;
                }

                foreach ($assignments as $duplicate) {
                    $submissions = DB::table('submissions')
                        ->where('assignment_id', $duplicate->id)
                        ->get();

                    foreach ($submissions as $source) {
                        $target = DB::table('submissions')
                            ->where('assignment_id', $canonical->id)
                            ->where('user_id', $source->user_id)
                            ->first();

                        if (! $target) {
                            DB::table('submissions')
                                ->where('id', $source->id)
                                ->update(['assignment_id' => $canonical->id]);
                            continue;
                        }

                        $sourceTime = strtotime((string) ($source->submitted_at ?? $source->updated_at));
                        $targetTime = strtotime((string) ($target->submitted_at ?? $target->updated_at));
                        if ($sourceTime >= $targetTime) {
                            DB::table('submissions')->where('id', $target->id)->update([
                                'content' => $source->content ?: $target->content,
                                'files' => $source->files && $source->files !== '[]' ? $source->files : $target->files,
                                'score' => $source->score,
                                'feedback' => $source->feedback,
                                'status' => $source->status,
                                'is_late' => $source->is_late,
                                'late_days' => $source->late_days,
                                'penalty_applied' => $source->penalty_applied,
                                'submitted_at' => $source->submitted_at,
                                'graded_at' => $source->graded_at,
                                'graded_by' => $source->graded_by,
                                'updated_at' => $source->updated_at,
                            ]);
                        }

                        DB::table('submissions')->where('id', $source->id)->delete();
                    }

                    DB::table('assignments')->where('id', $duplicate->id)->delete();
                }
            }
        });

        Schema::table('assignments', function (Blueprint $table) {
            $table->unique('lesson_id', 'assignments_lesson_id_unique');
        });
    }

    public function down(): void
    {
        Schema::table('assignments', function (Blueprint $table) {
            $table->dropUnique('assignments_lesson_id_unique');
        });
    }
};
