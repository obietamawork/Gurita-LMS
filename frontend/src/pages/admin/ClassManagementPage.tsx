import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpCircle,
  CalendarRange,
  GraduationCap,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmActionDialog } from "@/components/ui/confirm-action-dialog";
import api from "@/lib/api";
import { useToast } from "@/hooks/useToast";

interface Department {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  classrooms_count?: number;
  student_profiles_count?: number;
}

interface GradeLevel {
  id: string;
  name: string;
  level: number;
  description?: string | null;
  classrooms_count?: number;
  is_active: boolean;
}

interface AcademicYear {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  is_active: boolean;
}

interface Classroom {
  id: string;
  department_id: string;
  grade_level_id: string;
  academic_year_id: string;
  name: string;
  full_name: string;
  capacity: number;
  students_count: number;
  is_active: boolean;
  department?: Department;
  grade_level?: GradeLevel;
  academic_year?: AcademicYear;
}

interface PromotionPreview {
  source_year: { id: string; name: string };
  target_year: { id: string; name: string };
  totals: {
    active_students: number;
    promotable_students: number;
    graduate_students: number;
    unmapped_students: number;
    duplicate_in_target_students: number;
  };
  class_summaries: Array<{
    source_classroom_id: string;
    source_classroom_name: string;
    student_count: number;
    action: "promote" | "graduate" | "unmapped";
    target_classroom_name: string | null;
    promotable_count: number;
  }>;
}

const emptyDepartment = { code: "", name: "", description: "" };
const emptyGrade = { name: "", level: "", description: "" };
const emptyClassroom = {
  department_id: "",
  grade_level_id: "",
  academic_year_id: "",
  name: "",
  capacity: "36",
};
const emptyYear = { name: "", start_date: "", end_date: "", is_active: true };

