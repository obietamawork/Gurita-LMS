import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import {
  Bot,
  Users,
  BookOpen,
  ClipboardCheck,
  ArrowRight,
  CheckCircle,
  GraduationCap,
} from "lucide-react";

const features = [
  {
    icon: BookOpen,
    title: "Pembelajaran Terstruktur",
    description:
      "Mata pelajaran dengan modul, materi, kuis, dan tugas yang terorganisir sesuai kurikulum SMK.",
  },
  {
    icon: Bot,
    title: "Asisten Belajar AI",
    description:
      "Pendamping belajar yang membantu menjelaskan materi dengan bahasa sederhana dan terarah.",
  },
  {
    icon: Users,
    title: "Kolaborasi Kelas",
    description:
      "Forum diskusi per mata pelajaran dan tugas kelompok untuk pembelajaran kolaboratif.",
  },
  {
    icon: ClipboardCheck,
    title: "Penilaian Otomatis",
    description:
      "Kuis dan tugas dengan penilaian otomatis serta rapor digital terintegrasi.",
  },
  {
    icon: GraduationCap,
    title: "Pantau Progress",
    description:
      "Lihat perkembangan belajar dengan grafik dan laporan kemajuan yang jelas.",
  },
];

const concentrations = [
  { code: "AKL", name: "Akuntansi dan Keuangan Lembaga" },
  { code: "MPLB", name: "Manajemen Perkantoran dan Layanan Bisnis" },
  { code: "PM", name: "Pemasaran" },
  { code: "TKJT", name: "Teknik Komputer dan Jaringan Terapan" },
  { code: "DKV", name: "Desain Komunikasi Visual" },
  { code: "BSN", name: "Busana" },
];

