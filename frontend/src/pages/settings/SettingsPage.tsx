import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Loader2,
  Monitor,
  Moon,
  Palette,
  Save,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/useToast";
import { readTheme, saveTheme, type Theme } from "@/lib/theme";

export default function SettingsPage() {
  const { toast } = useToast();
  const [savedTheme, setSavedTheme] = useState<Theme>(() => readTheme());
  const [theme, setTheme] = useState<Theme>(() => readTheme());
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = () => {
    setIsSaving(true);
    try {
      saveTheme(theme);
      setSavedTheme(theme);
      toast({
        title: "Tema disimpan",
        description: "Tema berlaku untuk perangkat dan browser ini.",
      });
    } catch {
      toast({
        title: "Gagal menyimpan tema",
        description: "Penyimpanan browser tidak tersedia.",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = () => {
    setTheme("system");
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Pengaturan</h1>
          <p className="text-muted-foreground">
            Preferensi perangkat yang benar-benar didukung aplikasi.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={handleReset}
            disabled={theme === "system"}
          >
            Gunakan Sistem
          </Button>
          <Button
            onClick={handleSave}
            disabled={isSaving || theme === savedTheme}
          >
            {isSaving ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-2 h-4 w-4" />
            )}
            Simpan
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Palette className="h-5 w-5" />
            Tampilan
          </CardTitle>
          <CardDescription>
            Tema disimpan lokal karena tidak memerlukan sinkronisasi akun.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <Label htmlFor="theme">Tema</Label>
              <p className="text-sm text-muted-foreground">
                Pilih terang, gelap, atau ikuti pengaturan sistem.
              </p>
            </div>
            <Select
              value={theme}
              onValueChange={(value: Theme) => setTheme(value)}
            >
              <SelectTrigger id="theme" className="w-full sm:w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="light">
                  <span className="flex items-center gap-2">
                    <Sun className="h-4 w-4" /> Terang
                  </span>
                </SelectItem>
                <SelectItem value="dark">
                  <span className="flex items-center gap-2">
                    <Moon className="h-4 w-4" /> Gelap
                  </span>
                </SelectItem>
                <SelectItem value="system">
                  <span className="flex items-center gap-2">
                    <Monitor className="h-4 w-4" /> Sistem
                  </span>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5" />
            Akun dan Keamanan
          </CardTitle>
          <CardDescription>
            Profil, kata sandi, avatar, riwayat login, dan autentikasi dua
            faktor dikelola pada halaman Profil.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline">
            <Link to="/profile">Buka Profil dan Keamanan</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
