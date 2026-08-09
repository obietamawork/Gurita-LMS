import { useEffect, useMemo, useRef, useState } from "react";
import {
  Download,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  Search,
  Shield,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmActionDialog } from "@/components/ui/confirm-action-dialog";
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
import { useToast } from "@/hooks/useToast";
import api from "@/lib/api";
import { Pagination } from "@/components/ui/pagination";

interface Account {
  id: string;
  name: string;
  email: string;
  roles: string[];
  status: "active" | "inactive" | "banned";
  last_login_at?: string | null;
}

const emptyForm = { name: "", email: "", role: "admin" };

// Display-only labels — backend/route checks always key off the role slug.
const roleLabels: Record<string, string> = {
  admin: "Superadmin",
  administrator: "Administrator",
  auditor: "Petugas Keamanan",
  teacher: "Guru",
  student: "Siswa",
};

function getRoleLabel(role: string): string {
  return roleLabels[role] || role;
}

function downloadCredential(email: string, password: string) {
  const blob = new Blob([`email,password_awal\n"${email}","${password}"\n`], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `kredensial-akun-${email}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export default function AccountManagementPage() {
  const { toast } = useToast();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Account | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [credential, setCredential] = useState<{
    email: string;
    password: string;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Account | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [resetTarget, setResetTarget] = useState<Account | null>(null);
  const [resetting, setResetting] = useState(false);
  const [resetCredential, setResetCredential] = useState<{
    email: string;
    password: string;
  } | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkWorking, setBulkWorking] = useState(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const perPage = 20;

  const loadAccounts = async (showLoading = true, targetPage = page) => {
    if (showLoading) setLoading(true);
    try {
      const response = await api.get("/admin/users", {
        params: {
          page: targetPage,
          per_page: perPage,
          search: search.trim() || undefined,
          role: roleFilter !== "all" ? roleFilter : undefined,
        },
      });
      // sendPaginatedResponse puts items directly in `data` and pagination
      // metadata in a sibling `meta` key — not nested under data.
      const list = Array.isArray(response.data?.data) ? response.data.data : [];
      const meta = response.data?.meta || {};
      setAccounts(list);
      setLastPage(Math.max(1, meta.last_page || 1));
      setTotal(meta.total ?? list.length);
    } catch (error: any) {
      toast({
        title: "Gagal memuat pengguna",
        description: error?.message,
        variant: "destructive",
      });
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  // Reset to page 1 whenever a filter changes, debounced so typing in the
  // search box doesn't fire a request per keystroke. Skipped on mount — the
  // page-effect below already handles the initial load.
  const filtersMounted = useRef(false);
  useEffect(() => {
    if (!filtersMounted.current) {
      filtersMounted.current = true;
      return;
    }
    const handle = setTimeout(() => {
      setPage(1);
      void loadAccounts(true, 1);
    }, 350);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, roleFilter]);

  useEffect(() => {
    void loadAccounts(true, page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  const visibleAccounts = accounts;

  const visibleIds = useMemo(
    () => visibleAccounts.map((account) => account.id),
    [visibleAccounts],
  );
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));

  const toggleVisible = (checked: boolean) => {
    setSelectedIds((current) =>
      checked
        ? Array.from(new Set([...current, ...visibleIds]))
        : current.filter((id) => !visibleIds.includes(id)),
    );
  };

  const bulkUpdateStatus = async (status: Account["status"]) => {
    if (selectedIds.length === 0) return;
    setBulkWorking(true);
    try {
      const response = await api.post("/admin/users/bulk-status", {
        user_ids: selectedIds,
        status,
      });
      const result = response.data?.data;
      toast({
        title: "Batch berhasil diproses",
        description: `${result?.updated_count ?? 0} akun diperbarui${result?.skipped_self_count ? `, ${result.skipped_self_count} akun sendiri dilewati` : ""}.`,
      });
      setSelectedIds([]);
      await loadAccounts(false);
    } catch (error: any) {
      toast({
        title: "Batch gagal diproses",
        description: error?.getFirstError?.() || error?.message,
        variant: "destructive",
      });
    } finally {
      setBulkWorking(false);
    }
  };

  const bulkArchive = async () => {
    if (selectedIds.length === 0) return;
    setBulkWorking(true);
    try {
      const response = await api.post("/admin/users/bulk-delete", {
        user_ids: selectedIds,
      });
      const result = response.data?.data;
      toast({
        title: "Batch arsip selesai",
        description: `${result?.deleted_count ?? 0} akun diarsipkan${result?.skipped_self_count ? `, ${result.skipped_self_count} akun sendiri dilewati` : ""}.`,
      });
      setBulkDeleteOpen(false);
      setSelectedIds([]);
      await loadAccounts(false);
    } catch (error: any) {
      toast({
        title: "Batch arsip gagal",
        description: error?.getFirstError?.() || error?.message,
        variant: "destructive",
      });
    } finally {
      setBulkWorking(false);
    }
  };

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setCredential(null);
    setDialogOpen(true);
  };

  const openEdit = (account: Account) => {
    setEditing(account);
    setForm({
      name: account.name,
      email: account.email,
      role: account.roles[0] || "auditor",
    });
    setCredential(null);
    setDialogOpen(true);
  };

  const saveAccount = async () => {
    if (!form.name || !form.email) return;
    setSaving(true);
    try {
      if (editing) {
        await api.put(`/admin/users/${editing.id}`, form);
        setDialogOpen(false);
        toast({ title: "Akun diperbarui" });
      } else {
        const response = await api.post("/admin/users", form);
        const data = response.data?.data;
        const nextCredential = {
          email: data?.email || form.email,
          password: data?.initial_password || "",
        };
        setCredential(nextCredential);
        if (nextCredential.password) {
          downloadCredential(nextCredential.email, nextCredential.password);
        }
        toast({
          title: "Akun dibuat",
          description: "File kredensial otomatis diunduh.",
        });
      }
      await loadAccounts(false);
    } catch (error: any) {
      toast({
        title: "Gagal menyimpan akun",
        description: error?.getFirstError?.() || error?.message,
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (account: Account, status: string) => {
    try {
      await api.patch(`/admin/users/${account.id}/status`, { status });
      await loadAccounts(false);
    } catch (error: any) {
      toast({
        title: "Status gagal diperbarui",
        description: error?.message,
        variant: "destructive",
      });
    }
  };

  const resetPassword = async () => {
    if (!resetTarget) return;
    setResetting(true);
    try {
      const response = await api.post(
        `/admin/users/${resetTarget.id}/reset-password`,
      );
      const data = response.data?.data;
      const nextCredential = {
        email: data?.email || resetTarget.email,
        password: data?.new_password || "",
      };
      setResetTarget(null);
      setResetCredential(nextCredential);
      if (nextCredential.password) {
        downloadCredential(nextCredential.email, nextCredential.password);
      }
      toast({
        title: "Password direset",
        description: "Sesi aktif pengguna otomatis berakhir.",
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

  const deleteAccount = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/admin/users/${deleteTarget.id}`);
      setDeleteTarget(null);
      await loadAccounts(false);
      toast({ title: "Akun diarsipkan" });
    } catch (error: any) {
      toast({
        title: "Akun tidak dapat diarsipkan",
        description: error?.message,
        variant: "destructive",
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Kelola Pengguna</h1>
          <p className="text-muted-foreground">
            Kelola akun sistem dan tambahkan administrator atau auditor. Data
            siswa dan guru tetap dikelola pada menu khusus.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" /> Tambah Akun
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-5 w-5" /> Direktori Akun
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari nama atau email..."
              />
            </div>
            <Select value={roleFilter} onValueChange={setRoleFilter}>
              <SelectTrigger className="sm:w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua role</SelectItem>
                <SelectItem value="admin">Superadmin</SelectItem>
                <SelectItem value="administrator">Administrator</SelectItem>
                <SelectItem value="auditor">Petugas Keamanan</SelectItem>
                <SelectItem value="teacher">Guru</SelectItem>
                <SelectItem value="student">Siswa</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {selectedIds.length > 0 && (
            <div className="flex flex-col gap-3 rounded-lg border bg-muted/30 p-3 sm:flex-row sm:items-center">
              <p className="text-sm font-medium sm:mr-auto">
                {selectedIds.length} akun dipilih
              </p>
              <Button
                size="sm"
                variant="outline"
                disabled={bulkWorking}
                onClick={() => void bulkUpdateStatus("active")}
              >
                Aktifkan
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={bulkWorking}
                onClick={() => void bulkUpdateStatus("inactive")}
              >
                Nonaktifkan
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={bulkWorking}
                onClick={() => void bulkUpdateStatus("banned")}
              >
                Blokir
              </Button>
              <Button
                size="sm"
                variant="destructive"
                disabled={bulkWorking}
                onClick={() => setBulkDeleteOpen(true)}
              >
                Arsipkan
              </Button>
            </div>
          )}
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">
                    <Checkbox
                      aria-label="Pilih semua akun yang terlihat"
                      checked={allVisibleSelected}
                      onCheckedChange={(checked) => toggleVisible(checked === true)}
                    />
                  </TableHead>
                  <TableHead>Nama</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Status</TableHead>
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
                ) : visibleAccounts.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className="py-10 text-center text-muted-foreground"
                    >
                      Belum ada akun sesuai filter.
                    </TableCell>
                  </TableRow>
                ) : (
                  visibleAccounts.map((account) => (
                    <TableRow key={account.id}>
                      <TableCell>
                        <Checkbox
                          aria-label={`Pilih ${account.name}`}
                          checked={selectedIds.includes(account.id)}
                          onCheckedChange={(checked) =>
                            setSelectedIds((current) =>
                              checked === true
                                ? Array.from(new Set([...current, account.id]))
                                : current.filter((id) => id !== account.id),
                            )
                          }
                        />
                      </TableCell>
                      <TableCell className="font-medium">
                        {account.name}
                      </TableCell>
                      <TableCell>{account.email}</TableCell>
                      <TableCell>
                        <Badge variant="outline">
                          {account.roles[0] ? getRoleLabel(account.roles[0]) : "-"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Select
                          value={account.status}
                          onValueChange={(status) =>
                            void updateStatus(account, status)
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
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button
                            size="icon"
                            variant="outline"
                            onClick={() => openEdit(account)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="outline"
                            title="Reset password"
                            onClick={() => setResetTarget(account)}
                          >
                            <KeyRound className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="outline"
                            onClick={() => setDeleteTarget(account)}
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

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editing ? "Edit Akun" : "Tambah Admin/Auditor"}
            </DialogTitle>
            <DialogDescription>
              Password awal dibuat acak dan hanya tersedia satu kali.
            </DialogDescription>
          </DialogHeader>
          {credential ? (
            <div className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-950">
              <p className="font-medium">Simpan kredensial sekarang</p>
              <code className="block rounded bg-background p-3">
                {credential.email}
                <br />
                {credential.password}
              </code>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  downloadCredential(credential.email, credential.password)
                }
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
                <Label>Role</Label>
                <Select
                  value={form.role}
                  onValueChange={(role) => setForm({ ...form, role })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="admin">Superadmin</SelectItem>
                    <SelectItem value="administrator">
                      Administrator (fungsional, tanpa akses Keamanan)
                    </SelectItem>
                    <SelectItem value="auditor">Petugas Keamanan</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              {credential ? "Selesai" : "Batal"}
            </Button>
            {!credential && (
              <Button
                disabled={saving || !form.name || !form.email}
                onClick={saveAccount}
              >
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editing ? "Perbarui" : "Buat Akun"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(resetCredential)}
        onOpenChange={(open) => !open && setResetCredential(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Password baru dibuat</DialogTitle>
            <DialogDescription>
              Password ini hanya ditampilkan satu kali. Sesi aktif pengguna
              sudah berakhir dan mereka wajib login ulang.
            </DialogDescription>
          </DialogHeader>
          {resetCredential && (
            <div className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-950">
              <p className="font-medium">Simpan kredensial sekarang</p>
              <code className="block rounded bg-background p-3">
                {resetCredential.email}
                <br />
                {resetCredential.password}
              </code>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  downloadCredential(
                    resetCredential.email,
                    resetCredential.password,
                  )
                }
              >
                <Download className="mr-2 h-4 w-4" />
                Unduh CSV
              </Button>
            </div>
          )}
          <DialogFooter>
            <Button onClick={() => setResetCredential(null)}>Selesai</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmActionDialog
        open={Boolean(resetTarget)}
        onOpenChange={(open) => !open && !resetting && setResetTarget(null)}
        title={`Reset password ${resetTarget?.name || "akun"}?`}
        description="Password lama langsung tidak berlaku dan sesi login pengguna saat ini otomatis berakhir. Password baru hanya ditampilkan satu kali setelah ini."
        confirmLabel="Reset Password"
        destructive
        busy={resetting}
        onConfirm={resetPassword}
      />

      <ConfirmActionDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && !deleting && setDeleteTarget(null)}
        title={`Arsipkan ${deleteTarget?.name || "akun"}?`}
        description="Akun tidak dapat login lagi, tetapi audit trail dan relasi historis tetap disimpan."
        confirmLabel="Arsipkan Akun"
        destructive
        busy={deleting}
        onConfirm={deleteAccount}
      />
      <ConfirmActionDialog
        open={bulkDeleteOpen}
        onOpenChange={(open) => !bulkWorking && setBulkDeleteOpen(open)}
        title={`Arsipkan ${selectedIds.length} akun?`}
        description="Akun terpilih tidak dapat login lagi. Akun Anda sendiri otomatis dilewati dan histori audit tetap disimpan."
        confirmLabel="Arsipkan Akun Terpilih"
        destructive
        busy={bulkWorking}
        onConfirm={bulkArchive}
      />
    </div>
  );
}
