import { Button } from "@/components/ui/button";
import { RefreshCw, Home, AlertTriangle } from "lucide-react";
import { Link } from "react-router-dom";

export default function ServerErrorPage() {
  const handleRefresh = () => {
    window.location.reload();
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-background to-muted/20">
      <div className="text-center max-w-md mx-auto px-4">
        <div className="w-24 h-24 bg-orange-100 dark:bg-orange-900/20 rounded-full flex items-center justify-center mx-auto mb-6">
          <AlertTriangle className="h-12 w-12 text-orange-500" />
        </div>
        <h1 className="text-6xl font-bold text-orange-500">500</h1>
        <h2 className="text-2xl font-semibold mt-4">
          Terjadi Kesalahan Server
        </h2>
        <p className="text-muted-foreground mt-2 mb-8">
          Maaf, terjadi kesalahan pada server kami. Tim teknis telah diberitahu
          dan sedang bekerja untuk memperbaikinya.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Button variant="outline" onClick={handleRefresh}>
            <RefreshCw className="mr-2 h-4 w-4" />
            Coba Lagi
          </Button>
          <Link to="/">
            <Button>
              <Home className="mr-2 h-4 w-4" />
              Beranda
            </Button>
          </Link>
        </div>
        <p className="text-xs text-muted-foreground mt-8">
          Kode Error: ERR_500_INTERNAL
        </p>
      </div>
    </div>
  );
}
