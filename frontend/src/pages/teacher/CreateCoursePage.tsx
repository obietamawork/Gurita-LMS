import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ArrowLeft,
  Save,
  Plus,
  Trash2,
  GripVertical,
  Loader2,
} from "lucide-react";
import { useToast } from "@/hooks/useToast";
import api from "@/lib/api";

interface Module {
  id: string;
  title: string;
  order: number;
}

interface Department {
  id: string;
  name: string;
  code: string;
}

interface GradeLevel {
  id: string;
  name: string;
  level: number;
}

interface Classroom {
  id: string;
  name: string;
  department_id: string;
  grade_level_id: string;
}

interface Category {
  id: string;
  name: string;
}

export default function CreateCoursePage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [loadingData, setLoadingData] = useState(true);

  // SMK Structure Data
  const [departments, setDepartments] = useState<Department[]>([]);
  const [gradeLevels, setGradeLevels] = useState<GradeLevel[]>([]);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [filteredClassrooms, setFilteredClassrooms] = useState<Classroom[]>([]);

  const [formData, setFormData] = useState({
    title: "",
    description: "",
    category_id: "",
    department_id: "",
    grade_level_id: "",
  });
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);
  const [selectedClassrooms, setSelectedClassrooms] = useState<string[]>([]);
  const [modules, setModules] = useState<Module[]>([]);

  // Load SMK structure data
  useEffect(() => {
    const loadData = async () => {
      try {
        const [deptRes, gradeRes, classRes, categoryRes] = await Promise.all([
          api.get("/teacher/departments"),
          api.get("/teacher/grade-levels"),
          api.get("/teacher/classrooms"),
          api.get("/categories"),
        ]);

        setDepartments(deptRes.data?.data || []);
        setGradeLevels(gradeRes.data?.data || []);
        setClassrooms(classRes.data?.data || []);
        setCategories(categoryRes.data?.data || []);
      } catch (error) {
        console.error("Failed to load SMK structure:", error);
      } finally {
        setLoadingData(false);
      }
    };
    loadData();
  }, []);

  // Filter classrooms based on selected department and grade level
  useEffect(() => {
    let filtered = [...classrooms];

    if (formData.department_id) {
      filtered = filtered.filter(
        (c) => c.department_id === formData.department_id,
      );
    }

    if (formData.grade_level_id) {
      filtered = filtered.filter(
        (c) => c.grade_level_id === formData.grade_level_id,
      );
    }

    setFilteredClassrooms(filtered);
  }, [formData.department_id, formData.grade_level_id, classrooms]);

  const toggleClassroom = useCallback((classroomId: string) => {
    setSelectedClassrooms((prev) =>
      prev.includes(classroomId)
        ? prev.filter((id) => id !== classroomId)
        : [...prev, classroomId],
    );
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      // Determine visibility based on selection
      let visibility = "public";
      if (selectedClassrooms.length > 0) {
        visibility = "classroom";
      } else if (formData.grade_level_id) {
        visibility = "grade";
      } else if (formData.department_id) {
        visibility = "department";
      }

      const payload = new FormData();
      payload.append("title", formData.title);
      payload.append("description", formData.description || "");
      payload.append("visibility", visibility);

      if (formData.category_id) {
        payload.append("category_id", formData.category_id);
      }
      if (formData.department_id) {
        payload.append("department_id", formData.department_id);
      }
      if (formData.grade_level_id) {
        payload.append("grade_level_id", formData.grade_level_id);
      }

      selectedClassrooms.forEach((classroomId, index) => {
        payload.append(`classroom_ids[${index}]`, classroomId);
      });

      modules.forEach((module, index) => {
        payload.append(`modules[${index}][title]`, module.title || "");
        payload.append(`modules[${index}][order]`, String(index + 1));
      });

      if (thumbnailFile) {
        payload.append("thumbnail", thumbnailFile);
      }

      const response = await api.post("/courses", payload, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });

      toast({
        title: "Berhasil",
        description: "Mata pelajaran berhasil dibuat",
      });

      navigate(`/teacher/courses/${response.data.data.id}/edit`);
    } catch (error: unknown) {
      const err = error as {
        response?: {
          data?: { message?: string; errors?: Record<string, string[]> };
        };
      };
      const errorMessage =
        err.response?.data?.message || "Gagal membuat mata pelajaran";
      const validationErrors = err.response?.data?.errors;

      let description = errorMessage;
      if (validationErrors) {
        const firstError = Object.values(validationErrors)[0];
        if (firstError && firstError[0]) {
          description = firstError[0];
        }
      }

      toast({
        title: "Error",
        description,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const addModule = () => {
    setModules([
      ...modules,
      {
        id: `temp-${Date.now()}`,
        title: "",
        order: modules.length + 1,
      },
    ]);
  };

  const removeModule = (index: number) => {
    setModules(modules.filter((_, i) => i !== index));
  };

  const updateModule = (index: number, value: string) => {
    setModules(
      modules.map((m, i) => (i === index ? { ...m, title: value } : m)),
    );
  };

  if (loadingData) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div>
          <h1 className="text-3xl font-bold">Buat Mata Pelajaran Baru</h1>
          <p className="text-muted-foreground">
            Buat mata pelajaran untuk siswa SMK
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Basic Info */}
        <Card>
          <CardHeader>
            <CardTitle>Informasi Dasar</CardTitle>
            <CardDescription>
              Masukkan informasi dasar tentang mata pelajaran
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="title">Nama Mata Pelajaran *</Label>
              <Input
                id="title"
                placeholder="Contoh: Pemrograman Web"
                value={formData.title}
                onChange={(e) =>
                  setFormData({ ...formData, title: e.target.value })
                }
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Deskripsi</Label>
              <Textarea
                id="description"
                placeholder="Jelaskan tentang mata pelajaran ini..."
                rows={4}
                value={formData.description}
                onChange={(e) =>
                  setFormData({ ...formData, description: e.target.value })
                }
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="category_id">Kategori</Label>
              <Select
                value={formData.category_id || "none"}
                onValueChange={(value) =>
                  setFormData({
                    ...formData,
                    category_id: value === "none" ? "" : value,
                  })
                }
              >
                <SelectTrigger id="category_id">
                  <SelectValue placeholder="Pilih kategori" />
                </SelectTrigger>
                <SelectContent
                  side="bottom"
                  position="popper"
                  sideOffset={6}
                  avoidCollisions={false}
                  className="max-h-64 overflow-y-auto"
                >
                  <SelectItem value="none">Tanpa kategori</SelectItem>
                  {categories.map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      {category.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="thumbnail">Gambar Kursus (opsional)</Label>
              <Input
                id="thumbnail"
                type="file"
                accept="image/*"
                onChange={(e) => setThumbnailFile(e.target.files?.[0] || null)}
              />
              <p className="text-xs text-muted-foreground">
                Gambar ini dipakai sebagai cover pada kartu kursus.
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Target Audience - SMK Structure */}
        <Card>
          <CardHeader>
            <CardTitle>Target Peserta</CardTitle>
            <CardDescription>
              Tentukan konsentrasi keahlian, tingkat kelas, dan kelas yang
              dapat mengakses mata pelajaran ini
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="department">Konsentrasi Keahlian</Label>
                <select
                  id="department"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                  value={formData.department_id}
                  onChange={(e) =>
                    setFormData({ ...formData, department_id: e.target.value })
                  }
                >
                  <option value="">Semua Konsentrasi Keahlian</option>
                  {departments.map((dept) => (
                    <option key={dept.id} value={dept.id}>
                      {dept.name} ({dept.code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="grade_level">Tingkat Kelas</Label>
                <select
                  id="grade_level"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                  value={formData.grade_level_id}
                  onChange={(e) =>
                    setFormData({ ...formData, grade_level_id: e.target.value })
                  }
                >
                  <option value="">Semua Tingkat</option>
                  {gradeLevels.map((grade) => (
                    <option key={grade.id} value={grade.id}>
                      {grade.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Multi-class Selection */}
            <div className="space-y-3">
              <Label>Pilih Kelas (bisa pilih lebih dari satu)</Label>
              {filteredClassrooms.length > 0 ? (
                <div className="grid gap-2 md:grid-cols-3 lg:grid-cols-4">
                  {filteredClassrooms.map((classroom) => (
                    <label
                      key={classroom.id}
                      htmlFor={`classroom-${classroom.id}`}
                      className={`flex items-center space-x-2 p-3 border rounded-lg cursor-pointer transition-colors ${
                        selectedClassrooms.includes(classroom.id)
                          ? "bg-primary/10 border-primary"
                          : "hover:bg-muted"
                      }`}
                    >
                      <Checkbox
                        id={`classroom-${classroom.id}`}
                        checked={selectedClassrooms.includes(classroom.id)}
                        onCheckedChange={() => toggleClassroom(classroom.id)}
                      />
                      <span className="text-sm font-medium">
                        {classroom.name}
                      </span>
                    </label>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground py-4 text-center border-2 border-dashed rounded-lg">
                  {classrooms.length === 0
                    ? "Belum ada kelas dalam sistem"
                    : "Pilih konsentrasi keahlian atau tingkat kelas untuk memfilter daftar kelas"}
                </p>
              )}
              {selectedClassrooms.length > 0 && (
                <p className="text-sm text-muted-foreground">
                  {selectedClassrooms.length} kelas dipilih
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Modules */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Modul Pembelajaran</CardTitle>
                <CardDescription>
                  Tambahkan modul-modul pembelajaran (bisa ditambah nanti)
                </CardDescription>
              </div>
              <Button type="button" onClick={addModule} variant="outline">
                <Plus className="h-4 w-4 mr-2" />
                Tambah Modul
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {modules.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground border-2 border-dashed rounded-lg">
                <p>Belum ada modul.</p>
                <p className="text-sm">
                  Klik "Tambah Modul" untuk memulai, atau tambahkan nanti.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {modules.map((module, index) => (
                  <div
                    key={module.id}
                    className="flex items-center gap-3 p-3 border rounded-lg"
                  >
                    <div className="cursor-move text-muted-foreground">
                      <GripVertical className="h-5 w-5" />
                    </div>
                    <span className="text-sm font-medium text-muted-foreground w-20">
                      Modul {index + 1}
                    </span>
                    <Input
                      className="flex-1"
                      placeholder="Judul modul"
                      value={module.title}
                      onChange={(e) => updateModule(index, e.target.value)}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="text-destructive"
                      onClick={() => removeModule(index)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Submit */}
        <div className="flex justify-end gap-3">
          <Button type="button" variant="outline" onClick={() => navigate(-1)}>
            Batal
          </Button>
          <Button type="submit" disabled={loading || !formData.title}>
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Menyimpan...
              </>
            ) : (
              <>
                <Save className="h-4 w-4 mr-2" />
                Simpan Mata Pelajaran
              </>
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}
