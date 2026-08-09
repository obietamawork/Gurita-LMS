import { Checkbox } from "@/components/ui/checkbox";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Download,
  GraduationCap,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  Upload,
  UserCheck,
  Users,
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
import api from "@/lib/api";
import { useToast } from "@/hooks/useToast";
import { ConfirmActionDialog } from "@/components/ui/confirm-action-dialog";
import { Pagination } from "@/components/ui/pagination";
import { MultiSelectFilter } from "@/components/ui/multi-select-filter";

interface StudentProfile {
  nis: string;
  status?: "active" | "graduated" | "transferred" | "dropped";
  classroom_id?: string | null;
  student_number?: number | null;
  department_code?: string | null;
  classroom_name?: string | null;
  classroom_full_name?: string | null;
  grade_level_name?: string | null;
}

interface ClassroomOption {
  id: string;
  name: string;
  full_name: string;
  students_count: number;
  capacity: number;
}

interface DepartmentOption {
  id: string;
  code: string;
  name: string;
}

interface GradeLevelOption {
  id: string;
  name: string;
}

interface StudentUser {
  id: string;
  name: string;
  email: string;
  status: "active" | "inactive" | "banned";
  student_profile?: StudentProfile | null;
}

interface ImportCredential {
  row: number;
  nis: string;
  name: string;
  email: string;
  classroom: string;
  initial_password: string;
}

interface ImportErrorRow {
  row: number;
  email?: string | null;
  reason: string;
}

interface ImportResult {
  imported: number;
  skipped: number;
  credentials: ImportCredential[];
  errors: ImportErrorRow[];
}

interface ImportPreviewRow {
  row: number;
  sheet: string;
  student_number?: number | null;
  nis: string;
  name: string;
  grade: string;
  classroom: string;
  department: string;
  status: "ready" | "error";
  reason?: string | null;
}

interface ImportPreview {
  ready: number;
  skipped: number;
  rows: ImportPreviewRow[];
  detected?: {
    format?: string;
    delimiter?: string | null;
    row_count?: number;
    privacy?: string;
  };
}

const csvHeaders = [
  "no_absen",
  "nis",
  "nama",
  "tingkat",
  "kelas",
  "konsentrasi_keahlian",
  "email",
];

const emptyStudentForm = {
  name: "",
  email: "",
  nis: "",
  classroom_id: "",
  student_number: "",
};

