import { useState, useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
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
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  User,
  Shield,
  Key,
  Smartphone,
  Clock,
  CheckCircle,
  AlertTriangle,
  Loader2,
  Save,
  Eye,
  EyeOff,
  Activity,
  Camera,
  Trash2,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useAuthStore } from "@/stores/authStore";
import { useToast } from "@/hooks/useToast";
import api from "@/lib/api";
import { toWIB } from "@/lib/utils";

interface UserProfile {
  id: string;
  name: string;
  email: string;
  phone?: string;
  avatar?: string;
  avatar_path?: string;
  roles: string[];
  email_verified_at: string | null;
  two_factor_enabled: boolean;
  created_at: string;
  last_login_at: string | null;
}

interface LoginHistory {
  id: string;
  ip_address: string;
  user_agent: string;
  successful: boolean;
  created_at: string;
}

interface TwoFactorSetup {
  manual_entry_key: string;
  otpauth_url: string;
  qr_code_data_uri: string;
}

export default function ProfilePage() {
  const { user } = useAuth();
  const location = useLocation();
  const setUser = useAuthStore((state) => state.setUser);
  const { toast } = useToast();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loginHistory, setLoginHistory] = useState<LoginHistory[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [activeTab, setActiveTab] = useState(
    new URLSearchParams(location.search).get("setup") === "2fa"
      ? "security"
      : "profile",
  );

  // Form states
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");

  // Password form
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [twoFactorSetup, setTwoFactorSetup] = useState<TwoFactorSetup | null>(
    null,
  );
  const [twoFactorOtp, setTwoFactorOtp] = useState("");
  const [twoFactorRecoveryCodes, setTwoFactorRecoveryCodes] = useState<
    string[]
  >([]);
  const [isUpdatingTwoFactor, setIsUpdatingTwoFactor] = useState(false);
  const [disableTwoFactorOpen, setDisableTwoFactorOpen] = useState(false);
  const [disableTwoFactorPassword, setDisableTwoFactorPassword] = useState("");
  const [disableTwoFactorOtp, setDisableTwoFactorOtp] = useState("");

  // Avatar upload
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  const startTwoFactorSetup = async () => {
    setIsUpdatingTwoFactor(true);
    try {
      const response = await api.post("/profile/2fa/setup");
      setTwoFactorSetup(response.data.data);
      setTwoFactorOtp("");
      setTwoFactorRecoveryCodes([]);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Setup 2FA gagal",
        description:
          error.response?.data?.message || "Tidak dapat memulai setup 2FA.",
      });
    } finally {
      setIsUpdatingTwoFactor(false);
    }
  };

  const confirmTwoFactorSetup = async () => {
    if (twoFactorOtp.trim().length < 6) {
      toast({
        variant: "destructive",
        title: "Kode OTP belum valid",
        description: "Masukkan kode OTP minimal 6 digit.",
      });
      return;
    }

    setIsUpdatingTwoFactor(true);
    try {
      const response = await api.post("/profile/2fa/confirm", {
        otp: twoFactorOtp.trim(),
      });
      const recoveryCodes = response.data.data.recovery_codes || [];
      setTwoFactorRecoveryCodes(recoveryCodes);
      setProfile((current) =>
        current ? { ...current, two_factor_enabled: true } : current,
      );
      if (user) {
        setUser({
          ...user,
          two_factor_enabled: true,
          requires_two_factor_setup: false,
        });
      }
      setTwoFactorSetup(null);
      setTwoFactorOtp("");
      toast({
        title: "2FA berhasil diaktifkan",
        description: "Simpan recovery code di tempat yang aman.",
      });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Konfirmasi 2FA gagal",
        description:
          error.response?.data?.message || "Kode OTP tidak dapat diverifikasi.",
      });
    } finally {
      setIsUpdatingTwoFactor(false);
    }
  };

  const disableTwoFactor = async () => {
    if (!disableTwoFactorPassword || disableTwoFactorOtp.trim().length < 6) {
      toast({
        variant: "destructive",
        title: "Verifikasi belum lengkap",
        description: "Masukkan password saat ini dan kode OTP aktif.",
      });
      return;
    }
    setIsUpdatingTwoFactor(true);
    try {
      await api.post("/profile/2fa/disable", {
        current_password: disableTwoFactorPassword,
        otp: disableTwoFactorOtp.trim(),
      });
      setProfile((current) =>
        current ? { ...current, two_factor_enabled: false } : current,
      );
      if (user) {
        setUser({
          ...user,
          two_factor_enabled: false,
          requires_two_factor_setup: user.roles.some((role) =>
            ["admin", "teacher"].includes(role),
          ),
        });
      }
      setDisableTwoFactorOpen(false);
      setDisableTwoFactorPassword("");
      setDisableTwoFactorOtp("");
      toast({
        title: "2FA dinonaktifkan",
        description:
          "Akun tetap dapat membaca dashboard, tetapi tindakan istimewa akan meminta aktivasi 2FA kembali.",
      });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "2FA tidak dapat dinonaktifkan",
        description: error?.getFirstError?.() || error?.message,
      });
    } finally {
      setIsUpdatingTwoFactor(false);
    }
  };

  useEffect(() => {
    fetchProfile();
    fetchLoginHistory();
  }, []);

  const fetchProfile = async () => {
    try {
      const response = await api.get("/auth/me");
      const data = response.data.data.user;
      setProfile(data);
      setName(data.name);
      setEmail(data.email);
      setPhone(data.phone || "");
    } catch {
      // Use auth context user as fallback
      if (user) {
        setProfile({
          id: user.id,
          name: user.name,
          email: user.email,
          roles: user.roles,
          email_verified_at: user.email_verified
            ? new Date().toISOString()
            : null,
          two_factor_enabled: user.two_factor_enabled,
          created_at: user.created_at,
          last_login_at: user.last_login_at || null,
        });
        setName(user.name);
        setEmail(user.email);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const fetchLoginHistory = async () => {
    try {
      const response = await api.get("/auth/login-history");
      const data = response.data?.data || [];
      setLoginHistory(Array.isArray(data) ? data : []);
    } catch {
      setLoginHistory([]);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file
    if (!file.type.startsWith("image/")) {
      toast({
        title: "Format tidak valid",
        description: "Pilih file gambar (JPEG, PNG, atau WebP)",
        variant: "destructive",
      });
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast({
        title: "File terlalu besar",
        description: "Maksimal ukuran file adalah 5MB",
        variant: "destructive",
      });
      return;
    }

    setIsUploadingAvatar(true);
    try {
      const formData = new FormData();
      formData.append("avatar", file);

      const response = await api.post("/profile/avatar", formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });

      // Update profile with new avatar
      setProfile((prev) =>
        prev ? { ...prev, avatar: response.data.data.avatar } : null,
      );
      if (user) {
        setUser({ ...user, avatar: response.data.data.avatar });
      }

      toast({
        title: "Avatar diperbarui",
        description: "Foto profil berhasil diunggah",
      });
    } catch (error: any) {
      toast({
        title: "Gagal mengunggah avatar",
        description: error.response?.data?.message || "Terjadi kesalahan",
        variant: "destructive",
      });
    } finally {
      setIsUploadingAvatar(false);
      // Reset file input
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleRemoveAvatar = async () => {
    setIsUploadingAvatar(true);
    try {
      await api.delete("/profile/avatar");
      setProfile((prev) => (prev ? { ...prev, avatar: undefined } : null));
      if (user) {
        setUser({ ...user, avatar: undefined });
      }
      toast({
        title: "Avatar dihapus",
        description: "Foto profil berhasil dihapus",
      });
    } catch (error: any) {
      toast({
        title: "Gagal menghapus avatar",
        description: error.response?.data?.message || "Terjadi kesalahan",
        variant: "destructive",
      });
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleUpdateProfile = async () => {
    setIsSaving(true);
    try {
      const response = await api.put("/profile", { name, phone });
      if (user) {
        setUser({
          ...user,
          name: response.data?.data?.name || name,
          phone: response.data?.data?.phone ?? phone,
          avatar: response.data?.data?.avatar || user.avatar,
        });
      }
      toast({
        title: "Profil diperbarui",
        description: "Perubahan profil berhasil disimpan.",
      });
      fetchProfile();
    } catch (error: any) {
      toast({
        title: "Gagal memperbarui profil",
        description: error.response?.data?.message || "Terjadi kesalahan",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleChangePassword = async () => {
    if (newPassword !== confirmPassword) {
      toast({
        title: "Password tidak cocok",
        description: "Password baru dan konfirmasi password harus sama.",
        variant: "destructive",
      });
      return;
    }

    if (newPassword.length < 8) {
      toast({
        title: "Password terlalu pendek",
        description: "Password minimal 8 karakter.",
        variant: "destructive",
      });
      return;
    }

    setIsChangingPassword(true);
    try {
      await api.put("/profile/password", {
        current_password: currentPassword,
        password: newPassword,
        password_confirmation: confirmPassword,
      });
      toast({
        title: "Password diubah",
        description: "Password berhasil diubah.",
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (error: any) {
      toast({
        title: "Gagal mengubah password",
        description: error.response?.data?.message || "Password saat ini salah",
        variant: "destructive",
      });
    } finally {
      setIsChangingPassword(false);
    }
  };

  const formatDate = (date: string | null) => {
    if (!date) return "-";
    return toWIB(date);
  };

  const parseUserAgent = (ua: string) => {
    if (ua.includes("Chrome")) return "Chrome";
    if (ua.includes("Firefox")) return "Firefox";
    if (ua.includes("Safari")) return "Safari";
    if (ua.includes("Edge")) return "Edge";
    return "Unknown Browser";
  };

  const setupRequested =
    new URLSearchParams(location.search).get("setup") === "2fa";
  const requiresTwoFactorSetup = Boolean(
    (user?.requires_two_factor_setup || setupRequested) &&
      profile?.two_factor_enabled !== true,
  );

  useEffect(() => {
    if (requiresTwoFactorSetup || setupRequested) {
      setActiveTab("security");
    }
  }, [requiresTwoFactorSetup, setupRequested]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Profil Saya</h1>
        <p className="text-muted-foreground">
          Kelola informasi profil dan keamanan akun Anda
        </p>
      </div>

      {requiresTwoFactorSetup && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>
            Role Anda wajib mengaktifkan autentikasi dua faktor. Selesaikan
            setup pada tab Keamanan sebelum membuka fitur guru atau admin.
          </AlertDescription>
        </Alert>
      )}

      <Tabs
        value={activeTab}
        onValueChange={setActiveTab}
        className="space-y-4"
      >
        <TabsList>
          <TabsTrigger value="profile">
            <User className="h-4 w-4 mr-2" />
            Profil
          </TabsTrigger>
          <TabsTrigger value="security">
            <Shield className="h-4 w-4 mr-2" />
            Keamanan
          </TabsTrigger>
          <TabsTrigger value="activity">
            <Activity className="h-4 w-4 mr-2" />
            Aktivitas
          </TabsTrigger>
        </TabsList>

        {/* Profile Tab */}
        <TabsContent value="profile" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <User className="h-5 w-5" />
                Informasi Profil
              </CardTitle>
              <CardDescription>Perbarui informasi profil Anda</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Avatar & Basic Info */}
              <div className="flex items-start gap-6">
                <div className="relative">
                  {profile?.avatar ? (
                    <img
                      src={profile.avatar}
                      alt={profile.name}
                      className="w-24 h-24 rounded-full object-cover"
                    />
                  ) : (
                    <div className="w-24 h-24 rounded-full bg-primary/10 flex items-center justify-center text-3xl font-bold text-primary">
                      {profile?.name.charAt(0).toUpperCase()}
                    </div>
                  )}
                  {/* Avatar upload overlay */}
                  <div className="absolute inset-0 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity">
                    <div className="absolute inset-0 bg-black/50 rounded-full" />
                    <div className="relative flex gap-1">
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-white hover:text-white hover:bg-white/20"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isUploadingAvatar}
                      >
                        {isUploadingAvatar ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Camera className="h-4 w-4" />
                        )}
                      </Button>
                      {profile?.avatar && (
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-white hover:text-white hover:bg-white/20"
                          onClick={handleRemoveAvatar}
                          disabled={isUploadingAvatar}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={handleAvatarUpload}
                  />
                </div>
                <div className="flex-1 space-y-1">
                  <h3 className="text-xl font-semibold">{profile?.name}</h3>
                  <p className="text-muted-foreground">{profile?.email}</p>
                  <div className="flex gap-2 mt-2">
                    {profile?.roles.map((role) => (
                      <Badge key={role} variant="secondary">
                        {role}
                      </Badge>
                    ))}
                    {profile?.email_verified_at && (
                      <Badge className="bg-green-500">
                        <CheckCircle className="h-3 w-3 mr-1" />
                        Terverifikasi
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground mt-2">
                    Hover foto untuk mengubah atau menghapus
                  </p>
                </div>
              </div>

              <Separator />

              {/* Edit Form */}
              <div className="grid gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="name">Nama Lengkap</Label>
                  <Input
                    id="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Masukkan nama lengkap"
                  />
                </div>

                <div className="grid gap-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    value={email}
                    disabled
                    className="bg-muted"
                  />
                  <p className="text-xs text-muted-foreground">
                    Email tidak dapat diubah. Hubungi admin jika perlu.
                  </p>
                </div>

                <div className="grid gap-2">
                  <Label htmlFor="phone">Nomor Telepon</Label>
                  <Input
                    id="phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Contoh: 081234567890"
                  />
                </div>

                <Button onClick={handleUpdateProfile} disabled={isSaving}>
                  {isSaving ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4 mr-2" />
                  )}
                  Simpan Perubahan
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Account Info */}
          <Card>
            <CardHeader>
              <CardTitle>Informasi Akun</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">ID Pengguna</span>
                  <code className="text-xs bg-muted px-2 py-1 rounded">
                    {profile?.id.substring(0, 8)}...
                  </code>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Bergabung Sejak</span>
                  <span>{formatDate(profile?.created_at || null)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Login Terakhir</span>
                  <span>{formatDate(profile?.last_login_at || null)}</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Security Tab */}
        <TabsContent value="security" className="space-y-4">
          {/* Change Password */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Key className="h-5 w-5" />
                Ubah Password
              </CardTitle>
              <CardDescription>
                Pastikan password Anda kuat dan unik
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-2">
                <Label htmlFor="currentPassword">Password Saat Ini</Label>
                <div className="relative">
                  <Input
                    id="currentPassword"
                    type={showCurrentPassword ? "text" : "password"}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Masukkan password saat ini"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="absolute right-0 top-0 h-full px-3"
                    onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                  >
                    {showCurrentPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="newPassword">Password Baru</Label>
                <div className="relative">
                  <Input
                    id="newPassword"
                    type={showNewPassword ? "text" : "password"}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimal 8 karakter"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="absolute right-0 top-0 h-full px-3"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                  >
                    {showNewPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="confirmPassword">
                  Konfirmasi Password Baru
                </Label>
                <Input
                  id="confirmPassword"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Ulangi password baru"
                />
              </div>

              <Button
                onClick={handleChangePassword}
                disabled={
                  isChangingPassword ||
                  !currentPassword ||
                  !newPassword ||
                  !confirmPassword
                }
              >
                {isChangingPassword ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Key className="h-4 w-4 mr-2" />
                )}
                Ubah Password
              </Button>
            </CardContent>
          </Card>

          {/* Two Factor */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Smartphone className="h-5 w-5" />
                Autentikasi Dua Faktor
              </CardTitle>
              <CardDescription>
                Tambahkan lapisan keamanan ekstra ke akun Anda
              </CardDescription>
            </CardHeader>
            <CardContent>
              {profile?.two_factor_enabled ? (
                <div className="space-y-4">
                  <Alert>
                    <CheckCircle className="h-4 w-4" />
                    <AlertDescription>
                      Autentikasi dua faktor sudah aktif pada akun Anda.
                    </AlertDescription>
                  </Alert>
                  <Button
                    variant="destructive"
                    disabled={isUpdatingTwoFactor}
                    onClick={() => setDisableTwoFactorOpen(true)}
                  >
                    <Trash2 className="mr-2 h-4 w-4" />
                    Nonaktifkan 2FA
                  </Button>
                </div>
              ) : (
                <Alert>
                  <AlertTriangle className="h-4 w-4" />
                  <AlertDescription>
                    Autentikasi dua faktor belum diaktifkan. Aktifkan untuk
                    keamanan tambahan.
                  </AlertDescription>
                </Alert>
              )}
              {!profile?.two_factor_enabled && !twoFactorSetup && (
                <Button
                  variant="outline"
                  className="mt-4"
                  disabled={isUpdatingTwoFactor}
                  onClick={startTwoFactorSetup}
                >
                  {isUpdatingTwoFactor ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Smartphone className="h-4 w-4 mr-2" />
                  )}
                  Aktifkan 2FA
                </Button>
              )}
              {twoFactorSetup && (
                <div className="mt-4 space-y-4">
                  <div className="rounded-lg border bg-muted/20 p-4">
                    <p className="font-medium">
                      1. Instal aplikasi autentikator
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Gunakan Google Authenticator atau aplikasi TOTP lain yang
                      tepercaya.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <a
                        href="https://play.google.com/store/apps/details?id=com.google.android.apps.authenticator2"
                        target="_blank"
                        rel="noreferrer"
                      >
                        <Button type="button" size="sm" variant="outline">
                          Google Play
                        </Button>
                      </a>
                      <a
                        href="https://apps.apple.com/app/google-authenticator/id388497605"
                        target="_blank"
                        rel="noreferrer"
                      >
                        <Button type="button" size="sm" variant="outline">
                          App Store
                        </Button>
                      </a>
                    </div>
                  </div>
                  <div className="grid gap-4 md:grid-cols-[220px_1fr] md:items-center">
                    <div className="rounded-lg border bg-white p-3">
                      <img
                        src={twoFactorSetup.qr_code_data_uri}
                        alt="QR code untuk mengaktifkan autentikasi dua faktor"
                        className="mx-auto aspect-square w-full max-w-[196px]"
                      />
                    </div>
                    <div className="space-y-2">
                      <p className="font-medium">2. Pindai QR code</p>
                      <p className="text-sm text-muted-foreground">
                        Buka aplikasi, pilih tambah akun, lalu pindai QR code.
                        Jika kamera tidak tersedia, masukkan kunci berikut.
                      </p>
                      <code className="block rounded bg-muted p-3 text-sm break-all">
                        {twoFactorSetup.manual_entry_key}
                      </code>
                    </div>
                  </div>
                  <p className="font-medium">3. Masukkan kode 6 digit</p>
                  <Input
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={twoFactorOtp}
                    onChange={(event) => setTwoFactorOtp(event.target.value)}
                    placeholder="Masukkan kode OTP"
                    maxLength={10}
                  />
                  <Button
                    onClick={confirmTwoFactorSetup}
                    disabled={isUpdatingTwoFactor}
                  >
                    {isUpdatingTwoFactor && (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    )}
                    Konfirmasi dan Aktifkan
                  </Button>
                </div>
              )}
              {twoFactorRecoveryCodes.length > 0 && (
                <Alert className="mt-4">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertDescription>
                    <p className="font-medium">
                      Simpan recovery code ini sekarang. Kode hanya ditampilkan
                      sekali dan dapat dipakai pada layar verifikasi login jika
                      aplikasi authenticator tidak dapat diakses.
                    </p>
                    <div className="mt-2 grid grid-cols-2 gap-1 font-mono text-xs">
                      {twoFactorRecoveryCodes.map((code) => (
                        <span key={code}>{code}</span>
                      ))}
                    </div>
                  </AlertDescription>
                </Alert>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Activity Tab */}
        <TabsContent value="activity" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock className="h-5 w-5" />
                Riwayat Login
              </CardTitle>
              <CardDescription>Login terakhir ke akun Anda</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {loginHistory.map((login) => (
                  <div
                    key={login.id}
                    className="flex items-center justify-between p-3 rounded-lg border"
                  >
                    <div className="flex items-center gap-3">
                      {login.successful ? (
                        <CheckCircle className="h-5 w-5 text-green-500" />
                      ) : (
                        <AlertTriangle className="h-5 w-5 text-red-500" />
                      )}
                      <div>
                        <p className="font-medium">
                          {login.successful ? "Login Berhasil" : "Login Gagal"}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {parseUserAgent(login.user_agent)} •{" "}
                          {login.ip_address}
                        </p>
                      </div>
                    </div>
                    <span className="text-sm text-muted-foreground">
                      {formatDate(login.created_at)}
                    </span>
                  </div>
                ))}

                {loginHistory.length === 0 && (
                  <p className="text-center text-muted-foreground py-4">
                    Tidak ada riwayat login
                  </p>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Active Sessions */}
          <Card>
            <CardHeader>
              <CardTitle>Sesi Aktif</CardTitle>
              <CardDescription>
                Perangkat yang sedang login ke akun Anda
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="p-4 rounded-lg border bg-green-50 dark:bg-green-950/20">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center">
                    <CheckCircle className="h-5 w-5 text-green-600" />
                  </div>
                  <div>
                    <p className="font-medium">Perangkat Ini</p>
                    <p className="text-sm text-muted-foreground">
                      Sesi aktif saat ini
                    </p>
                  </div>
                </div>
              </div>

              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="outline" className="w-full mt-4">
                    Logout dari Semua Perangkat
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>
                      Logout dari Semua Perangkat?
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                      Anda akan keluar dari semua perangkat termasuk perangkat
                      ini. Anda perlu login kembali.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Batal</AlertDialogCancel>
                    <AlertDialogAction className="bg-red-500 hover:bg-red-600">
                      Logout Semua
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <AlertDialog
        open={disableTwoFactorOpen}
        onOpenChange={setDisableTwoFactorOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Nonaktifkan autentikasi dua faktor?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Verifikasi dengan password dan kode OTP saat ini. Admin dan guru
              harus mengaktifkan kembali 2FA sebelum melakukan perubahan data.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Password saat ini</Label>
              <Input
                type="password"
                autoComplete="current-password"
                value={disableTwoFactorPassword}
                onChange={(event) =>
                  setDisableTwoFactorPassword(event.target.value)
                }
              />
            </div>
            <div className="space-y-2">
              <Label>Kode OTP</Label>
              <Input
                inputMode="numeric"
                autoComplete="one-time-code"
                value={disableTwoFactorOtp}
                onChange={(event) =>
                  setDisableTwoFactorOtp(
                    event.target.value.replace(/\D/g, "").slice(0, 8),
                  )
                }
              />
            </div>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isUpdatingTwoFactor}>
              Batal
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={isUpdatingTwoFactor}
              onClick={(event) => {
                event.preventDefault();
                void disableTwoFactor();
              }}
            >
              {isUpdatingTwoFactor && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Nonaktifkan 2FA
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
