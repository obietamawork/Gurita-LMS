import type { ReactNode } from "react";
import { BookOpen } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { getMediaUrl } from "@/lib/media";

export interface CourseMetric {
  label: string;
  icon?: ReactNode;
}

interface CourseSummaryCardProps {
  title: string;
  teacherName?: string | null;
  description?: string | null;
  thumbnail?: string | null;
  classroomNames?: string[];
  badge?: ReactNode;
  metrics?: CourseMetric[];
  progress?: number | null;
  progressLabel?: string;
  actions?: ReactNode;
}

function clampProgress(value: number | null | undefined): number {
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) return 0;
  return Math.min(100, Math.max(0, numericValue));
}

export default function CourseSummaryCard({
  title,
  teacherName,
  description,
  thumbnail,
  classroomNames = [],
  badge,
  metrics = [],
  progress,
  progressLabel = "progres",
  actions,
}: CourseSummaryCardProps) {
  const safeProgress = clampProgress(progress);
  const classes = classroomNames.filter(Boolean);
  const classroomLabel =
    classes.length > 0 ? classes.join(", ") : "Semua kelas";

  return (
    <Card className="flex h-full flex-col overflow-hidden">
      {thumbnail ? (
        <div className="aspect-video overflow-hidden bg-muted">
          <img
            src={getMediaUrl(thumbnail)}
            alt={title}
            className="h-full w-full object-cover"
            loading="lazy"
          />
        </div>
      ) : (
        <div className="flex aspect-video items-center justify-center bg-gradient-to-br from-primary/10 to-primary/5">
          <BookOpen className="h-10 w-10 text-primary/40" />
        </div>
      )}

      <div className="flex flex-1 flex-col gap-4 p-4 sm:p-5">
        <div className="min-w-0 space-y-2">
          {badge && (
            <div className="flex flex-wrap items-center gap-2">{badge}</div>
          )}
          <div>
            <h3 className="text-lg font-semibold leading-snug">{title}</h3>
            {teacherName && (
              <p className="text-sm text-muted-foreground">
                Guru: {teacherName}
              </p>
            )}
            <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
              {description || "Belum ada deskripsi kursus."}
            </p>
          </div>
        </div>

        <div className="text-sm">
          <div className="min-w-0 rounded-md border bg-muted/20 px-3 py-2">
            <p className="text-xs font-medium text-muted-foreground">Kelas</p>
            <p className="break-words font-medium text-foreground">
              {classroomLabel}
            </p>
          </div>
        </div>

        <div className="mt-auto space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-muted-foreground">
              {metrics.map((metric, index) => (
                <span
                  key={`${metric.label}-${index}`}
                  className="inline-flex items-center gap-1"
                >
                  {metric.icon}
                  {metric.label}
                </span>
              ))}
            </div>
            {progress != null && (
              <span className="font-medium">
                {safeProgress}% {progressLabel}
              </span>
            )}
          </div>
          {progress != null && <Progress value={safeProgress} className="h-2" />}
        </div>

        {actions && (
          <div className="flex flex-col gap-2 pt-1 sm:flex-row [&>*]:flex-1">
            {actions}
          </div>
        )}
      </div>
    </Card>
  );
}
