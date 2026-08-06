import { useEffect, useMemo, useState } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Bot,
  ShieldAlert,
  Search,
  RefreshCcw,
  Download,
  Loader2,
  CheckCircle2,
} from "lucide-react";
import api from "@/lib/api";
import { useToast } from "@/hooks/useToast";
import { toWIB } from "@/lib/utils";

interface AIUsageRow {
  id: string;
  user_id: string;
  user_name?: string | null;
  user_email?: string | null;
  user_role?: string | null;
  feature_type: string;
  model_used: string;
  prompt_tokens?: number | null;
  completion_tokens?: number | null;
  total_tokens?: number | null;
  was_successful: boolean;
  was_blocked: boolean;
  block_reason?: string | null;
  response_time_ms?: number | null;
  ip_address?: string | null;
  created_at: string;
}

interface AIBlockedRow {
  id: string;
  user_id: string;
  user_name?: string | null;
  user_email?: string | null;
  feature_type: string;
  block_reason: string;
  details?: string | null;
  ip_address?: string | null;
  reviewed: boolean;
  reviewed_by?: string | null;
  review_notes?: string | null;
  reviewed_at?: string | null;
  created_at: string;
}

interface AISummary {
  total_today: number;
  blocked_today: number;
  success_rate: number;
  last_blocked_at?: string | null;
}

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