function escapeCsv(value: unknown) {
  let text = String(value ?? "");
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function downloadCsv(filename: string, rows: unknown[][]) {
  const content = rows.map((row) => row.map(escapeCsv).join(",")).join("\n");
  const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export default function UsersManagementPage() {
  const { toast } = useToast();
  const [students, setStudents] = useState<StudentUser[]>([]);
  const [classrooms, setClassrooms] = useState<ClassroomOption[]>([]);
  const [assignableClassrooms, setAssignableClassrooms] = useState<
    ClassroomOption[]
  >([]);
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [gradeLevels, setGradeLevels] = useState<GradeLevelOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [classroomFilter, setClassroomFilter] = useState<string[]>([]);
  const [departmentFilter, setDepartmentFilter] = useState<string[]>([]);
  const [gradeLevelFilter, setGradeLevelFilter] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const perPage = 20;
  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importPreview, setImportPreview] = useState<ImportPreview | null>(null);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [studentDialog, setStudentDialog] = useState(false);
  const [editingStudent, setEditingStudent] = useState<StudentUser | null>(
    null,
  );
  const [studentForm, setStudentForm] = useState(emptyStudentForm);
  const [savingStudent, setSavingStudent] = useState(false);
  const [pendingAction, setPendingAction] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    destructive?: boolean;
    run: () => Promise<void>;
  } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [studentToReset, setStudentToReset] = useState<StudentUser | null>(
    null,
  );
  const [resetting, setResetting] = useState(false);
  const [resetCredential, setResetCredential] = useState<{
    email: string;
    password: string;
  } | null>(null);

  const loadStudents = async (showLoading = true, targetPage = page) => {
    if (showLoading) setLoading(true);
    try {
      const studentResponse = await api.get("/admin/users", {
        params: {
          role: "student",
          page: targetPage,
          per_page: perPage,
          search: search.trim() || undefined,
          status: statusFilter !== "all" ? statusFilter : undefined,
          classroom_ids:
            classroomFilter.length > 0 ? classroomFilter : undefined,
          department_ids:
            departmentFilter.length > 0 ? departmentFilter : undefined,
          grade_level_ids:
            gradeLevelFilter.length > 0 ? gradeLevelFilter : undefined,
        },
      });
      // sendPaginatedResponse puts items directly in `data` and pagination
      // metadata in a sibling `meta` key — not nested under data.
      const list = Array.isArray(studentResponse.data?.data)
        ? studentResponse.data.data
        : [];
      const meta = studentResponse.data?.meta || {};
      setStudents(list);
      setLastPage(Math.max(1, meta.last_page || 1));
      setTotal(meta.total ?? list.length);
    } catch {
      setStudents([]);
      toast({
        title: "Gagal memuat siswa",
        description: "Data siswa tidak tersedia dari server.",
        variant: "destructive",
      });
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  const loadFilterOptions = async () => {
    try {
      const [classroomResponse, assignableResponse, departmentResponse, gradeResponse] =
        await Promise.all([
          // Filters need every classroom a student could be in, not just
          // ones in the currently-active academic year (a filter's job is
          // to find students, including ones from a prior-year classroom).
          api.get("/admin/classrooms", {
            params: { active_only: false, all_years: true },
          }),
          // The Tambah/Edit Siswa dialog, by contrast, may only assign a
          // student into a classroom of the current active academic year —
          // the backend rejects anything else — so it needs the default,
          // active-year-only list, not the broad one above.
          api.get("/admin/classrooms"),
          api.get("/admin/departments"),
          api.get("/admin/grade-levels"),
        ]);
      setClassrooms(
        Array.isArray(classroomResponse.data?.data)
          ? classroomResponse.data.data
          : [],
      );
      setAssignableClassrooms(
        Array.isArray(assignableResponse.data?.data)
          ? assignableResponse.data.data
          : [],
      );
      setDepartments(
        Array.isArray(departmentResponse.data?.data)
          ? departmentResponse.data.data
          : [],
      );
      setGradeLevels(
        Array.isArray(gradeResponse.data?.data)
          ? gradeResponse.data.data
          : [],
      );
    } catch {
      // Filter chrome degrades gracefully — student list itself doesn't depend on it.
    }
  };

  useEffect(() => {
    loadFilterOptions();
  }, []);

  // Reset to page 1 whenever a filter changes, debounced so typing in the
  // search box doesn't fire a request per keystroke. Skipped on mount — the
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
      loadStudents(true, 1);
    }, 350);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, statusFilter, classroomFilter, departmentFilter, gradeLevelFilter]);

  useEffect(() => {
    loadStudents(true, page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  const filteredStudents = students;

  // Now that the list is paginated, `students` only holds the current page —
  // derive assigned/unassigned counts from the (unpaginated) classroom
  // roster totals instead, so these cards keep reflecting all students.
  const assignedCount = classrooms.reduce(
    (sum, c) => sum + Number(c.students_count || 0),
    0,
  );

  const downloadTemplate = async (format: "xlsx" | "csv") => {
    try {
      const response = await api.get("/admin/users/import-students/template", {
        params: { format },
        responseType: "blob",
      });
      const url = URL.createObjectURL(response.data);
      const link = document.createElement("a");
      link.href = url;
      link.download = `template-import-siswa.${format}`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error: any) {
      toast({
        title: "Template gagal diunduh",
        description: error?.message,
        variant: "destructive",
      });
    }
  };

  const previewImport = async () => {
    if (!importFile) return;
    const formData = new FormData();
    formData.append("file", importFile);
    setPreviewing(true);
    setImportResult(null);
    try {
      const response = await api.post(
        "/admin/users/import-students/preview",
        formData,
        { headers: { "Content-Type": "multipart/form-data" } },
      );
      const data = response.data?.data || {};
      setImportPreview({
        ready: Number(data.ready_count || 0),
        skipped: Number(data.skipped_count || 0),
        rows: Array.isArray(data.preview_rows) ? data.preview_rows : [],
        detected: data.detected,
      });
    } catch (error: any) {
      setImportPreview(null);
      toast({
        title: "File belum dapat dipetakan",
        description:
          error?.getFirstError?.() ||
          error?.message ||
          "Periksa struktur file Excel atau CSV.",
        variant: "destructive",
      });
    } finally {
      setPreviewing(false);
    }
  };

  const submitImport = async () => {
    if (!importFile) return;
    const formData = new FormData();
    formData.append("file", importFile);
    setImporting(true);
    try {
      const response = await api.post(
        "/admin/users/import-students",
        formData,
        {
          headers: { "Content-Type": "multipart/form-data" },
        },
      );
      const data = response.data?.data || {};
      const result: ImportResult = {
        imported: Number(data.imported_count || 0),
        skipped: Number(data.skipped_count || 0),
        credentials: Array.isArray(data.credentials) ? data.credentials : [],
        errors: Array.isArray(data.error_rows) ? data.error_rows : [],
      };
      setImportResult(result);
      setImportPreview(null);
      if (result.credentials.length > 0) {
        downloadCsv(
          `kredensial-siswa-${new Date().toISOString().slice(0, 10)}.csv`,
          [
            ["nis", "nama", "email", "kelas", "password_awal"],
            ...result.credentials.map((item) => [
              item.nis,
              item.name,
              item.email,
              item.classroom,
              item.initial_password,
            ]),
          ],
        );
      }
      await loadStudents(false);
      toast({
        title: "Import selesai",
        description: `${result.imported} siswa masuk, ${result.skipped} baris dilewati. File kredensial otomatis diunduh.`,
      });
    } catch (error: any) {
      toast({
        title: "Import gagal",
        description:
          error?.getFirstError?.() ||
          error?.message ||
          "Periksa pemetaan file Excel atau CSV siswa.",
        variant: "destructive",
      });
    } finally {
      setImporting(false);
    }
  };

  const updateStatus = async (student: StudentUser, status: string) => {
    try {
      await api.patch(`/admin/users/${student.id}/status`, { status });
      setStudents((current) =>
        current.map((item) =>
          item.id === student.id
            ? { ...item, status: status as StudentUser["status"] }
            : item,
        ),
      );
      toast({ title: "Status siswa diperbarui" });
    } catch (error: any) {
      toast({
        title: "Gagal memperbarui status",
        description: error?.message,
        variant: "destructive",
      });
    }
  };

  const openCreateStudent = () => {
    setEditingStudent(null);
    setStudentForm(emptyStudentForm);
    setStudentDialog(true);
  };

  const openEditStudent = (student: StudentUser) => {
    setEditingStudent(student);
    setStudentForm({
      name: student.name,
      email: student.email,
      nis: student.student_profile?.nis || "",
      classroom_id: student.student_profile?.classroom_id || "",
      student_number: String(student.student_profile?.student_number || ""),
    });
    setStudentDialog(true);
  };

  const saveStudent = async () => {
    if (
      !studentForm.name ||
      !studentForm.nis ||
      !studentForm.classroom_id ||
      !studentForm.student_number
    ) {
      toast({
        title: "Data siswa belum lengkap",
        description: "Nama, NIS, kelas, dan nomor absen wajib diisi.",
        variant: "destructive",
      });
      return;
    }
    setSavingStudent(true);
    try {
      const payload = {
        ...studentForm,
        email: studentForm.email || null,
        student_number: Number(studentForm.student_number),
      };
      if (editingStudent) {
        await api.put(`/admin/students/${editingStudent.id}`, payload);
        toast({ title: "Data siswa diperbarui" });
      } else {
        const response = await api.post("/admin/students", payload);
        const credential = response.data?.data;
        if (credential?.initial_password) {
          downloadCsv(`kredensial-${studentForm.nis}.csv`, [
            ["nis", "nama", "email", "password_awal"],
            [
              studentForm.nis,
              studentForm.name,
              credential.email,
              credential.initial_password,
            ],
          ]);
        }
        toast({
          title: "Siswa dibuat",
          description: "File kredensial awal otomatis diunduh.",
        });
      }
      setStudentDialog(false);
      await loadStudents(false);
    } catch (error: any) {
      toast({
        title: "Gagal menyimpan siswa",
        description: error?.getFirstError?.() || error?.message,
        variant: "destructive",
      });
    } finally {
      setSavingStudent(false);
    }
  };

  const resetStudentPassword = async () => {
    if (!studentToReset) return;
    setResetting(true);
    try {
      const response = await api.post(
        `/admin/users/${studentToReset.id}/reset-password`,
      );
      const data = response.data?.data;
      const nextCredential = {
        email: data?.email || studentToReset.email,
        password: data?.new_password || "",
      };
      setStudentToReset(null);
      setResetCredential(nextCredential);
      if (nextCredential.password) {
        downloadCsv(`password-baru-${nextCredential.email}.csv`, [
          ["email", "password_baru"],
          [nextCredential.email, nextCredential.password],
        ]);
      }
      toast({
        title: "Password direset",
        description: "Sesi login siswa saat ini otomatis berakhir.",
      });
    } catch (error: any) {
      toast({
        title: "Gagal mereset password",
        description: error?.getFirstError?.() || error?.message,
        variant: "destructive",
      });
    } finally {
      setResetting(false);
    }
  };

  const requestStudentAction = (
    student: StudentUser,
    action: "graduate" | "delete",
  ) => {
    const isGraduate = action === "graduate";
    setPendingAction({
      title: isGraduate
        ? `Tandai ${student.name} lulus?`
        : `Arsipkan ${student.name}?`,
      description: isGraduate
        ? "Akun siswa dinonaktifkan, sedangkan histori kelas, kursus, progres, dan nilai tetap disimpan."
        : "Siswa hilang dari daftar aktif tanpa menghapus histori pembelajaran yang sudah tercatat.",
      confirmLabel: isGraduate ? "Tandai Lulus" : "Arsipkan Siswa",
      destructive: !isGraduate,
      run: async () => {
        if (isGraduate) {
          await api.post(`/admin/students/${student.id}/graduate`);
        } else {
          await api.delete(`/admin/students/${student.id}`);
        }
        await loadStudents(false);
        toast({
          title: isGraduate ? "Siswa ditandai lulus" : "Siswa diarsipkan",
        });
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

  const visibleIds = useMemo(
    () => filteredStudents.map((student) => student.id),
    [filteredStudents],
  );

  useEffect(() => {
    setSelectedIds((current) => current.filter((id) => visibleIds.includes(id)));
  }, [visibleIds]);

  const allVisibleSelected =
    visibleIds.length > 0 &&
    visibleIds.every((id) => selectedIds.includes(id));

  const toggleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(visibleIds);
    } else {
      setSelectedIds([]);
    }
  };

  const toggleSelectOne = (studentId: string, checked: boolean) => {
    setSelectedIds((current) => {
      if (checked) {
        if (current.includes(studentId)) return current;
        return [...current, studentId];
      }
      return current.filter((id) => id !== studentId);
    });
  };

  const bulkUpdateStatus = async (status: StudentUser["status"]) => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      const response = await api.post("/admin/users/bulk-status", {
        user_ids: selectedIds,
        status,
      });
      const summary = response.data?.data ?? {};
      const updatedCount = Number(summary.updated_count ?? selectedIds.length);
      const skippedSelf = Number(summary.skipped_self_count ?? 0);
      setStudents((current) =>
        current.map((student) =>
          selectedIds.includes(student.id)
            ? { ...student, status }
            : student,
        ),
      );
      toast({
        title: `Status siswa diperbarui`,
        description: `${updatedCount} siswa diubah menjadi ${status}${
          skippedSelf ? `, ${skippedSelf} akun sendiri dilewati` : ""
        }.`,
      });
    } catch (error: any) {
      toast({
        title: "Gagal memperbarui status",
        description:
          error?.response?.data?.message ||
          error?.getFirstError?.() ||
          error?.message,
        variant: "destructive",
      });
    } finally {
      setBulkBusy(false);
    }
  };

  const bulkArchive = async () => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      // Archive delegates to the existing per-student archive endpoint.
      const results = await Promise.allSettled(
        selectedIds.map((id) => api.delete(`/admin/students/${id}`)),
      );
      const succeeded = results.filter(
        (res) => res.status === "fulfilled",
      ).length;
      const failed = results.length - succeeded;
      await loadStudents(false);
      toast({
        title: "Arsip massal selesai",
        description: `${succeeded} siswa diarsipkan${
          failed ? `, ${failed} gagal` : ""
        }.`,
      });
    } catch (error: any) {
      toast({
        title: "Gagal mengarsipkan siswa",
        description: error?.message,
        variant: "destructive",
      });
    } finally {
      setBulkBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Kelola Siswa</h1>
          <p className="text-muted-foreground">
            NIS, nomor absen, tingkat, konsentrasi, dan kelas dikelola sebagai
            satu data akademik.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={openCreateStudent}>
            <Plus className="mr-2 h-4 w-4" />
            Tambah Siswa
          </Button>
          <Button variant="outline" onClick={() => downloadTemplate("xlsx")}>
            <Download className="mr-2 h-4 w-4" />
            Template Excel
          </Button>
          <Button variant="outline" onClick={() => downloadTemplate("csv")}>
            <Download className="mr-2 h-4 w-4" />
            Template CSV
          </Button>
          <Button
            onClick={() => {
              setImportOpen(true);
              setImportResult(null);
              setImportPreview(null);
            }}
          >
            <Upload className="mr-2 h-4 w-4" />
            Import Siswa
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center gap-3 p-5">
            <Users className="h-8 w-8 text-primary" />
            <div>
              <p className="text-2xl font-semibold">{total}</p>
              <p className="text-sm text-muted-foreground">Total siswa</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-5">
            <GraduationCap className="h-8 w-8 text-emerald-600" />
            <div>
              <p className="text-2xl font-semibold">{assignedCount}</p>
              <p className="text-sm text-muted-foreground">
                Sudah memiliki kelas
              </p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-5">
            <AlertTriangle className="h-8 w-8 text-amber-600" />
            <div>
              <p className="text-2xl font-semibold">
                {Math.max(0, total - assignedCount)}
              </p>
              <p className="text-sm text-muted-foreground">Belum ditempatkan</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Direktori Siswa</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari nama, NIS, nomor absen, atau kelas..."
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full sm:w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua status</SelectItem>
                <SelectItem value="active">Aktif</SelectItem>
                <SelectItem value="inactive">Nonaktif</SelectItem>
                <SelectItem value="banned">Diblokir</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-wrap gap-2">
            <MultiSelectFilter
              label="Kelas"
              options={classrooms.map((c) => ({
                value: c.id,
                label: c.full_name || c.name,
              }))}
              selected={classroomFilter}
              onChange={setClassroomFilter}
            />
            <MultiSelectFilter
              label="Tingkat"
              options={gradeLevels.map((g) => ({ value: g.id, label: g.name }))}
              selected={gradeLevelFilter}
              onChange={setGradeLevelFilter}
            />
            <MultiSelectFilter
              label="Konsentrasi Keahlian"
              options={departments.map((d) => ({
                value: d.id,
                label: d.name,
              }))}
              selected={departmentFilter}
              onChange={setDepartmentFilter}
            />
          </div>

          {selectedIds.length > 0 ? (
            <div className="flex flex-col gap-2 rounded-lg border bg-muted/30 p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-sm">
                <strong>{selectedIds.length}</strong> siswa dipilih.
                <Button
                  variant="link"
                  size="sm"
                  className="px-1"
                  onClick={() => setSelectedIds([])}
                >
                  Bersihkan pilihan
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={bulkBusy}
                  onClick={() => bulkUpdateStatus("active")}
                >
                  {bulkBusy ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <UserCheck className="mr-2 h-4 w-4" />
                  )}
                  Aktifkan
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={bulkBusy}
                  onClick={() => bulkUpdateStatus("inactive")}
                >
                  Nonaktifkan
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={bulkBusy}
                  onClick={() => bulkUpdateStatus("banned")}
                >
                  <ShieldAlert className="mr-2 h-4 w-4" />
                  Blokir
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={bulkBusy}
                  onClick={bulkArchive}
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Arsipkan
                </Button>
              </div>
            </div>
          ) : null}

          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <Checkbox
                      aria-label="Pilih semua baris terlihat"
                      checked={allVisibleSelected}
                      onCheckedChange={(value) =>
                        toggleSelectAll(Boolean(value))
                      }
                    />
                  </TableHead>
                  <TableHead>No. Absen</TableHead>
                  <TableHead>NIS</TableHead>
                  <TableHead>Nama</TableHead>
                  <TableHead>Kelas</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={8} className="py-10 text-center">
                      <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                    </TableCell>
                  </TableRow>
                ) : filteredStudents.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={8}
                      className="py-10 text-center text-muted-foreground"
                    >
                      Belum ada siswa sesuai filter.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredStudents.map((student) => (
                    <TableRow key={student.id}>
                      <TableCell>
                        <Checkbox
                          aria-label={`Pilih ${student.name}`}
                          checked={selectedIds.includes(student.id)}
                          onCheckedChange={(value) =>
                            toggleSelectOne(student.id, Boolean(value))
                          }
                        />
                      </TableCell>
                      <TableCell className="text-center tabular-nums">
                        {student.student_profile?.student_number ?? "-"}
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {student.student_profile?.nis || "-"}
                      </TableCell>
                      <TableCell className="font-medium">
                        {student.name}
                      </TableCell>
                      <TableCell>
                        {student.student_profile?.classroom_name ||
                          "Belum ditempatkan"}
                      </TableCell>
                      <TableCell>{student.email}</TableCell>
                      <TableCell>
                        {student.student_profile?.status === "graduated" ? (
                          <Badge variant="secondary">Lulus</Badge>
                        ) : (
                          <Select
                            value={student.status}
                            onValueChange={(value) =>
                              updateStatus(student, value)
                            }
                          >
                            <SelectTrigger className="h-8 w-32">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="active">Aktif</SelectItem>
                              <SelectItem value="inactive">Nonaktif</SelectItem>
                              <SelectItem value="banned">Diblokir</SelectItem>
                            </SelectContent>
                          </Select>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button
                            size="icon"
                            variant="outline"
                            title="Edit siswa"
                            onClick={() => openEditStudent(student)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="outline"
                            title="Reset password"
                            onClick={() => setStudentToReset(student)}
                          >
                            <KeyRound className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="outline"
                            title="Tandai lulus"
                            disabled={
                              student.student_profile?.status === "graduated"
                            }
                            onClick={() =>
                              requestStudentAction(student, "graduate")
                            }
                          >
                            <UserCheck className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="outline"
                            title="Arsipkan siswa"
                            onClick={() =>
                              requestStudentAction(student, "delete")
                            }
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          <Pagination
            page={page}
            lastPage={lastPage}
            total={total}
            perPage={perPage}
            onPageChange={setPage}
            disabled={loading}
          />
        </CardContent>
      </Card>

      <Dialog open={studentDialog} onOpenChange={setStudentDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingStudent ? "Edit Siswa" : "Tambah Siswa"}
            </DialogTitle>
            <DialogDescription>
              Kelas menentukan tingkat dan konsentrasi keahlian secara otomatis.
              Password siswa baru diunduh sebagai CSV satu kali.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label>Nama</Label>
              <Input
                value={studentForm.name}
                onChange={(event) =>
                  setStudentForm({ ...studentForm, name: event.target.value })
                }
              />
            </div>
            <div className="space-y-2">
              <Label>NIS</Label>
              <Input
                value={studentForm.nis}
                onChange={(event) =>
                  setStudentForm({ ...studentForm, nis: event.target.value })
                }
              />
            </div>
            <div className="space-y-2">
              <Label>No. Absen</Label>
              <Input
                type="number"
                min={1}
                max={99}
                value={studentForm.student_number}
                onChange={(event) =>
                  setStudentForm({
                    ...studentForm,
                    student_number: event.target.value,
                  })
                }
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>Email {editingStudent ? "" : "(opsional)"}</Label>
              <Input
                type="email"
                value={studentForm.email}
                onChange={(event) =>
                  setStudentForm({ ...studentForm, email: event.target.value })
                }
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>Kelas</Label>
              <Select
                value={studentForm.classroom_id}
                onValueChange={(classroomId) =>
                  setStudentForm({
                    ...studentForm,
                    classroom_id: classroomId,
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Pilih kelas aktif" />
                </SelectTrigger>
                <SelectContent>
                  {assignableClassrooms.map((classroom) => (
                    <SelectItem key={classroom.id} value={classroom.id}>
                      {classroom.full_name} ({classroom.students_count}/
                      {classroom.capacity})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setStudentDialog(false)}>
              Batal
            </Button>
            <Button disabled={savingStudent} onClick={saveStudent}>
              {savingStudent && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              {editingStudent ? "Perbarui" : "Buat Siswa"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Import Cerdas Siswa</DialogTitle>
            <DialogDescription>
              Mendukung Excel (.xlsx/.xls), CSV koma, dan CSV titik koma. Sistem
              mendeteksi header serta kelas dari format daftar hadir sekolah,
              kemudian menampilkan preview sebelum menyimpan.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="rounded-lg border bg-muted/20 p-3 text-sm">
              Format normal: <code>{csvHeaders.join(", ")}</code>. Tingkat dan
              konsentrasi juga dapat dibaca otomatis dari kelas seperti
              <code className="ml-1">XI TKJT 1</code>.
            </div>
            <div className="space-y-2">
              <Label htmlFor="student-import-file">File Excel atau CSV</Label>
              <Input
                id="student-import-file"
                type="file"
                accept=".xlsx,.xls,.csv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
                onChange={(event) => {
                  setImportFile(event.target.files?.[0] || null);
                  setImportPreview(null);
                  setImportResult(null);
                }}
              />
              <p className="text-xs text-muted-foreground">
                Pemetaan berlangsung lokal di server LMS; NIS dan nama siswa
                tidak dikirim ke penyedia AI eksternal.
              </p>
            </div>
            {importPreview && (
              <div className="space-y-3 rounded-lg border p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge>{importPreview.ready} siap diimport</Badge>
                  <Badge variant="outline">
                    {importPreview.skipped} perlu diperbaiki
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    Format {importPreview.detected?.format || "terdeteksi"}
                    {importPreview.detected?.delimiter
                      ? ` · pemisah ${importPreview.detected.delimiter === ";" ? "titik koma" : importPreview.detected.delimiter}`
                      : ""}
                  </span>
                </div>
                <div className="max-h-64 overflow-auto rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Baris</TableHead>
                        <TableHead>NIS / Nama</TableHead>
                        <TableHead>Kelas</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {importPreview.rows.map((row) => (
                        <TableRow key={`${row.sheet}-${row.row}-${row.nis}`}>
                          <TableCell className="whitespace-nowrap text-xs">
                            {row.sheet}!{row.row}
                          </TableCell>
                          <TableCell>
                            <p className="font-mono text-xs">{row.nis}</p>
                            <p className="text-sm">{row.name}</p>
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            {row.classroom}
                          </TableCell>
                          <TableCell>
                            {row.status === "ready" ? (
                              <Badge>Siap</Badge>
                            ) : (
                              <p className="max-w-72 text-xs text-destructive">
                                {row.reason}
                              </p>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                {Number(importPreview.detected?.row_count || 0) > 100 && (
                  <p className="text-xs text-muted-foreground">
                    Preview dibatasi 100 baris; seluruh baris tetap divalidasi.
                  </p>
                )}
              </div>
            )}
            {importResult && (
              <div className="space-y-3 rounded-lg border p-4">
                <div className="flex flex-wrap gap-2">
                  <Badge>{importResult.imported} berhasil</Badge>
                  <Badge variant="outline">
                    {importResult.skipped} dilewati
                  </Badge>
                </div>
                {importResult.credentials.length > 0 && (
                  <div>
                    <p className="text-sm font-medium">
                      Kredensial awal hanya tersedia sekarang.
                    </p>
                    <Button
                      className="mt-2"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        downloadCsv("kredensial-awal-siswa.csv", [
                          ["nis", "nama", "email", "kelas", "password_awal"],
                          ...importResult.credentials.map((item) => [
                            item.nis,
                            item.name,
                            item.email,
                            item.classroom,
                            item.initial_password,
                          ]),
                        ])
                      }
                    >
                      <Download className="mr-2 h-4 w-4" />
                      Unduh Kredensial
                    </Button>
                  </div>
                )}
                {importResult.errors.length > 0 && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      downloadCsv("error-import-siswa.csv", [
                        ["baris", "email", "alasan"],
                        ...importResult.errors.map((item) => [
                          item.row,
                          item.email || "",
                          item.reason,
                        ]),
                      ])
                    }
                  >
                    <Download className="mr-2 h-4 w-4" />
                    Unduh Baris Gagal
                  </Button>
                )}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setImportOpen(false)}>
              Tutup
            </Button>
            <Button
              variant="outline"
              disabled={!importFile || previewing || importing}
              onClick={previewImport}
            >
              {previewing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Analisis & Preview
            </Button>
            <Button
              disabled={
                !importFile ||
                !importPreview ||
                importPreview.ready === 0 ||
                importing
              }
              onClick={submitImport}
            >
              {importing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Import {importPreview?.ready || 0} Siswa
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

      <ConfirmActionDialog
        open={Boolean(studentToReset)}
        onOpenChange={(open) => !open && !resetting && setStudentToReset(null)}
        title={`Reset password ${studentToReset?.name || "siswa"}?`}
        description="Password lama langsung tidak berlaku dan sesi login siswa saat ini otomatis berakhir. Password baru hanya ditampilkan satu kali setelah ini."
        confirmLabel="Reset Password"
        destructive
        busy={resetting}
        onConfirm={resetStudentPassword}
      />

      <Dialog
        open={Boolean(resetCredential)}
        onOpenChange={(open) => !open && setResetCredential(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Password baru dibuat</DialogTitle>
            <DialogDescription>
              Password ini hanya ditampilkan satu kali. File CSV sudah
              otomatis diunduh.
            </DialogDescription>
          </DialogHeader>
          {resetCredential && (
            <code className="block rounded border bg-muted p-3 text-sm">
              {resetCredential.email}
              <br />
              {resetCredential.password}
            </code>
          )}
          <DialogFooter>
            <Button onClick={() => setResetCredential(null)}>Selesai</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
