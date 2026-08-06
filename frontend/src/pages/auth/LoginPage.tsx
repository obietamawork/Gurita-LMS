import { useEffect, useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useToast } from "@/hooks/useToast";
import { Loader2, Eye, EyeOff } from "lucide-react";

const loginSchema = z.object({
  email: z.string().email("Email tidak valid"),
  password: z.string().min(1, "Password wajib diisi"),
});

type LoginForm = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, verifyTwoFactor, isAuthenticated } = useAuth();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [twoFactorChallengeId, setTwoFactorChallengeId] = useState("");
  const [otp, setOtp] = useState("");
  const [useRecoveryCode, setUseRecoveryCode] = useState(false);

  const from = (location.state as any)?.from?.pathname || "/dashboard";

  useEffect(() => {
    if (isAuthenticated) {
      navigate("/dashboard", { replace: true });
    }
  }, [isAuthenticated, navigate]);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (data: LoginForm) => {
    setIsLoading(true);
    try {
      const loginResult = await login(data.email, data.password);

      if (loginResult.requires2FA && loginResult.challengeId) {
        setTwoFactorChallengeId(loginResult.challengeId);
        toast({
          title: "Verifikasi dua faktor diperlukan",
          description: "Masukkan kode OTP dari aplikasi autentikator Anda.",
        });
        return;
      }

      toast({
        title: "Login berhasil",
        description: loginResult.requires2FASetup
          ? "Aktivasi 2FA wajib diselesaikan sebelum fitur akun istimewa dapat digunakan."
          : "Selamat datang kembali!",
      });
      navigate(from, { replace: true });
    } catch (error: any) {
      const message =
        error.response?.data?.message || "Login gagal. Silakan coba lagi.";
      toast({
        variant: "destructive",
        title: "Login gagal",
        description: message,
      });
    } finally {
      setIsLoading(false);
    }
  };

  const onVerifyTwoFactor = async () => {
    const code = otp.trim();
    const valid = useRecoveryCode ? code.length >= 8 : /^\d{6}$/.test(code);
    if (!twoFactorChallengeId || !valid) {
      toast({
        variant: "destructive",
        title: useRecoveryCode
          ? "Kode pemulihan belum valid"
          : "Kode OTP belum valid",
        description: useRecoveryCode
          ? "Masukkan satu kode pemulihan yang tersimpan saat aktivasi 2FA."
          : "Masukkan kode OTP 6 digit dari aplikasi autentikator.",
      });
      return;
    }

    setIsLoading(true);
    try {
      await verifyTwoFactor(twoFactorChallengeId, code, useRecoveryCode);
      toast({
        title: "Verifikasi berhasil",
        description: "Autentikasi dua faktor berhasil.",
      });
      navigate(from, { replace: true });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Verifikasi gagal",
        description:
          error.response?.data?.message ||
          `${useRecoveryCode ? "Kode pemulihan" : "Kode OTP"} tidak valid atau challenge telah kedaluwarsa.`,
      });
    } finally {
      setIsLoading(false);
    }
  };

  if (isAuthenticated) {
    return null;
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center py-12 px-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="flex justify-center mb-4">
            <img
              src="/gurita-logo.png"
              alt="Gurita"
              className="h-24 w-24 rounded-2xl"
            />
          </div>
          <CardTitle className="text-2xl">Gurita</CardTitle>
          <CardDescription>
            Masuk ke akun Anda untuk melanjutkan belajar di SMK Negeri 1 Sragen
          </CardDescription>
        </CardHeader>
        {twoFactorChallengeId ? (
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="otp">
                {useRecoveryCode ? "Kode Pemulihan" : "Kode OTP"}
              </Label>
              <Input
                id="otp"
                inputMode={useRecoveryCode ? "text" : "numeric"}
                autoComplete={useRecoveryCode ? "off" : "one-time-code"}
                value={otp}
                onChange={(event) => setOtp(event.target.value)}
                placeholder={useRecoveryCode ? "ABCD-1234" : "123456"}
                maxLength={useRecoveryCode ? 64 : 6}
              />
              <p className="text-xs text-muted-foreground">
                {useRecoveryCode
                  ? "Setiap kode pemulihan hanya dapat dipakai satu kali."
                  : "Buka aplikasi Google Authenticator atau aplikasi autentikator Anda."}
              </p>
            </div>
            <Button
              type="button"
              className="w-full"
              disabled={isLoading}
              onClick={onVerifyTwoFactor}
            >
              {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {useRecoveryCode ? "Gunakan Kode Pemulihan" : "Verifikasi OTP"}
            </Button>
            <Button
              type="button"
              variant="link"
              className="w-full"
              disabled={isLoading}
              onClick={() => {
                setUseRecoveryCode((current) => !current);
                setOtp("");
              }}
            >
              {useRecoveryCode
                ? "Gunakan kode dari aplikasi autentikator"
                : "Tidak bisa membuka authenticator? Gunakan kode pemulihan"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="w-full"
              onClick={() => {
                setTwoFactorChallengeId("");
                setOtp("");
                setUseRecoveryCode(false);
              }}
            >
              Kembali ke login
            </Button>
          </CardContent>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)}>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="nama@email.com"
                  {...register("email")}
                  disabled={isLoading}
                />
                {errors.email && (
                  <p className="text-sm text-destructive">
                    {errors.email.message}
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="••••••••"
                    {...register("password")}
                    disabled={isLoading}
                  />
                  <button
                    type="button"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
                {errors.password && (
                  <p className="text-sm text-destructive">
                    {errors.password.message}
                  </p>
                )}
              </div>
            </CardContent>
            <CardFooter className="flex flex-col space-y-4">
              <Button type="submit" className="w-full" disabled={isLoading}>
                {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Masuk
              </Button>
              <p className="text-sm text-center text-muted-foreground">
                Hubungi admin sekolah jika belum memiliki akun
              </p>
            </CardFooter>
          </form>
        )}
      </Card>
    </div>
  );
}