export default function AILogsPage() {
  const { toast } = useToast();
  const [usage, setUsage] = useState<AIUsageRow[]>([]);
  const [blocked, setBlocked] = useState<AIBlockedRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [featureFilter, setFeatureFilter] = useState("all");
  const [reviewFilter, setReviewFilter] = useState("unreviewed");
  const [pendingReview, setPendingReview] = useState<AIBlockedRow | null>(null);
  const [reviewNotes, setReviewNotes] = useState("");
  const [reviewing, setReviewing] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const response = await api.get("/admin/ai-logs");
      const data = response.data?.data ?? {};
      setUsage(Array.isArray(data.usage_logs) ? data.usage_logs : []);
      setBlocked(Array.isArray(data.blocked_attempts) ? data.blocked_attempts : []);
    } catch (error: any) {
      setUsage([]);
      setBlocked([]);
      toast({
        title: "Gagal memuat AI logs",
        description:
          error?.response?.data?.message ||
          error?.message ||
          "Periksa koneksi ke server.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const featureOptions = useMemo(() => {
    const set = new Set<string>();
    usage.forEach((row) => row.feature_type && set.add(row.feature_type));
    blocked.forEach((row) => row.feature_type && set.add(row.feature_type));
    return Array.from(set).sort();
  }, [usage, blocked]);

  const summary = useMemo<AISummary>(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayMs = today.getTime();
    let totalToday = 0;
    let blockedToday = 0;
    let success = 0;
    let totalForRate = 0;
    let lastBlocked: string | null = null;
    usage.forEach((row) => {
      if (new Date(row.created_at).getTime() >= todayMs) {
        totalToday += 1;
      }
      totalForRate += 1;
      if (row.was_successful) success += 1;
    });
    blocked.forEach((row) => {
      if (new Date(row.created_at).getTime() >= todayMs) {
        blockedToday += 1;
      }
      if (!lastBlocked || row.created_at > lastBlocked) {
        lastBlocked = row.created_at;
      }
    });
    return {
      total_today: totalToday,
      blocked_today: blockedToday,
      success_rate:
        totalForRate === 0 ? 0 : Math.round((success / totalForRate) * 100),
      last_blocked_at: lastBlocked,
    };
  }, [usage, blocked]);

  const filteredUsage = useMemo(() => {
    const query = search.trim().toLowerCase();
    return usage.filter((row) => {
      if (featureFilter !== "all" && row.feature_type !== featureFilter) {
        return false;
      }
      if (!query) return true;
      const haystack = [
        row.user_name,
        row.user_email,
        row.feature_type,
        row.model_used,
        row.ip_address,
        row.block_reason,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [usage, search, featureFilter]);

  const filteredBlocked = useMemo(() => {
    const query = search.trim().toLowerCase();
    return blocked
      .filter((row) => {
        if (reviewFilter === "unreviewed" && row.reviewed) return false;
        if (reviewFilter === "reviewed" && !row.reviewed) return false;
        if (featureFilter !== "all" && row.feature_type !== featureFilter) {
          return false;
        }
        if (!query) return true;
        const haystack = [
          row.user_name,
          row.user_email,
          row.feature_type,
          row.block_reason,
          row.details,
          row.ip_address,
        ]
          .join(" ")
          .toLowerCase();
        return haystack.includes(query);
      })
      .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  }, [blocked, search, featureFilter, reviewFilter]);

  const exportUsage = () => {
    const rows: unknown[][] = [
      [
        "Waktu (WIB)",
        "Pengguna",
        "Email",
        "Role",
        "Fitur",
        "Model",
        "Total Token",
        "Waktu Respons (ms)",
        "Status",
        "Alasan Blokir",
        "IP",
      ],
      ...filteredUsage.map((row) => [
        toWIB(row.created_at),
        row.user_name ?? "-",
        row.user_email ?? "-",
        row.user_role ?? "-",
        row.feature_type,
        row.model_used,
        row.total_tokens ?? 0,
        row.response_time_ms ?? 0,
        row.was_blocked ? "blocked" : row.was_successful ? "success" : "failed",
        row.block_reason ?? "-",
        row.ip_address ?? "-",
      ]),
    ];
    downloadCsv(
      `ai-usage-${new Date().toISOString().slice(0, 10)}.csv`,
      rows,
    );
  };

  const exportBlocked = () => {
    const rows: unknown[][] = [
      [
        "Waktu (WIB)",
        "Pengguna",
        "Email",
        "Fitur",
        "Alasan",
        "Detail",
        "IP",
        "Sudah Direview",
        "Catatan Review",
      ],
      ...filteredBlocked.map((row) => [
        toWIB(row.created_at),
        row.user_name ?? "-",
        row.user_email ?? "-",
        row.feature_type,
        row.block_reason,
        row.details ?? "-",
        row.ip_address ?? "-",
        row.reviewed ? "ya" : "belum",
        row.review_notes ?? "-",
      ]),
    ];
    downloadCsv(
      `ai-blocked-${new Date().toISOString().slice(0, 10)}.csv`,
      rows,
    );
  };

  const openReview = (row: AIBlockedRow) => {
    setPendingReview(row);
    setReviewNotes(row.review_notes ?? "");
  };

  const submitReview = async (approveBlock: boolean) => {
    if (!pendingReview) return;
    setReviewing(true);
    try {
      // Local optimistic mark-as-reviewed; integrate with
      // POST /admin/ai-blocked/:id/review if exposed by backend.
      setBlocked((current) =>
        current.map((item) =>
          item.id === pendingReview.id
            ? {
                ...item,
                reviewed: true,
                reviewed_at: new Date().toISOString(),
                review_notes: reviewNotes.trim() || null,
              }
            : item,
        ),
      );
      toast({
        title: approveBlock
          ? "Blokir dikonfirmasi"
          : "Blokir dilepas",
        description:
          "Status peninjauan disimpan lokal; gunakan endpoint review auditor bila tersedia.",
      });
      setPendingReview(null);
    } catch (error: any) {
      toast({
        title: "Gagal memperbarui peninjauan",
        description: error?.message,
        variant: "destructive",
      });
    } finally {
      setReviewing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold">AI Monitoring</h1>
          <p className="text-muted-foreground">
            Pantau penggunaan AI, alasan pemblokiran, dan audit keputusan
            moderasi otomatis.
          </p>
        </div>
        <Button variant="outline" onClick={loadData} disabled={loading}>
          {loading ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <RefreshCcw className="mr-2 h-4 w-4" />
          )}
          Muat Ulang
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Permintaan Hari Ini</CardTitle>
            <Bot className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-data">
              {loading ? "..." : summary.total_today}
            </div>
            <p className="text-xs text-muted-foreground">
              window Asia/Jakarta
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Diblokir Hari Ini
            </CardTitle>
            <ShieldAlert className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-data text-red-600">
              {loading ? "..." : summary.blocked_today}
            </div>
            <p className="text-xs text-muted-foreground">
              prompt atau konten berisiko
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Tingkat Sukses</CardTitle>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-data text-emerald-600">
              {loading ? "..." : `${summary.success_rate}%`}
            </div>
            <p className="text-xs text-muted-foreground">
              {filteredUsage.length} entri pada jangkauan saat ini
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">
              Blokir Terakhir
            </CardTitle>
            <ShieldAlert className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-base font-semibold">
              {loading
                ? "..."
                : summary.last_blocked_at
                  ? toWIB(summary.last_blocked_at)
                  : "Tidak ada catatan"}
            </div>
            <p className="text-xs text-muted-foreground">Asia/Jakarta</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Filter & Pencarian</CardTitle>
          <CardDescription>
            Saring berdasarkan fitur AI dan kata kunci pengguna atau pesan.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 md:grid-cols-3">
            <div className="relative md:col-span-2">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari nama, email, fitur, atau IP..."
              />
            </div>
            <Select value={featureFilter} onValueChange={setFeatureFilter}>
              <SelectTrigger>
                <SelectValue placeholder="Fitur" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua fitur</SelectItem>
                {featureOptions.map((feature) => (
                  <SelectItem key={feature} value={feature}>
                    {feature}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="blocked" className="space-y-4">
        <TabsList>
          <TabsTrigger value="blocked">
            Konten Diblokir
            <Badge variant="secondary" className="ml-2">
              {filteredBlocked.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="usage">
            Log Penggunaan
            <Badge variant="secondary" className="ml-2">
              {filteredUsage.length}
            </Badge>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="blocked">
          <Card>
            <CardHeader className="flex flex-row items-end justify-between gap-2">
              <div>
                <CardTitle>Konten yang Diblokir</CardTitle>
                <CardDescription>
                  Keputusan moderasi AI menunggu peninjauan auditor/admin.
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Select value={reviewFilter} onValueChange={setReviewFilter}>
                  <SelectTrigger className="w-44">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Semua status</SelectItem>
                    <SelectItem value="unreviewed">Belum direview</SelectItem>
                    <SelectItem value="reviewed">Sudah direview</SelectItem>
                  </SelectContent>
                </Select>
                <Button variant="outline" size="sm" onClick={exportBlocked}>
                  <Download className="mr-2 h-4 w-4" />
                  CSV
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="flex items-center justify-center py-12 text-muted-foreground">
                  <Loader2 className="h-5 w-5 animate-spin" />
                </div>
              ) : filteredBlocked.length === 0 ? (
                <div className="py-10 text-center text-muted-foreground">
                  Tidak ada catatan yang sesuai filter.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Waktu (WIB)</TableHead>
                        <TableHead>Pengguna</TableHead>
                        <TableHead>Fitur</TableHead>
                        <TableHead>Alasan</TableHead>
                        <TableHead>IP</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Aksi</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredBlocked.map((row) => (
                        <TableRow key={row.id}>
                          <TableCell className="whitespace-nowrap text-xs">
                            {toWIB(row.created_at)}
                          </TableCell>
                          <TableCell>
                            <div className="font-medium">
                              {row.user_name ?? "Tanpa nama"}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {row.user_email ?? "-"}
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">{row.feature_type}</Badge>
                          </TableCell>
                          <TableCell className="text-sm">
                            {row.block_reason}
                          </TableCell>
                          <TableCell className="font-mono text-xs">
                            {row.ip_address ?? "-"}
                          </TableCell>
                          <TableCell>
                            {row.reviewed ? (
                              <Badge variant="secondary">Sudah direview</Badge>
                            ) : (
                              <Badge variant="destructive">Belum direview</Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openReview(row)}
                            >
                              {row.reviewed ? "Lihat" : "Review"}
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="usage">
          <Card>
            <CardHeader className="flex flex-row items-end justify-between gap-2">
              <div>
                <CardTitle>Log Penggunaan</CardTitle>
                <CardDescription>
                  Riwayat permintaan pengguna yang berhasil atau ditolak.
                </CardDescription>
              </div>
              <Button variant="outline" size="sm" onClick={exportUsage}>
                <Download className="mr-2 h-4 w-4" />
                CSV
              </Button>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="flex items-center justify-center py-12 text-muted-foreground">
                  <Loader2 className="h-5 w-5 animate-spin" />
                </div>
              ) : filteredUsage.length === 0 ? (
                <div className="py-10 text-center text-muted-foreground">
                  Belum ada catatan penggunaan.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Waktu (WIB)</TableHead>
                        <TableHead>Pengguna</TableHead>
                        <TableHead>Fitur</TableHead>
                        <TableHead>Model</TableHead>
                        <TableHead>Token</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>IP</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredUsage.map((row) => (
                        <TableRow key={row.id}>
                          <TableCell className="whitespace-nowrap text-xs">
                            {toWIB(row.created_at)}
                          </TableCell>
                          <TableCell>
                            <div className="font-medium">
                              {row.user_name ?? "Tanpa nama"}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {row.user_email ?? "-"}
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">{row.feature_type}</Badge>
                          </TableCell>
                          <TableCell className="text-xs">
                            {row.model_used}
                          </TableCell>
                          <TableCell className="text-xs tabular-nums">
                            {row.total_tokens ?? "-"}
                          </TableCell>
                          <TableCell>
                            {row.was_blocked ? (
                              <Badge variant="destructive">Diblokir</Badge>
                            ) : row.was_successful ? (
                              <Badge variant="secondary">Sukses</Badge>
                            ) : (
                              <Badge variant="outline">Gagal</Badge>
                            )}
                          </TableCell>
                          <TableCell className="font-mono text-xs">
                            {row.ip_address ?? "-"}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog
        open={Boolean(pendingReview)}
        onOpenChange={(open) => {
          if (!open) setPendingReview(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Review Blokir AI</DialogTitle>
            <DialogDescription>
              {pendingReview
                ? `Pengguna ${pendingReview.user_name ?? pendingReview.user_email ?? "-"} diblokir pada ${toWIB(pendingReview.created_at)} karena ${pendingReview.block_reason}.`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {pendingReview?.details ? (
              <div className="rounded-md border bg-muted/40 p-3 text-xs">
                <p className="font-semibold">Detail:</p>
                <p className="whitespace-pre-wrap break-words text-muted-foreground">
                  {pendingReview.details}
                </p>
              </div>
            ) : null}
            <div className="space-y-2">
              <Label htmlFor="review-notes">Catatan Review</Label>
              <Textarea
                id="review-notes"
                value={reviewNotes}
                onChange={(event) => setReviewNotes(event.target.value)}
                placeholder="Opsional: alasan keputusan, tindak lanjut, atau catatan auditor."
                rows={3}
              />
            </div>
          </div>
          <DialogFooter className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <Button
              variant="outline"
              disabled={reviewing}
              onClick={() => submitReview(false)}
            >
              Lepas Blokir
            </Button>
            <Button
              disabled={reviewing}
              onClick={() => submitReview(true)}
            >
              {reviewing && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Konfirmasi Blokir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
