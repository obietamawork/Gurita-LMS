import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import CourseSummaryCard from "@/components/courses/CourseSummaryCard";
import { Pagination } from "@/components/ui/pagination";
import {
  Search,
  Users,
  BookOpen,
  Eye,
  RefreshCcw,
  UserCog,
} from "lucide-react";
import { useToast } from "@/hooks/useToast";
import api from "@/lib/api";

type CourseItem = {
  id: string;
  title: string;
  short_description?: string | null;
  description?: string | null;
  status: "draft" | "published" | "archived";
  thumbnail?: string | null;
  students_count: number;
  modules_count: number;
  teacher?: {
    id: string;
    name: string;
    email: string;
  } | null;
  category?: {
    name: string;
  } | null;
  classroom_name?: string | null;
  classroom_names?: string[];
  department_name?: string | null;
  department_code?: string | null;
  grade_level_name?: string | null;
  enrolled_count?: number;
  lessons_count?: number;
  average_progress?: number;
};

type TeacherItem = {
  id: string;
  name: string;
  email: string;
};

export default function AdminCoursesPage() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [teachers, setTeachers] = useState<TeacherItem[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [teacherFilter, setTeacherFilter] = useState("all");
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferCourse, setTransferCourse] = useState<CourseItem | null>(null);
  const [targetTeacherId, setTargetTeacherId] = useState("");
  const [transferring, setTransferring] = useState(false);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const perPage = 20;

  // Reset to page 1 whenever a filter changes, then debounce the search box
  // so we don't fire a request per keystroke. Skipped on mount — the
  // page-effect below already handles the initial load, and both effects
  // firing on mount caused a visible double fetch.
  const filtersMounted = useRef(false);
  useEffect(() => {
    if (!filtersMounted.current) {
      filtersMounted.current = true;
      return;
    }
    const handle = setTimeout(() => {
      setPage(1);
      loadData(1);
    }, 350);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery, statusFilter, teacherFilter]);

  useEffect(() => {
    loadData(page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  useEffect(() => {
    loadTeachers();
  }, []);

  const loadTeachers = async () => {
    try {
      const teachersRes = await api.get("/admin/users", {
        params: { role: "teacher" },
      });
      const rawTeachers = teachersRes.data?.data || [];
      const mappedTeachers = (
        Array.isArray(rawTeachers) ? rawTeachers : rawTeachers.data || []
      ) as TeacherItem[];
      setTeachers(mappedTeachers);
    } catch {
      setTeachers([]);
    }
  };

  const loadData = async (targetPage: number) => {
    setLoading(true);
    try {
      const coursesRes = await api.get("/admin/courses", {
        params: {
          page: targetPage,
          per_page: perPage,
          search: searchQuery.trim() || undefined,
          status: statusFilter !== "all" ? statusFilter : undefined,
          teacher_id: teacherFilter !== "all" ? teacherFilter : undefined,
        },
      });

      // sendPaginatedResponse puts items directly in `data` and pagination
      // metadata in a sibling `meta` key — not nested under data.
      const mappedCourses = (coursesRes.data?.data || []) as CourseItem[];
      const meta = coursesRes.data?.meta || {};

      setCourses(mappedCourses);
      setLastPage(Math.max(1, meta.last_page || 1));
      setTotal(meta.total ?? mappedCourses.length);
    } catch {
      setCourses([]);
      toast({
        title: "Gagal memuat data",
        description: "Daftar kursus admin tidak tersedia.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const filteredCourses = courses;

  const openTransferDialog = (course: CourseItem) => {
    setTransferCourse(course);
    setTargetTeacherId(course.teacher?.id || "");
    setTransferOpen(true);
  };

  const handleTransferTeacher = async () => {
    if (!transferCourse || !targetTeacherId) return;

    setTransferring(true);
    try {
      await api.patch(`/admin/courses/${transferCourse.id}/teacher`, {
        teacher_id: targetTeacherId,
      });

      const nextTeacher =
        teachers.find((t) => t.id === targetTeacherId) || null;
      setCourses((prev) =>
        prev.map((c) =>
          c.id === transferCourse.id
            ? {
                ...c,
                teacher: nextTeacher
                  ? {
                      id: nextTeacher.id,
                      name: nextTeacher.name,
                      email: nextTeacher.email,
                    }
                  : null,
              }
            : c,
        ),
      );

      toast({
        title: "Berhasil",
        description: "Guru pengampu kursus berhasil ditransfer.",
      });

      setTransferOpen(false);
      setTransferCourse(null);
      setTargetTeacherId("");
    } catch (error: any) {
      toast({
        title: "Gagal transfer",
        description:
          error.response?.data?.message ||
          "Tidak dapat memproses transfer guru.",
        variant: "destructive",
      });
    } finally {
      setTransferring(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "published":
        return <Badge className="bg-green-100 text-green-800">Published</Badge>;
      case "draft":
        return <Badge variant="secondary">Draft</Badge>;
      case "archived":
        return <Badge variant="outline">Archived</Badge>;
      default:
        return <Badge variant="outline">Unknown</Badge>;
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <RefreshCcw className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Kursus</h1>
        <p className="text-muted-foreground">
          Pantau semua kursus, guru pengampu, dan intervensi administratif.
        </p>
      </div>

      <Card>
        <CardContent className="pt-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="relative md:col-span-2">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-10"
                placeholder="Cari judul kursus atau nama guru..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <div className="flex gap-2">
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua Status</SelectItem>
                  <SelectItem value="published">Published</SelectItem>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="archived">Archived</SelectItem>
                </SelectContent>
              </Select>
              <Select value={teacherFilter} onValueChange={setTeacherFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="Guru" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua Guru</SelectItem>
                  {teachers.map((teacher) => (
                    <SelectItem key={teacher.id} value={teacher.id}>
                      {teacher.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filteredCourses.map((course) => (
          <CourseSummaryCard
            key={course.id}
            title={course.title}
            teacherName={course.teacher?.name}
            description={course.short_description || course.description}
            thumbnail={course.thumbnail}
            classroomNames={
              course.classroom_names?.length
                ? course.classroom_names
                : course.classroom_name
                  ? [course.classroom_name]
                  : []
            }
            badge={getStatusBadge(course.status)}
            metrics={[
              {
                icon: <Users className="h-4 w-4" />,
                label: `${course.enrolled_count ?? course.students_count ?? 0} siswa`,
              },
              {
                icon: <BookOpen className="h-4 w-4" />,
                label: `${course.lessons_count ?? 0} materi`,
              },
            ]}
            progress={course.average_progress}
            actions={
              <>
                <Button asChild variant="outline" size="sm">
                  <Link to={`/courses/${course.id}`}>
                    <Eye className="mr-2 h-4 w-4" />
                    Lihat
                  </Link>
                </Button>
                <Button asChild variant="outline" size="sm">
                  <Link to={`/teacher/courses/${course.id}/students`}>
                    <Users className="mr-2 h-4 w-4" />
                    Siswa
                  </Link>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => openTransferDialog(course)}
                >
                  <UserCog className="mr-2 h-4 w-4" />
                  Guru
                </Button>
              </>
            }
          />
        ))}
      </div>

      {filteredCourses.length === 0 && !loading && (
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">
            Tidak ada kursus sesuai filter.
          </CardContent>
        </Card>
      )}

      <Pagination
        page={page}
        lastPage={lastPage}
        total={total}
        perPage={perPage}
        onPageChange={setPage}
        disabled={loading}
      />

      <Dialog
        open={transferOpen}
        onOpenChange={(open) => {
          setTransferOpen(open);
          if (!open) {
            setTransferCourse(null);
            setTargetTeacherId("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Transfer Guru Pengampu</DialogTitle>
            <DialogDescription>
              Pindahkan kursus {transferCourse?.title || ""} ke guru lain.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <Label htmlFor="transfer-teacher">Guru Target</Label>
            <Select value={targetTeacherId} onValueChange={setTargetTeacherId}>
              <SelectTrigger id="transfer-teacher">
                <SelectValue placeholder="Pilih guru" />
              </SelectTrigger>
              <SelectContent>
                {teachers.map((teacher) => (
                  <SelectItem key={teacher.id} value={teacher.id}>
                    {teacher.name} ({teacher.email})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setTransferOpen(false)}>
              Batal
            </Button>
            <Button
              onClick={handleTransferTeacher}
              disabled={!targetTeacherId || transferring}
            >
              {transferring && (
                <RefreshCcw className="h-4 w-4 mr-2 animate-spin" />
              )}
              Simpan Transfer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
