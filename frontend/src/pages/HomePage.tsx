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
  GraduationCap,
  Bot,
  Users,
  BookOpen,
  ClipboardCheck,
  ArrowRight,
  CheckCircle,
  School,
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
    icon: School,
    title: "Berbasis Konsentrasi Keahlian",
    description:
      "8 konsentrasi keahlian SMK lengkap dengan mata pelajaran produktif dan kurikulum merdeka.",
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

export default function HomePage() {
  const { isAuthenticated } = useAuth();

  return (
    <div>
      {/* Hero Section */}
      <section className="relative py-20 lg:py-32 bg-gradient-to-b from-primary/5 to-background">
        <div className="container">
          <div className="max-w-3xl mx-auto text-center">
            <div className="flex justify-center mb-6">
              <div className="flex items-center gap-3 px-4 py-2 bg-primary/10 rounded-full">
                <img
                  src="/smkn1sragen.png"
                  alt="SMK Negeri 1 Sragen"
                  className="h-8 w-8 rounded"
                />
                <span className="text-sm font-medium text-primary">
                  SMK Negeri 1 Sragen
                </span>
              </div>
            </div>
            <h1 className="text-4xl lg:text-6xl font-bold tracking-tight mb-6">
              <span className="text-primary">Gurita</span> - Guru dan Cita
            </h1>
            <p className="text-xl text-muted-foreground mb-8">
              Platform pembelajaran digital SMK Negeri 1 Sragen dengan dukungan
              AI untuk membantu siswa memahami materi secara lebih terarah.
            </p>
            <div className="flex flex-col sm:flex-row justify-center gap-4">
              {isAuthenticated ? (
                <Link to="/dashboard">
                  <Button size="lg" className="w-full sm:w-auto">
                    Ke Dashboard
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                </Link>
              ) : (
                <Link to="/login">
                  <Button size="lg" className="w-full sm:w-auto">
                    Masuk ke Akun
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="py-20">
        <div className="container">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold mb-4">Fitur Unggulan</h2>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              Dirancang untuk memberikan pengalaman belajar terbaik dengan
              teknologi modern dan kemudahan akses untuk semua siswa.
            </p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((feature) => (
              <Card
                key={feature.title}
                className="border-2 hover:border-primary/50 transition-colors"
              >
                <CardHeader>
                  <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center mb-4">
                    <feature.icon className="h-6 w-6 text-primary" />
                  </div>
                  <CardTitle className="text-xl">{feature.title}</CardTitle>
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
      <section className="py-20 bg-muted/50">
        <div className="container">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div>
              <h2 className="text-3xl font-bold mb-6">
                Asisten Belajar <span className="text-primary">Terarah</span>
              </h2>
              <p className="text-muted-foreground mb-8">
                Asisten belajar membantu siswa memahami konsep yang sulit dengan
                penjelasan yang mudah dipahami, contoh nyata, dan latihan
                terbimbing.
              </p>
              <ul className="space-y-4">
                {[
                  "Penjelasan konsep dengan bahasa sederhana",
                  "Contoh soal dan pembahasan step-by-step",
                  "Latihan terbimbing dengan hints",
                  "Tersedia 24/7 untuk membantu belajar",
                ].map((item) => (
                  <li key={item} className="flex items-start">
                    <CheckCircle className="h-5 w-5 text-green-500 mr-3 mt-0.5 flex-shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="bg-card rounded-lg border p-8">
              <div className="flex items-center gap-3 mb-4">
                <Bot className="h-8 w-8 text-primary" />
                <span className="font-semibold">Asisten Belajar AI</span>
              </div>
              <div className="space-y-4">
                <div className="bg-muted rounded-lg p-4">
                  <p className="text-sm text-muted-foreground">
                    Tanya apa saja:
                  </p>
                  <p className="mt-2">
                    "Tolong jelaskan konsep inheritance dalam OOP"
                  </p>
                </div>
                <div className="bg-primary/10 rounded-lg p-4">
                  <p className="text-sm font-medium text-primary">Respons:</p>
                  <p className="mt-2 text-sm">
                    Inheritance adalah konsep dimana sebuah class dapat mewarisi
                    properti dan method dari class lain. Analoginya seperti anak
                    yang mewarisi sifat dari orang tuanya...
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 bg-primary text-primary-foreground">
        <div className="container text-center">
          <h2 className="text-3xl font-bold mb-4">
            Siap Memulai Pembelajaran Digital?
          </h2>
          <p className="text-primary-foreground/80 mb-8 max-w-2xl mx-auto">
            Platform pembelajaran terpadu untuk siswa dan guru SMK Negeri 1
            Sragen. Hubungi admin sekolah untuk mendapatkan akun.
          </p>
          <Link to="/login">
            <Button size="lg" variant="secondary">
              Masuk ke Akun
            </Button>
          </Link>
        </div>
      </section>
    </div>
  );
}
