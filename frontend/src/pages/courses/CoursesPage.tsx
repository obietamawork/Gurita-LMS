import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { Search, BookOpen, Users, GraduationCap } from "lucide-react";
import api from "@/lib/api";

interface Course {
  id: string;
  title: string;
  description: string;
  category?: { id: string; name: string; slug?: string };
  status: string;
  thumbnail?: string;
  students_count: number;
  modules_count: number;
  teacher?: { id: string; name: string; avatar?: string };
}

const getMediaUrl = (path?: string) => {
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  const apiBase =
    import.meta.env.VITE_API_URL || "http://localhost:8000/api/v1";
  const apiOrigin = apiBase.replace(/\/api\/?.*$/, "");
  const cleanPath = path.replace(/^\/+/, "").replace(/^storage\//, "");
  return `${apiOrigin}/storage/${cleanPath}`;
};

export default function CoursesPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    loadCourses();
  }, []);

  const loadCourses = async () => {
    try {
      // GET /courses defaults to published only (backend scope)
      const response = await api.get("/courses");
      const raw = response.data.data || response.data || [];
      const list = Array.isArray(raw) ? raw : raw.data || [];
      setCourses(list);
    } catch (e) {
      console.error("Failed to load courses:", e);
      setCourses([]);
    } finally {
      setLoading(false);
    }
  };

  const filteredCourses = courses.filter((course) => {
    const matchesSearch =
      course.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (course.description || "")
        .toLowerCase()
        .includes(searchQuery.toLowerCase());
    return matchesSearch;
  });

  if (loading) {
    return (
      <div className="container py-8">
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="container py-8 space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold">Mata Pelajaran</h1>
        <p className="text-muted-foreground">
          Temukan mata pelajaran yang tersedia di SMK
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Cari mata pelajaran..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>
      </div>

      {/* Courses Grid */}
      {filteredCourses.length > 0 ? (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filteredCourses.map((course) => (
            <Link key={course.id} to={`/courses/${course.id}`}>
              <Card className="h-full flex flex-col hover:shadow-lg transition-shadow cursor-pointer">
                {/* Thumbnail */}
                {course.thumbnail ? (
                  <div className="aspect-video overflow-hidden rounded-t-lg">
                    <img
                      src={getMediaUrl(course.thumbnail)}
                      alt={course.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="aspect-video bg-gradient-to-br from-primary/20 to-primary/5 rounded-t-lg flex items-center justify-center">
                    <GraduationCap className="h-12 w-12 text-primary/40" />
                  </div>
                )}
                <CardHeader className="pb-2">
                  <div className="flex items-center gap-2 mb-1">
                    {course.category && (
                      <Badge variant="secondary" className="text-xs">
                        {course.category.name}
                      </Badge>
                    )}
                  </div>
                  <CardTitle className="text-lg line-clamp-2">
                    {course.title}
                  </CardTitle>
                  <CardDescription className="line-clamp-2">
                    {course.description}
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex-1">
                  {course.teacher && (
                    <p className="text-sm text-muted-foreground">
                      Oleh: {course.teacher.name}
                    </p>
                  )}
                </CardContent>
                <CardFooter className="border-t pt-4">
                  <div className="flex items-center gap-4 text-sm text-muted-foreground w-full">
                    <div className="flex items-center gap-1">
                      <Users className="h-4 w-4" />
                      {Number(course.students_count) || 0} siswa
                    </div>
                    <div className="flex items-center gap-1">
                      <BookOpen className="h-4 w-4" />
                      {Number(course.modules_count) || 0} modul
                    </div>
                  </div>
                </CardFooter>
              </Card>
            </Link>
          ))}
        </div>
      ) : (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            {searchQuery ? (
              <p>Tidak ada mata pelajaran yang sesuai dengan pencarian</p>
            ) : (
              <div>
                <GraduationCap className="h-12 w-12 mx-auto mb-4 text-muted-foreground/50" />
                <p>Belum ada mata pelajaran yang tersedia</p>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
