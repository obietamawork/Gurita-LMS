import { Button } from "@/components/ui/button";
import { RefreshCw, Home, WifiOff } from "lucide-react";
import { Link } from "react-router-dom";
import { useState, useEffect } from "react";

export default function OfflinePage() {
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const handleRetry = () => {
    if (isOnline) {
      window.location.reload();
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-background to-muted/20">
      <div className="text-center max-w-md mx-auto px-4">
        <div className="w-24 h-24 bg-gray-100 dark:bg-gray-800 rounded-full flex items-center justify-center mx-auto mb-6">
          <WifiOff className="h-12 w-12 text-gray-500" />
        </div>
        <h2 className="text-2xl font-semibold">Tidak Ada Koneksi Internet</h2>
        <p className="text-muted-foreground mt-2 mb-8">
          Sepertinya Anda sedang offline. Periksa koneksi internet Anda dan coba
          lagi.
        </p>

        {isOnline && (
          <div className="mb-4 p-3 bg-green-100 dark:bg-green-900/20 rounded-lg text-green-700 dark:text-green-400 text-sm">
            ✓ Koneksi tersambung kembali
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Button variant="outline" onClick={handleRetry} disabled={!isOnline}>
            <RefreshCw className="mr-2 h-4 w-4" />
            {isOnline ? "Muat Ulang" : "Menunggu koneksi..."}
          </Button>
        </div>

        <div className="mt-8 text-sm text-muted-foreground">
          <p>Tips:</p>
          <ul className="list-disc list-inside mt-2 text-left">
            <li>Periksa koneksi WiFi atau data seluler</li>
            <li>Coba matikan dan nyalakan ulang WiFi</li>
            <li>Pastikan tidak dalam mode pesawat</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