export default function HomePage() {
  const { isAuthenticated } = useAuth();

  return (
    <div>
      {/* Hero Section */}
      <section className="relative overflow-hidden py-16 lg:py-24">
        <svg
          className="pointer-events-none absolute inset-x-0 -top-16 z-0 h-[34rem] w-full"
          viewBox="0 0 1200 600"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M -100 260 C 120 60, 340 420, 560 220 S 980 40, 1300 260"
            stroke="hsl(var(--teal))"
            strokeWidth="120"
            strokeLinecap="round"
            opacity="0.16"
          />
          <path
            d="M -100 360 C 160 180, 420 520, 640 320 S 1040 140, 1300 360"
            stroke="hsl(var(--brass))"
            strokeWidth="70"
            strokeLinecap="round"
            opacity="0.14"
          />
        </svg>
        <div className="container relative">
          <div className="mx-auto max-w-3xl text-center">
            <div className="mb-6 flex justify-center">
              <div className="flex items-center gap-3 rounded-full border border-border bg-card px-4 py-2 shadow-sm">
                <img
                  src="/smkn1sragen.png"
                  alt="SMK Negeri 1 Sragen"
                  className="h-8 w-8 rounded"
                />
                <span className="text-sm font-medium text-foreground">
                  SMK Negeri 1 Sragen
                </span>
              </div>
            </div>
            <h1 className="mb-6 font-display text-5xl font-semibold tracking-tight lg:text-7xl">
              <span className="text-primary">Gurita</span>{" "}
              <span className="text-muted-foreground">—</span> Guru dan Cita
            </h1>
            <p className="mx-auto mb-10 max-w-xl text-lg text-muted-foreground">
              Platform pembelajaran digital SMK Negeri 1 Sragen dengan
              dukungan AI untuk membantu siswa memahami materi secara lebih
              terarah.
            </p>
            <div className="flex flex-col justify-center gap-4 sm:flex-row">
              {isAuthenticated ? (
                <Link to="/dashboard">
                  <Button
                    size="lg"
                    className="w-full bg-brass text-brass-foreground hover:bg-brass/90 sm:w-auto"
                  >
                    Ke Dashboard
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                </Link>
              ) : (
                <Link to="/login">
                  <Button
                    size="lg"
                    className="w-full bg-brass text-brass-foreground hover:bg-brass/90 sm:w-auto"
                  >
                    Masuk ke Akun
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Concentrations Section — the "eight tentacles" made honest and real */}
      <section className="py-12">
        <div className="container">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="font-display text-2xl font-semibold">
              Enam konsentrasi keahlian
            </h2>
            <p className="mt-3 text-muted-foreground">
              Kurikulum produktif untuk setiap jalur keahlian di SMK Negeri 1
              Sragen.
            </p>
          </div>
          <div className="mx-auto mt-8 flex max-w-3xl flex-wrap items-center justify-center gap-3">
            {concentrations.map((item) => (
              <div
                key={item.code}
                className="group relative flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 shadow-sm transition-colors hover:border-teal/50"
              >
                <span className="font-data text-sm font-medium text-teal">
                  {item.code}
                </span>
                <span className="text-sm text-muted-foreground">
                  {item.name}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-20">
        <div className="container">
          <div className="mb-12 text-center">
            <h2 className="mb-4 font-display text-3xl font-semibold">
              Fitur Unggulan
            </h2>
            <p className="mx-auto max-w-2xl text-muted-foreground">
              Dirancang untuk memberikan pengalaman belajar terbaik dengan
              teknologi modern dan kemudahan akses untuk semua siswa.
            </p>
          </div>
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {features.map((feature) => (
              <Card
                key={feature.title}
                className="border-border transition-colors hover:border-teal/50 hover:shadow-md"
              >
                <CardHeader>
                  <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-lg bg-secondary">
                    <feature.icon className="h-6 w-6 text-primary" />
                  </div>
                  <CardTitle className="font-display text-xl font-semibold">
                    {feature.title}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-base">
                    {feature.description}
                  </CardDescription>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* AI Section */}
      <section className="bg-secondary/60 py-20">
        <div className="container">
          <div className="grid items-center gap-12 lg:grid-cols-2">
            <div>
              <h2 className="mb-6 font-display text-3xl font-semibold">
                Asisten Belajar <span className="text-teal">Terarah</span>
              </h2>
              <p className="mb-8 text-muted-foreground">
                Asisten belajar membantu siswa memahami konsep yang sulit
                dengan penjelasan yang mudah dipahami, contoh nyata, dan
                latihan terbimbing.
              </p>
              <ul className="space-y-4">
                {[
                  "Penjelasan konsep dengan bahasa sederhana",
                  "Contoh soal dan pembahasan step-by-step",
                  "Latihan terbimbing dengan hints",
                  "Tersedia 24/7 untuk membantu belajar",
                ].map((item) => (
                  <li key={item} className="flex items-start">
                    <CheckCircle className="mr-3 mt-0.5 h-5 w-5 flex-shrink-0 text-teal" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="ink-glow rounded-xl border border-border bg-card p-8">
              <div className="mb-4 flex items-center gap-3">
                <Bot className="h-8 w-8 text-primary" />
                <span className="font-semibold">Asisten Belajar AI</span>
              </div>
              <div className="space-y-4">
                <div className="rounded-lg bg-muted p-4">
                  <p className="text-sm text-muted-foreground">
                    Tanya apa saja:
                  </p>
                  <p className="mt-2 font-data text-sm">
                    "Tolong jelaskan konsep inheritance dalam OOP"
                  </p>
                </div>
                <div className="rounded-lg bg-secondary p-4">
                  <p className="text-sm font-medium text-primary">Respons:</p>
                  <p className="mt-2 text-sm">
                    Inheritance adalah konsep dimana sebuah class dapat
                    mewarisi properti dan method dari class lain. Analoginya
                    seperti anak yang mewarisi sifat dari orang tuanya...
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="bg-primary py-20 text-primary-foreground">
        <div className="container text-center">
          <h2 className="mb-4 font-display text-3xl font-semibold">
            Siap Memulai Pembelajaran Digital?
          </h2>
          <p className="mx-auto mb-8 max-w-2xl text-primary-foreground/80">
            Platform pembelajaran terpadu untuk siswa dan guru SMK Negeri 1
            Sragen. Hubungi admin sekolah untuk mendapatkan akun.
          </p>
          <Link to="/login">
            <Button
              size="lg"
              className="bg-brass text-brass-foreground hover:bg-brass/90"
            >
              Masuk ke Akun
            </Button>
          </Link>
        </div>
      </section>
    </div>
  );
}
