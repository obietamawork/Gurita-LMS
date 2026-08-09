import { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Copy,
  Download,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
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
import { Textarea } from "@/components/ui/textarea";
import api from "@/lib/api";
import { useToast } from "@/hooks/useToast";
import { ConfirmActionDialog } from "@/components/ui/confirm-action-dialog";

interface Teacher {
  id: string;
  name: string;
  email: string;
  status: "active" | "inactive";
  subjects: string[];
}

interface TeacherImportPreviewRow {
  row: number;
  name: string;
  email: string;
  subjects: string[];
  department?: string | null;
  status: "ready" | "error" | "imported";
  reason?: string | null;
}

interface TeacherImportCredential {
  row: number;
  name: string;
  email: string;
  initial_password: string;
}

interface TeacherImportErrorRow {
  row: number;
  email?: string | null;
  reason: string;
}

interface TeacherImportPreview {
  ready: number;
  skipped: number;
  rows: TeacherImportPreviewRow[];
  detected?: unknown;
}

interface TeacherImportResult {
  imported: number;
  skipped: number;
  credentials: TeacherImportCredential[];
  errors: TeacherImportErrorRow[];
}

function downloadCsv(filename: string, rows: unknown[][]) {
  const content = rows
    .map((row) =>
      row
        .map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`)
        .join(","),
    )
    .join("\n");
  const url = URL.createObjectURL(
    new Blob([content], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

const emptyForm = { name: "", email: "", subjects: "", status: "active" };

export default function TeachersManagementPage() {
  const { toast } = useToast();
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Teacher | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [initialCredential, setInitialCredential] = useState<{
    email: string;
    password: string;
  } | null>(null);
  const [teacherToDelete, setTeacherToDelete] = useState<Teacher | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [teacherToReset, setTeacherToReset] = useState<Teacher | null>(null);
  const [resetting, setResetting] = useState(false);
  const [resetCredential, setResetCredential] = useState<{
    email: string;
    password: string;
  } | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importPreview, setImportPreview] =
    useState<TeacherImportPreview | null>(null);
  const [importResult, setImportResult] =
    useState<TeacherImportResult | null>(null);

  const loadTeachers = async (showLoading = true) => {
    if (showLoading) setLoading(true);
    try {
      const response = await api.get("/admin/teachers");
      setTeachers(Array.isArray(response.data?.data) ? response.data.data : []);
    } catch {
      setTeachers([]);
      toast({ title: "Gagal memuat guru", variant: "destructive" });
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  useEffect(() => {
    loadTeachers();
  }, []);

  const visibleTeachers = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return teachers;
    return teachers.filter((teacher) =>
      [teacher.name, teacher.email, ...teacher.subjects]
        .join(" ")
        .toLowerCase()
        .includes(query),
    );
  }, [search, teachers]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setInitialCredential(null);
    setDialogOpen(true);
  };

  const openEdit = (teacher: Teacher) => {
    setEditing(teacher);
    setForm({
      name: teacher.name,
      email: teacher.email,
      subjects: teacher.subjects.join(", "),
      status: teacher.status,
    });
    setInitialCredential(null);
    setDialogOpen(true);
  };

  const saveTeacher = async () => {
    const subjects = form.subjects
      .split(",")
      .map((subject) => subject.trim())
      .filter(Boolean);
    if (!form.name || !form.email || subjects.length === 0) {
      toast({
        title: "Data belum lengkap",
        description:
          "Nama, email, dan minimal satu mata pelajaran wajib diisi.",
        variant: "destructive",
      });
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await api.put(`/admin/teachers/${editing.id}`, {
          name: form.name,
          email: form.email,
          subjects,
          status: form.status,
        });
        setDialogOpen(false);
        toast({ title: "Data guru diperbarui" });
      } else {
        const response = await api.post("/admin/teachers", {
          name: form.name,
          email: form.email,
          subjects,
        });
        setInitialCredential({
          email: response.data?.data?.teacher?.email || form.email,
          password: response.data?.data?.initial_password || "",
        });
        toast({ title: "Guru berhasil dibuat" });
      }
      await loadTeachers(false);
    } catch (error: any) {
      toast({
        title: "Gagal menyimpan guru",
        description: error?.message,
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const downloadCredential = () => {
    if (!initialCredential) return;
    const content = `email,password_awal\n"${initialCredential.email}","${initialCredential.password}"\n`;
    const url = URL.createObjectURL(
      new Blob([content], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `kredensial-guru-${initialCredential.email}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const deleteTeacher = async () => {
    if (!teacherToDelete) return;
    setDeleting(true);
    try {
      await api.delete(`/admin/teachers/${teacherToDelete.id}`);
      setTeacherToDelete(null);
      await loadTeachers(false);
      toast({ title: "Guru diarsipkan; kursus dan nilai tetap tersimpan" });
    } catch (error: any) {
      toast({
        title: "Gagal mengarsipkan guru",
        description: error?.message,
        variant: "destructive",
      });
    } finally {
      setDeleting(false);
    }
  };

  const resetTeacherPassword = async () => {
    if (!teacherToReset) return;
    setResetting(true);
    try {
      const response = await api.post(
        `/admin/users/${teacherToReset.id}/reset-password`,
      );
      const data = response.data?.data;
      const nextCredential = {
        email: data?.email || teacherToReset.email,
        password: data?.new_password || "",
      };
      setTeacherToReset(null);
      setResetCredential(nextCredential);
      toast({
        title: "Password direset",
        description: "Sesi login guru saat ini otomatis berakhir.",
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

  const downloadResetCredential = () => {
    if (!resetCredential) return;
    const content = `email,password_baru\n"${resetCredential.email}","${resetCredential.password}"\n`;
    const url = URL.createObjectURL(
      new Blob([content], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = `password-baru-${resetCredential.email}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const downloadImportTemplate = async (format: "xlsx" | "csv") => {
    try {
      const response = await api.get(
        "/admin/teachers/import-teachers/template",
        { params: { format }, responseType: "blob" },
      );
      const url = URL.createObjectURL(response.data);
      const link = document.createElement("a");
      link.href = url;
      link.download = `template-import-guru.${format}`;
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

  const previewTeacherImport = async () => {
    if (!importFile) return;
    const formData = new FormData();
    formData.append("file", importFile);
    setPreviewing(true);
    setImportResult(null);
    try {
      const response = await api.post(
        "/admin/teachers/import-teachers/preview",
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

  const submitTeacherImport = async () => {
    if (!importFile) return;
    const formData = new FormData();
    formData.append("file", importFile);
    setImporting(true);
    try {
      const response = await api.post(
        "/admin/teachers/import-teachers",
        formData,
        { headers: { "Content-Type": "multipart/form-data" } },
      );
      const data = response.data?.data || {};
      const result: TeacherImportResult = {
        imported: Number(data.imported_count || 0),
        skipped: Number(data.skipped_count || 0),
        credentials: Array.isArray(data.credentials) ? data.credentials : [],
        errors: Array.isArray(data.error_rows) ? data.error_rows : [],
      };
      setImportResult(result);
      setImportPreview(null);
      if (result.credentials.length > 0) {
        downloadCsv(
          `kredensial-guru-${new Date().toISOString().slice(0, 10)}.csv`,
          [
            ["nama", "email", "password_awal"],
            ...result.credentials.map((item) => [
              item.name,
              item.email,
              item.initial_password,
            ]),
          ],
        );
      }
      await loadTeachers(false);
      toast({
        title: "Import selesai",
        description: `${result.imported} guru masuk, ${result.skipped} baris dilewati. File kredensial otomatis diunduh.`,
      });
    } catch (error: any) {
      toast({
        title: "Import gagal",
        description:
          error?.getFirstError?.() ||
          error?.message ||
          "Periksa pemetaan file Excel atau CSV guru.",
        variant: "destructive",
      });
    } finally {
      setImporting(false);
    }
  };

  const closeImportDialog = () => {
    setImportOpen(false);
    setImportFile(null);
    setImportPreview(null);
    setImportResult(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Kelola Guru</h1>
          <p className="text-muted-foreground">
            Direktori guru dan mata pelajaran yang diampu.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setImportOpen(true)}>
            <Upload className="mr-2 h-4 w-4" />
            Import Guru
          </Button>
          <Button onClick={openCreate}>
            <Plus className="mr-2 h-4 w-4" />
            Tambah Guru
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardContent className="flex items-center gap-3 p-5">
            <Users className="h-8 w-8 text-primary" />
            <div>
              <p className="text-2xl font-semibold">{teachers.length}</p>
              <p className="text-sm text-muted-foreground">Total guru</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-5">
            <BookOpen className="h-8 w-8 text-emerald-600" />
            <div>
              <p className="text-2xl font-semibold">
                {new Set(teachers.flatMap((teacher) => teacher.subjects)).size}
              </p>
              <p className="text-sm text-muted-foreground">
                Mata pelajaran terdaftar
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Direktori Guru</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="relative max-w-xl">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari nama, email, atau mata pelajaran..."
            />
          </div>
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nama</TableHead>
                  <TableHead>Mata Pelajaran</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-10 text-center">
                      <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                    </TableCell>
                  </TableRow>
                ) : visibleTeachers.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={5}
                      className="py-10 text-center text-muted-foreground"
                    >
                      Belum ada guru.
                    </TableCell>
                  </TableRow>
                ) : (
                  visibleTeachers.map((teacher) => (
                    <TableRow key={teacher.id}>
                      <TableCell className="font-medium">
                        {teacher.name}
                      </TableCell>
                      <TableCell>
                        <div className="flex max-w-lg flex-wrap gap-1">
                          {teacher.subjects.map((subject) => (
                            <Badge key={subject} variant="outline">
                              {subject}
                            </Badge>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell>{teacher.email}</TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            teacher.status === "active"
                              ? "default"
                              : "secondary"
                          }
                        >
                          {teacher.status === "active" ? "Aktif" : "Nonaktif"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openEdit(teacher)}
                          >
                            <Pencil className="mr-2 h-4 w-4" />
                            Edit
                          </Button>
                          <Button
                            size="icon"
                            variant="outline"
                            title="Reset password"
                            onClick={() => setTeacherToReset(teacher)}
                          >
                            <KeyRound className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="outline"
                            title="Arsipkan guru"
                            onClick={() => setTeacherToDelete(teacher)}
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
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Guru" : "Tambah Guru"}</DialogTitle>
            <DialogDescription>
              Mata pelajaran dapat lebih dari satu, pisahkan dengan koma.
            </DialogDescription>
          </DialogHeader>
          {initialCredential ? (
            <div className="space-y-4 rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
              <p className="font-medium">Simpan kredensial ini sekarang</p>
              <p className="text-sm">
                Password hanya ditampilkan satu kali dan guru wajib
                menggantinya.
              </p>
              <code className="block rounded bg-background p-3 text-sm">
                {initialCredential.email}
                <br />
                {initialCredential.password}
              </code>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  navigator.clipboard.writeText(
                    `${initialCredential.email}\n${initialCredential.password}`,
                  )
                }
              >
                <Copy className="mr-2 h-4 w-4" />
                Salin
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={downloadCredential}
              >
                <Download className="mr-2 h-4 w-4" />
                Unduh CSV
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Nama</Label>
                <Input
                  value={form.name}
                  onChange={(event) =>
                    setForm({ ...form, name: event.target.value })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>Email</Label>
                <Input
                  type="email"
                  value={form.email}
                  onChange={(event) =>
                    setForm({ ...form, email: event.target.value })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>Mata Pelajaran</Label>
                <Textarea
                  value={form.subjects}
                  onChange={(event) =>
                    setForm({ ...form, subjects: event.target.value })
                  }
                  placeholder="Matematika, Informatika"
                />
              </div>
              {editing && (
                <div className="space-y-2">
                  <Label>Status</Label>
                  <Select
                    value={form.status}
                    onValueChange={(status) => setForm({ ...form, status })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">Aktif</SelectItem>
                      <SelectItem value="inactive">Nonaktif</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              {initialCredential ? "Selesai" : "Batal"}
            </Button>
            {!initialCredential && (
              <Button disabled={saving} onClick={saveTeacher}>
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editing ? "Simpan" : "Buat Guru"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={importOpen} onOpenChange={(open) => !open && closeImportDialog()}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Import Guru</DialogTitle>
            <DialogDescription>
              Unggah file Excel/CSV berisi nama, email, dan mata pelajaran
              guru. Pratinjau ditampilkan sebelum data disimpan.
            </DialogDescription>
          </DialogHeader>

          {importResult ? (
            <div className="space-y-4">
              <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-4 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-100">
                <p className="font-medium">
                  {importResult.imported} guru berhasil diimpor,{" "}
                  {importResult.skipped} baris dilewati.
                </p>
                <p className="text-sm mt-1">
                  File kredensial (email + password awal) sudah otomatis
                  diunduh. Distribusikan secara privat.
                </p>
              </div>
              {importResult.errors.length > 0 && (
                <div className="space-y-1">
                  <p className="text-sm font-medium">Baris dilewati:</p>
                  <div className="max-h-40 overflow-y-auto rounded-md border text-xs">
                    {importResult.errors.map((err, i) => (
                      <div key={i} className="border-b px-3 py-1.5 last:border-b-0">
                        Baris {err.row} ({err.email || "-"}): {err.reason}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => downloadImportTemplate("xlsx")}
                >
                  <Download className="mr-2 h-4 w-4" />
                  Template Excel
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => downloadImportTemplate("csv")}
                >
                  <Download className="mr-2 h-4 w-4" />
                  Template CSV
                </Button>
              </div>

              <div className="space-y-2">
                <Label>File Excel/CSV</Label>
                <Input
                  type="file"
                  accept=".xlsx,.xls,.csv,.txt"
                  onChange={(event) => {
                    setImportFile(event.target.files?.[0] || null);
                    setImportPreview(null);
                  }}
                />
              </div>

              {importPreview && (
                <div className="space-y-2">
                  <p className="text-sm">
                    <strong>{importPreview.ready}</strong> baris siap,{" "}
                    <strong>{importPreview.skipped}</strong> baris bermasalah.
                  </p>
                  <div className="max-h-56 overflow-y-auto rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Baris</TableHead>
                          <TableHead>Nama</TableHead>
                          <TableHead>Email</TableHead>
                          <TableHead>Mapel</TableHead>
                          <TableHead>Status</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {importPreview.rows.map((row) => (
                          <TableRow key={row.row}>
                            <TableCell>{row.row}</TableCell>
                            <TableCell>{row.name}</TableCell>
                            <TableCell>{row.email}</TableCell>
                            <TableCell>{row.subjects.join(", ")}</TableCell>
                            <TableCell>
                              {row.status === "error" ? (
                                <Badge variant="destructive" title={row.reason || ""}>
                                  Error
                                </Badge>
                              ) : (
                                <Badge>Siap</Badge>
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={closeImportDialog}>
              {importResult ? "Selesai" : "Batal"}
            </Button>
            {!importResult && (
              <>
                <Button
                  variant="outline"
                  disabled={!importFile || previewing}
                  onClick={previewTeacherImport}
                >
                  {previewing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Pratinjau
                </Button>
                <Button
                  disabled={!importFile || !importPreview || importing}
                  onClick={submitTeacherImport}
                >
                  {importing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Import Sekarang
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmActionDialog
        open={Boolean(teacherToDelete)}
        onOpenChange={(open) => !open && !deleting && setTeacherToDelete(null)}
        title={`Arsipkan ${teacherToDelete?.name || "guru"}?`}
        description="Guru akan hilang dari direktori aktif. Kursus, submission, nilai, dan audit trail tetap disimpan."
        confirmLabel="Arsipkan Guru"
        destructive
        busy={deleting}
        onConfirm={deleteTeacher}
      />

      <ConfirmActionDialog
        open={Boolean(teacherToReset)}
        onOpenChange={(open) => !open && !resetting && setTeacherToReset(null)}
        title={`Reset password ${teacherToReset?.name || "guru"}?`}
        description="Password lama langsung tidak berlaku dan sesi login guru saat ini otomatis berakhir. Password baru hanya ditampilkan satu kali setelah ini."
        confirmLabel="Reset Password"
        destructive
        busy={resetting}
        onConfirm={resetTeacherPassword}
      />

      <Dialog
        open={Boolean(resetCredential)}
        onOpenChange={(open) => !open && setResetCredential(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Password baru dibuat</DialogTitle>
            <DialogDescription>
              Password ini hanya ditampilkan satu kali.
            </DialogDescription>
          </DialogHeader>
          {resetCredential && (
            <div className="space-y-4 rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
              <code className="block rounded bg-background p-3 text-sm">
                {resetCredential.email}
                <br />
                {resetCredential.password}
              </code>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    navigator.clipboard.writeText(
                      `${resetCredential.email}\n${resetCredential.password}`,
                    )
                  }
                >
                  <Copy className="mr-2 h-4 w-4" />
                  Salin
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={downloadResetCredential}
                >
                  <Download className="mr-2 h-4 w-4" />
                  Unduh CSV
                </Button>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button onClick={() => setResetCredential(null)}>Selesai</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
