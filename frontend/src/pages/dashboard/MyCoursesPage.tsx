import { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import {
  Card,
  CardContent,
} from "@/components/ui/card";
import CourseSummaryCard from "@/components/courses/CourseSummaryCard";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Plus,
  Search,
  BookOpen,
  Users,
  Edit,
  Eye,
  MoreHorizontal,
  Archive,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import api from "@/lib/api";
import { useToast } from "@/hooks/useToast";

interface Course {
  id: string;
  title: string;
  description: string;
  classroom_names: string[];
  status: "draft" | "published" | "archived";
  thumbnail?: string;
  students_count: number;
  modules_count: number;
  created_at: string;
}

export default function MyCoursesPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [courseToDelete, setCourseToDelete] = useState<Course | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const deleteRequestInFlight = useRef(false);
  const { toast } = useToast();

  useEffect(() => {
    loadCourses();
  }, []);

  const loadCourses = async () => {
    try {
      const response = await api.get("/my-courses");
      const data = response.data.data || [];
      setCourses(
        (Array.isArray(data) ? data : data.data || []).map(
          (c: Record<string, unknown>) => ({
            id: c.id as string,
            title: (c.title as string) || "",
            description: (c.description as string) || "",
            classroom_names: Array.isArray(c.classroom_names)
              ? (c.classroom_names as string[]).filter(Boolean)
              : [],
            status: (c.status as string) || "draft",
            thumbnail: c.thumbnail as string | undefined,
            students_count:
              (c.students_count as number) ||
              (c.enrollments_count as number) ||
              0,
            modules_count: (c.modules_count as number) || 0,
            created_at: (c.created_at as string) || "",
          }),
        ),
      );
    } catch {
      setCourses([]);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteCourse = async (courseToDelete: Course) => {
    if (deleteRequestInFlight.current) return;

    deleteRequestInFlight.current = true;
    setIsDeleting(true);
    try {
      await api.delete(`/courses/${courseToDelete.id}`);
      setCourses((prev) => prev.filter((c) => c.id !== courseToDelete.id));
      setCourseToDelete(null);
      toast({ title: "Berhasil", description: "Kursus berhasil diarsipkan" });
    } catch (error: unknown) {
      const errMsg = (error as { response?: { data?: { message?: string } } })
        ?.response?.data?.message;
      toast({
        title: "Gagal menghapus",
        description: errMsg || "Terjadi kesalahan",
        variant: "destructive",
      });
    } finally {
      deleteRequestInFlight.current = false;
      setIsDeleting(false);
    }
  };

  const filteredCourses = courses.filter((course) => {
    const matchesSearch =
      course.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      course.description.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus =
      statusFilter === "all" || course.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "published":
        return <Badge className="bg-green-100 text-green-800">Published</Badge>;
      case "draft":
        return <Badge variant="secondary">Draft</Badge>;
      case "archived":
        return <Badge variant="outline">Archived</Badge>;
      default:
        return null;
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Kursus Saya</h1>
          <p className="text-muted-foreground">Kelola kursus yang Anda buat</p>
        </div>
        <Button asChild>
          <Link to="/teacher/courses/create">
            <Plus className="h-4 w-4 mr-2" />
            Buat Kursus Baru
          </Link>
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Cari kursus..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-full sm:w-[180px]">
            <SelectValue placeholder="Filter status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua Status</SelectItem>
            <SelectItem value="published">Published</SelectItem>
            <SelectItem value="draft">Draft</SelectItem>
            <SelectItem value="archived">Archived</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardContent className="pt-6">
            <div className="text-2xl font-bold font-data">{courses.length}</div>
            <p className="text-sm text-muted-foreground">Total Kursus</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-2xl font-bold font-data text-green-600">
              {courses.filter((c) => c.status === "published").length}
            </div>
            <p className="text-sm text-muted-foreground">Published</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-2xl font-bold font-data text-yellow-600">
              {courses.filter((c) => c.status === "draft").length}
            </div>
            <p className="text-sm text-muted-foreground">Draft</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-2xl font-bold font-data">
              {courses.reduce(
                (acc, c) => acc + (Number(c.students_count) || 0),
                0,
              )}
            </div>
            <p className="text-sm text-muted-foreground">Total Siswa</p>
          </CardContent>
        </Card>
      </div>

      {/* Courses Grid */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {filteredCourses.map((course) => (
          <CourseSummaryCard
            key={course.id}
            title={course.title}
            description={course.description}
            thumbnail={course.thumbnail}
            classroomNames={course.classroom_names}
            badge={
              <>
                {getStatusBadge(course.status)}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="ml-auto">
                      <MoreHorizontal className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem asChild>
                      <Link to={`/teacher/courses/${course.id}/edit`}>
                        <Edit className="h-4 w-4 mr-2" />
                        Edit
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link to={`/courses/${course.id}`}>
                        <Eye className="h-4 w-4 mr-2" />
                        Preview
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link to={`/teacher/courses/${course.id}/students`}>
                        <Users className="h-4 w-4 mr-2" />
                        Siswa
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="text-destructive"
                      onSelect={(e) => {
                        e.preventDefault();
                        setTimeout(() => setCourseToDelete(course), 0);
                      }}
                    >
                      <Archive className="h-4 w-4 mr-2" />
                      Arsipkan
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            }
            metrics={[
              {
                icon: <Users className="h-4 w-4" />,
                label: `${course.students_count} siswa`,
              },
              {
                icon: <BookOpen className="h-4 w-4" />,
                label: `${course.modules_count} modul`,
              },
            ]}
            actions={
              <>
                <Button asChild variant="outline" className="flex-1">
                  <Link to={`/teacher/courses/${course.id}/edit`}>
                    <Edit className="h-4 w-4 mr-2" />
                    Edit
                  </Link>
                </Button>
                <Button asChild className="flex-1">
                  <Link to={`/teacher/courses/${course.id}/students`}>
                    <Users className="h-4 w-4 mr-2" />
                    Siswa
                  </Link>
                </Button>
              </>
            }
          />
        ))}
      </div>

      {filteredCourses.length === 0 && (
        <Card>
          <CardContent className="py-8 text-center text-muted-foreground">
            {searchQuery || statusFilter !== "all" ? (
              <p>Tidak ada kursus yang sesuai dengan filter</p>
            ) : (
              <div>
                <p className="mb-4">Anda belum membuat kursus apapun</p>
                <Button asChild>
                  <Link to="/teacher/courses/create">
                    <Plus className="h-4 w-4 mr-2" />
                    Buat Kursus Pertama
                  </Link>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Delete Confirmation Dialog */}
      <AlertDialog
        open={!!courseToDelete}
        onOpenChange={(open) => {
          if (!open && !deleteRequestInFlight.current) {
            setCourseToDelete(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Arsipkan Kursus</AlertDialogTitle>
            <AlertDialogDescription>
              Kursus &quot;{courseToDelete?.title}&quot; tidak akan tampil lagi pada
              daftar aktif. Riwayat siswa, progres, nilai, dan pengumpulan tetap
              tersimpan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Batal</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={isDeleting}
              onClick={async () => {
                if (courseToDelete) {
                  await handleDeleteCourse(courseToDelete);
                }
              }}
            >
              {isDeleting ? "Mengarsipkan..." : "Arsipkan"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