export default function ClassManagementPage() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [grades, setGrades] = useState<GradeLevel[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("all");
  const [gradeFilter, setGradeFilter] = useState("all");

  const [departmentDialog, setDepartmentDialog] = useState(false);
  const [editingDepartment, setEditingDepartment] = useState<Department | null>(
    null,
  );
  const [departmentForm, setDepartmentForm] = useState(emptyDepartment);
  const [gradeDialog, setGradeDialog] = useState(false);
  const [editingGrade, setEditingGrade] = useState<GradeLevel | null>(null);
  const [gradeForm, setGradeForm] = useState(emptyGrade);
  const [classroomDialog, setClassroomDialog] = useState(false);
  const [editingClassroom, setEditingClassroom] = useState<Classroom | null>(
    null,
  );
  const [classroomForm, setClassroomForm] = useState(emptyClassroom);
  const [yearDialog, setYearDialog] = useState(false);
  const [editingYear, setEditingYear] = useState<AcademicYear | null>(null);
  const [yearForm, setYearForm] = useState(emptyYear);
  const [promotionDialog, setPromotionDialog] = useState(false);
  const [promotionSource, setPromotionSource] = useState("");
  const [promotionTarget, setPromotionTarget] = useState("");
  const [promotionPreview, setPromotionPreview] =
    useState<PromotionPreview | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [pendingAction, setPendingAction] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    destructive?: boolean;
    run: () => Promise<void>;
  } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [totalClassroomsAllTime, setTotalClassroomsAllTime] = useState<
    number | null
  >(null);

  const loadData = async (showLoading = true) => {
    if (showLoading) setLoading(true);
    try {
      const [
        departmentResponse,
        gradeResponse,
        yearResponse,
        classroomResponse,
        statsResponse,
      ] = await Promise.all([
        api.get("/admin/departments"),
        api.get("/admin/grade-levels"),
        api.get("/admin/academic-years"),
        api.get("/admin/classrooms"),
        api.get("/admin/classes/stats").catch(() => null),
      ]);
      const nextDepartments = departmentResponse.data?.data || [];
      const nextGrades = gradeResponse.data?.data || [];
      const nextYears = yearResponse.data?.data || [];
      setDepartments(nextDepartments);
      setGrades(nextGrades);
      setYears(nextYears);
      setClassrooms(classroomResponse.data?.data || []);
      setTotalClassroomsAllTime(
        statsResponse?.data?.data?.total_classrooms ?? null,
      );

      const activeYear = nextYears.find((year: AcademicYear) => year.is_active);
      if (activeYear) {
        setClassroomForm((current) => ({
          ...current,
          academic_year_id: current.academic_year_id || activeYear.id,
        }));
        setPromotionSource((current) => current || activeYear.id);
      }
    } catch (error: any) {
      toast({
        title: "Gagal memuat struktur sekolah",
        description: error?.message,
        variant: "destructive",
      });
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const visibleClassrooms = useMemo(() => {
    const query = search.trim().toLowerCase();
    return classrooms.filter((classroom) => {
      const matchesSearch =
        !query ||
        [classroom.name, classroom.full_name, classroom.department?.name]
          .join(" ")
          .toLowerCase()
          .includes(query);
      return (
        matchesSearch &&
        (departmentFilter === "all" ||
          classroom.department_id === departmentFilter) &&
        (gradeFilter === "all" || classroom.grade_level_id === gradeFilter)
      );
    });
  }, [classrooms, departmentFilter, gradeFilter, search]);

  const saveDepartment = async () => {
    setSubmitting(true);
    try {
      if (editingDepartment) {
        await api.put(
          `/admin/departments/${editingDepartment.id}`,
          departmentForm,
        );
      } else {
        await api.post("/admin/departments", departmentForm);
      }
      setDepartmentDialog(false);
      setDepartmentForm(emptyDepartment);
      setEditingDepartment(null);
      await loadData(false);
      toast({ title: "Konsentrasi keahlian tersimpan" });
    } catch (error: any) {
      toast({
        title: "Gagal menyimpan konsentrasi",
        description: error?.message,
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const saveGrade = async () => {
    setSubmitting(true);
    try {
      const payload = { ...gradeForm, level: Number(gradeForm.level) };
      if (editingGrade)
        await api.put(`/admin/grade-levels/${editingGrade.id}`, payload);
      else await api.post("/admin/grade-levels", payload);
      setGradeDialog(false);
      setGradeForm(emptyGrade);
      setEditingGrade(null);
      await loadData(false);
      toast({ title: "Tingkat tersimpan" });
    } catch (error: any) {
      toast({
        title: "Gagal menyimpan tingkat",
        description: error?.message,
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const saveClassroom = async () => {
    setSubmitting(true);
    try {
      const payload = {
        ...classroomForm,
        capacity: Number(classroomForm.capacity),
      };
      if (editingClassroom)
        await api.put(`/admin/classrooms/${editingClassroom.id}`, payload);
      else await api.post("/admin/classrooms", payload);
      setClassroomDialog(false);
      setEditingClassroom(null);
      setClassroomForm({
        ...emptyClassroom,
        academic_year_id: years.find((year) => year.is_active)?.id || "",
      });
      await loadData(false);
      toast({ title: "Kelas tersimpan" });
    } catch (error: any) {
      toast({
        title: "Gagal menyimpan kelas",
        description: error?.message,
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const saveYear = async () => {
    if (!yearForm.name || !yearForm.start_date || !yearForm.end_date) {
      toast({
        title: "Data tahun ajaran belum lengkap",
        description: "Nama, tanggal mulai, dan tanggal selesai wajib diisi.",
        variant: "destructive",
      });
      return;
    }
    if (yearForm.end_date <= yearForm.start_date) {
      toast({
        title: "Rentang tanggal tidak valid",
        description: "Tanggal selesai harus setelah tanggal mulai.",
        variant: "destructive",
      });
      return;
    }
    setSubmitting(true);
    try {
      if (editingYear) {
        await api.put(`/admin/academic-years/${editingYear.id}`, yearForm);
      } else {
        await api.post("/admin/academic-years", yearForm);
      }
      setYearDialog(false);
      setEditingYear(null);
      setYearForm(emptyYear);
      await loadData(false);
      toast({
        title: editingYear ? "Tahun ajaran diperbarui" : "Tahun ajaran dibuat",
      });
    } catch (error: any) {
      toast({
        title: "Gagal menyimpan tahun ajaran",
        description: error?.getFirstError?.() || error?.message,
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const removeEntity = async (path: string, label: string) => {
    setPendingAction({
      title: `Arsipkan ${label}?`,
      description:
        "Item akan hilang dari daftar aktif. Data historis, nilai, dan relasi lama tetap disimpan.",
      confirmLabel: "Arsipkan",
      destructive: true,
      run: async () => {
        const response = await api.delete(path);
        await loadData(false);
        toast({ title: response.data?.message || `${label} diarsipkan` });
      },
    });
  };

  const graduateClass = (classroom: Classroom) => {
    setPendingAction({
      title: `Luluskan ${classroom.full_name}?`,
      description: `${classroom.students_count} siswa aktif pada kelas ini akan ditandai lulus dan akunnya dinonaktifkan. Histori kursus dan nilai tetap ada.`,
      confirmLabel: "Luluskan Kelas",
      run: async () => {
        const response = await api.post(
          `/admin/classrooms/${classroom.id}/graduate`,
        );
        await loadData(false);
        toast({ title: response.data?.message || "Kelulusan kelas selesai" });
      },
    });
  };

  const runPendingAction = async () => {
    if (!pendingAction) return;
    setActionBusy(true);
    try {
      await pendingAction.run();
      setPendingAction(null);
    } catch (error: any) {
      toast({
        title: "Tindakan gagal",
        description: error?.getFirstError?.() || error?.message,
        variant: "destructive",
      });
    } finally {
      setActionBusy(false);
    }
  };

  const previewPromotion = async () => {
    if (!promotionSource || !promotionTarget) return;
    setSubmitting(true);
    try {
      const response = await api.post("/admin/classes/promotion/preview", {
        source_academic_year_id: promotionSource,
        target_academic_year_id: promotionTarget,
      });
      setPromotionPreview(response.data?.data || null);
    } catch (error: any) {
      toast({
        title: "Preview promosi gagal",
        description: error?.message,
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const executePromotion = async () => {
    if (!promotionPreview) return;
    setPendingAction({
      title: "Jalankan promosi tahun ajaran?",
      description:
        "Sistem akan membuat keanggotaan kelas baru dan mempertahankan seluruh histori kelas, kursus, nilai, dan progres sebelumnya.",
      confirmLabel: "Jalankan Promosi",
      run: async () => {
        const response = await api.post("/admin/classes/promotion/execute", {
          source_academic_year_id: promotionSource,
          target_academic_year_id: promotionTarget,
        });
        const result = response.data?.data || {};
        toast({
          title: "Promosi selesai",
          description: `${result.promoted_count || 0} naik kelas, ${result.graduated_count || 0} lulus, ${result.skipped_count || 0} dilewati.`,
        });
        setPromotionDialog(false);
        setPromotionPreview(null);
        await loadData(false);
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Struktur Kelas</h1>
          <p className="text-muted-foreground">
            Kelola konsentrasi keahlian, tingkat, rombel, tahun ajaran, dan
            kenaikan kelas.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => {
              setEditingYear(null);
              setYearForm(emptyYear);
              setYearDialog(true);
            }}
          >
            <CalendarRange className="mr-2 h-4 w-4" />
            Tahun Ajaran
          </Button>
          <Button
            onClick={() => {
              setPromotionDialog(true);
              setPromotionPreview(null);
            }}
          >
            <ArrowUpCircle className="mr-2 h-4 w-4" />
            Naik Kelas
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { label: "Konsentrasi Keahlian", value: departments.length },
          { label: "Tingkat Kelas", value: grades.length },
          {
            label: "Total Kelas",
            value: totalClassroomsAllTime ?? classrooms.length,
            hint: "Semua kelas yang pernah dibuat, termasuk arsip",
          },
          {
            label: "Kelas Aktif",
            value: classrooms.length,
            hint: "Kelas di tahun ajaran yang sedang berjalan",
          },
          {
            label: "Siswa dalam kelas",
            value: classrooms.reduce(
              (sum, item) => sum + Number(item.students_count || 0),
              0,
            ),
          },
        ].map(({ label, value, hint }) => (
          <Card key={label}>
            <CardContent className="p-5">
              <p className="text-2xl font-semibold">{value}</p>
              <p className="text-sm text-muted-foreground">{label}</p>
              {hint && (
                <p className="text-xs text-muted-foreground/70 mt-1">
                  {hint}
                </p>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <Tabs defaultValue="classrooms" className="space-y-4">
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="classrooms">Kelas</TabsTrigger>
          <TabsTrigger value="departments">Konsentrasi</TabsTrigger>
          <TabsTrigger value="grades">Tingkat</TabsTrigger>
          <TabsTrigger value="years">Tahun Ajaran</TabsTrigger>
        </TabsList>

        <TabsContent value="classrooms">
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Kelas Tahun Ajaran Aktif</CardTitle>
              <Button
                onClick={() => {
                  setEditingClassroom(null);
                  setClassroomForm({
                    ...emptyClassroom,
                    academic_year_id:
                      years.find((year) => year.is_active)?.id || "",
                  });
                  setClassroomDialog(true);
                }}
              >
                <Plus className="mr-2 h-4 w-4" />
                Tambah Kelas
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 md:grid-cols-[1fr_220px_180px]">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    className="pl-9"
                    placeholder="Cari kelas..."
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                  />
                </div>
                <Select
                  value={departmentFilter}
                  onValueChange={setDepartmentFilter}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Semua konsentrasi</SelectItem>
                    {departments.map((department) => (
                      <SelectItem key={department.id} value={department.id}>
                        {department.code}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={gradeFilter} onValueChange={setGradeFilter}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Semua tingkat</SelectItem>
                    {grades.map((grade) => (
                      <SelectItem key={grade.id} value={grade.id}>
                        {grade.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Kelas</TableHead>
                      <TableHead>Konsentrasi</TableHead>
                      <TableHead>Tingkat</TableHead>
                      <TableHead>Kapasitas</TableHead>
                      <TableHead>Siswa</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loading ? (
                      <TableRow>
                        <TableCell colSpan={6} className="py-10 text-center">
                          <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                        </TableCell>
                      </TableRow>
                    ) : (
                      visibleClassrooms.map((classroom) => (
                        <TableRow key={classroom.id}>
                          <TableCell>
                            <p className="font-medium">{classroom.name}</p>
                            <p className="text-xs text-muted-foreground">
                              {classroom.full_name}
                            </p>
                          </TableCell>
                          <TableCell>{classroom.department?.name}</TableCell>
                          <TableCell>{classroom.grade_level?.name}</TableCell>
                          <TableCell>{classroom.capacity}</TableCell>
                          <TableCell>{classroom.students_count}</TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-2">
                              <Button
                                size="icon"
                                variant="outline"
                                onClick={() => {
                                  setEditingClassroom(classroom);
                                  setClassroomForm({
                                    department_id: classroom.department_id,
                                    grade_level_id: classroom.grade_level_id,
                                    academic_year_id:
                                      classroom.academic_year_id,
                                    name: classroom.name,
                                    capacity: String(classroom.capacity),
                                  });
                                  setClassroomDialog(true);
                                }}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                size="icon"
                                variant="outline"
                                title="Luluskan seluruh siswa aktif"
                                disabled={classroom.students_count === 0}
                                onClick={() => graduateClass(classroom)}
                              >
                                <GraduationCap className="h-4 w-4" />
                              </Button>
                              <Button
                                size="icon"
                                variant="outline"
                                onClick={() =>
                                  removeEntity(
                                    `/admin/classrooms/${classroom.id}`,
                                    classroom.full_name,
                                  )
                                }
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                    {!loading && visibleClassrooms.length === 0 && (
                      <TableRow>
                        <TableCell
                          colSpan={6}
                          className="py-10 text-center text-muted-foreground"
                        >
                          Belum ada kelas sesuai filter.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="departments">
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Enam Konsentrasi Keahlian</CardTitle>
              <Button
                onClick={() => {
                  setEditingDepartment(null);
                  setDepartmentForm(emptyDepartment);
                  setDepartmentDialog(true);
                }}
              >
                <Plus className="mr-2 h-4 w-4" />
                Tambah
              </Button>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Kode</TableHead>
                      <TableHead>Nama</TableHead>
                      <TableHead>Kelas</TableHead>
                      <TableHead>Siswa</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {departments.map((department) => (
                      <TableRow key={department.id}>
                        <TableCell>
                          <Badge>{department.code}</Badge>
                        </TableCell>
                        <TableCell className="font-medium">
                          {department.name}
                        </TableCell>
                        <TableCell>
                          {department.classrooms_count || 0}
                        </TableCell>
                        <TableCell>
                          {department.student_profiles_count || 0}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            <Button
                              size="icon"
                              variant="outline"
                              onClick={() => {
                                setEditingDepartment(department);
                                setDepartmentForm({
                                  code: department.code,
                                  name: department.name,
                                  description: department.description || "",
                                });
                                setDepartmentDialog(true);
                              }}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              size="icon"
                              variant="outline"
                              onClick={() =>
                                removeEntity(
                                  `/admin/departments/${department.id}`,
                                  department.code,
                                )
                              }
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="grades">
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Tingkat</CardTitle>
              <Button
                onClick={() => {
                  setEditingGrade(null);
                  setGradeForm(emptyGrade);
                  setGradeDialog(true);
                }}
              >
                <Plus className="mr-2 h-4 w-4" />
                Tambah
              </Button>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nama</TableHead>
                      <TableHead>Urutan</TableHead>
                      <TableHead>Kelas</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {grades.map((grade) => (
                      <TableRow key={grade.id}>
                        <TableCell className="font-medium">
                          {grade.name}
                        </TableCell>
                        <TableCell>{grade.level}</TableCell>
                        <TableCell>{grade.classrooms_count || 0}</TableCell>
                        <TableCell>
                          <Badge
                            variant={grade.is_active ? "default" : "secondary"}
                          >
                            {grade.is_active ? "Aktif" : "Nonaktif"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            <Button
                              size="icon"
                              variant="outline"
                              onClick={() => {
                                setEditingGrade(grade);
                                setGradeForm({
                                  name: grade.name,
                                  level: String(grade.level),
                                  description: grade.description || "",
                                });
                                setGradeDialog(true);
                              }}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              size="icon"
                              variant="outline"
                              onClick={() =>
                                removeEntity(
                                  `/admin/grade-levels/${grade.id}`,
                                  `tingkat ${grade.name}`,
                                )
                              }
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="years">
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Tahun Ajaran</CardTitle>
              <Button
                onClick={() => {
                  setEditingYear(null);
                  setYearForm(emptyYear);
                  setYearDialog(true);
                }}
              >
                <Plus className="mr-2 h-4 w-4" />
                Tambah
              </Button>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tahun</TableHead>
                      <TableHead>Mulai</TableHead>
                      <TableHead>Selesai</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {years.map((year) => (
                      <TableRow key={year.id}>
                        <TableCell className="font-medium">
                          {year.name}
                        </TableCell>
                        <TableCell>{year.start_date}</TableCell>
                        <TableCell>{year.end_date}</TableCell>
                        <TableCell>
                          <Badge
                            variant={year.is_active ? "default" : "outline"}
                          >
                            {year.is_active ? "Aktif" : "Arsip"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            {!year.is_active && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  setPendingAction({
                                    title: `Aktifkan ${year.name}?`,
                                    description:
                                      "Tahun ajaran aktif sebelumnya akan dipindahkan ke arsip.",
                                    confirmLabel: "Aktifkan",
                                    run: async () => {
                                      await api.post(
                                        `/admin/academic-years/${year.id}/activate`,
                                      );
                                      await loadData(false);
                                      toast({
                                        title: "Tahun ajaran diaktifkan",
                                      });
                                    },
                                  })
                                }
                              >
                                Aktifkan
                              </Button>
                            )}
                            <Button
                              size="icon"
                              variant="outline"
                              onClick={() => {
                                setEditingYear(year);
                                setYearForm({
                                  name: year.name,
                                  start_date: year.start_date.slice(0, 10),
                                  end_date: year.end_date.slice(0, 10),
                                  is_active: year.is_active,
                                });
                                setYearDialog(true);
                              }}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            {!year.is_active && (
                              <Button
                                size="icon"
                                variant="outline"
                                onClick={() =>
                                  removeEntity(
                                    `/admin/academic-years/${year.id}`,
                                    `tahun ajaran ${year.name}`,
                                  )
                                }
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={departmentDialog} onOpenChange={setDepartmentDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingDepartment ? "Edit Konsentrasi" : "Tambah Konsentrasi"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Kode</Label>
              <Input
                value={departmentForm.code}
                onChange={(event) =>
                  setDepartmentForm({
                    ...departmentForm,
                    code: event.target.value.toUpperCase(),
                  })
                }
              />
            </div>
            <div className="space-y-2">
              <Label>Nama</Label>
              <Input
                value={departmentForm.name}
                onChange={(event) =>
                  setDepartmentForm({
                    ...departmentForm,
                    name: event.target.value,
                  })
                }
              />
            </div>
            <div className="space-y-2">
              <Label>Deskripsi</Label>
              <Textarea
                value={departmentForm.description}
                onChange={(event) =>
                  setDepartmentForm({
                    ...departmentForm,
                    description: event.target.value,
                  })
                }
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDepartmentDialog(false)}
            >
              Batal
            </Button>
            <Button disabled={submitting} onClick={saveDepartment}>
              Simpan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={gradeDialog} onOpenChange={setGradeDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingGrade ? "Edit Tingkat" : "Tambah Tingkat"}
            </DialogTitle>
            <DialogDescription>
              Untuk SMK reguler gunakan X=10, XI=11, XII=12.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Nama</Label>
              <Input
                value={gradeForm.name}
                onChange={(event) =>
                  setGradeForm({
                    ...gradeForm,
                    name: event.target.value.toUpperCase(),
                  })
                }
              />
            </div>
            <div className="space-y-2">
              <Label>Urutan numerik</Label>
              <Input
                type="number"
                value={gradeForm.level}
                onChange={(event) =>
                  setGradeForm({ ...gradeForm, level: event.target.value })
                }
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>Deskripsi</Label>
              <Textarea
                value={gradeForm.description}
                onChange={(event) =>
                  setGradeForm({
                    ...gradeForm,
                    description: event.target.value,
                  })
                }
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setGradeDialog(false)}>
              Batal
            </Button>
            <Button disabled={submitting} onClick={saveGrade}>
              Simpan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={classroomDialog} onOpenChange={setClassroomDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingClassroom ? "Edit Kelas" : "Tambah Kelas"}
            </DialogTitle>
            <DialogDescription>
              Nama kartu disimpan sebagai kode konsentrasi + rombel, misalnya
              TKJT 1.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Konsentrasi</Label>
              <Select
                value={classroomForm.department_id}
                onValueChange={(value) =>
                  setClassroomForm({ ...classroomForm, department_id: value })
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Pilih" />
                </SelectTrigger>
                <SelectContent>
                  {departments.map((department) => (
                    <SelectItem key={department.id} value={department.id}>
                      {department.code} — {department.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Tingkat</Label>
              <Select
                value={classroomForm.grade_level_id}
                onValueChange={(value) =>
                  setClassroomForm({ ...classroomForm, grade_level_id: value })
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Pilih" />
                </SelectTrigger>
                <SelectContent>
                  {grades.map((grade) => (
                    <SelectItem key={grade.id} value={grade.id}>
                      {grade.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Rombel</Label>
              <Input
                value={classroomForm.name}
                onChange={(event) =>
                  setClassroomForm({
                    ...classroomForm,
                    name: event.target.value,
                  })
                }
                placeholder="1"
              />
            </div>
            <div className="space-y-2">
              <Label>Kapasitas</Label>
              <Input
                type="number"
                min={1}
                max={50}
                value={classroomForm.capacity}
                onChange={(event) =>
                  setClassroomForm({
                    ...classroomForm,
                    capacity: event.target.value,
                  })
                }
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>Tahun Ajaran</Label>
              <Select
                value={classroomForm.academic_year_id}
                onValueChange={(value) =>
                  setClassroomForm({
                    ...classroomForm,
                    academic_year_id: value,
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Pilih" />
                </SelectTrigger>
                <SelectContent>
                  {years.map((year) => (
                    <SelectItem key={year.id} value={year.id}>
                      {year.name}
                      {year.is_active ? " (aktif)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setClassroomDialog(false)}>
              Batal
            </Button>
            <Button disabled={submitting} onClick={saveClassroom}>
              Simpan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={yearDialog} onOpenChange={setYearDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingYear ? "Edit Tahun Ajaran" : "Tambah Tahun Ajaran"}
            </DialogTitle>
            <DialogDescription>
              Semester ganjil dan genap dibuat otomatis.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Nama</Label>
              <Input
                value={yearForm.name}
                onChange={(event) =>
                  setYearForm({ ...yearForm, name: event.target.value })
                }
                placeholder="2026/2027"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Mulai</Label>
                <Input
                  type="date"
                  value={yearForm.start_date}
                  onChange={(event) =>
                    setYearForm({ ...yearForm, start_date: event.target.value })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>Selesai</Label>
                <Input
                  type="date"
                  value={yearForm.end_date}
                  onChange={(event) =>
                    setYearForm({ ...yearForm, end_date: event.target.value })
                  }
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setYearDialog(false);
                setEditingYear(null);
              }}
            >
              Batal
            </Button>
            <Button disabled={submitting} onClick={saveYear}>
              {editingYear ? "Perbarui" : "Buat"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={promotionDialog} onOpenChange={setPromotionDialog}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>Naik Kelas Tahun Ajaran</DialogTitle>
            <DialogDescription>
              Proses ini menambah keanggotaan kelas baru dan mengarsipkan kelas
              lama. Enrollment, progres, kuis, tugas, dan nilai kursus lama
              tidak diubah.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Tahun sumber</Label>
              <Select
                value={promotionSource}
                onValueChange={(value) => {
                  setPromotionSource(value);
                  setPromotionPreview(null);
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {years.map((year) => (
                    <SelectItem key={year.id} value={year.id}>
                      {year.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Tahun target</Label>
              <Select
                value={promotionTarget}
                onValueChange={(value) => {
                  setPromotionTarget(value);
                  setPromotionPreview(null);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Pilih target" />
                </SelectTrigger>
                <SelectContent>
                  {years
                    .filter((year) => year.id !== promotionSource)
                    .map((year) => (
                      <SelectItem key={year.id} value={year.id}>
                        {year.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          {promotionPreview && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-4">
                {[
                  ["Aktif", promotionPreview.totals.active_students],
                  ["Naik", promotionPreview.totals.promotable_students],
                  ["Lulus", promotionPreview.totals.graduate_students],
                  [
                    "Belum terpetakan",
                    promotionPreview.totals.unmapped_students,
                  ],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-lg border p-3">
                    <p className="text-xl font-semibold">{value}</p>
                    <p className="text-xs text-muted-foreground">{label}</p>
                  </div>
                ))}
              </div>
              <div className="max-h-72 overflow-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Sumber</TableHead>
                      <TableHead>Target/Aksi</TableHead>
                      <TableHead>Siswa</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {promotionPreview.class_summaries.map((row) => (
                      <TableRow key={row.source_classroom_id}>
                        <TableCell>{row.source_classroom_name}</TableCell>
                        <TableCell>
                          {row.action === "promote"
                            ? row.target_classroom_name
                            : row.action === "graduate"
                              ? "Lulus"
                              : "Target belum tersedia"}
                        </TableCell>
                        <TableCell>{row.student_count}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPromotionDialog(false)}>
              Batal
            </Button>
            <Button
              variant="outline"
              disabled={submitting || !promotionSource || !promotionTarget}
              onClick={previewPromotion}
            >
              Preview
            </Button>
            <Button
              disabled={
                submitting ||
                !promotionPreview ||
                promotionPreview.totals.unmapped_students > 0
              }
              onClick={executePromotion}
            >
              <GraduationCap className="mr-2 h-4 w-4" />
              Jalankan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmActionDialog
        open={Boolean(pendingAction)}
        onOpenChange={(open) => !open && !actionBusy && setPendingAction(null)}
        title={pendingAction?.title || "Konfirmasi tindakan"}
        description={pendingAction?.description || ""}
        confirmLabel={pendingAction?.confirmLabel}
        destructive={pendingAction?.destructive}
        busy={actionBusy}
        onConfirm={runPendingAction}
      />
    </div>
  );
}
