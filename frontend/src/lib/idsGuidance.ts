export interface IdsGuidance {
  label: string;
  /** Plain-language explanation for non-technical staff (kepala sekolah, admin TU). */
  whatHappened: string;
  /** How urgent this is, in plain words — not just a severity badge. */
  urgency: string;
  steps: string[];
}

// Keyed by suspicious_activities.activity_type. Static, non-AI guidance so
// auditors always have a baseline response even when the AI insight panel
// is degraded or unavailable. whatHappened/urgency are written for a reader
// with no security background — a school admin, not an engineer.
const GUIDANCE: Record<string, IdsGuidance> = {
  brute_force: {
    label: "Brute Force / Percobaan Login Berulang",
    whatHappened:
      "Seseorang mencoba menebak password akun dengan mencoba login berkali-kali secara berturut-turut, seperti mencoba banyak kunci berbeda di satu pintu.",
    urgency:
      "Sedang-Tinggi. Sistem sudah otomatis mengunci akun setelah beberapa kali gagal, jadi akun aman untuk saat ini — tapi tetap perlu dicek siapa pelakunya.",
    steps: [
      "Konfirmasi akun terkait sudah terkunci otomatis oleh sistem lockout.",
      "Periksa apakah IP sumber juga menyerang akun lain (indikasi credential stuffing).",
      "Mitigasi: blokir IP sumber untuk sementara, terutama jika berasal dari luar rentang IP sekolah.",
      "Hubungi pemilik akun untuk konfirmasi dan sarankan penggantian password.",
      "Dokumentasikan pola waktu serangan untuk deteksi otomatisasi/bot.",
    ],
  },
  xss_attempt: {
    label: "Cross-Site Scripting (XSS)",
    whatHappened:
      "Ada yang mencoba menyisipkan kode/script tersembunyi ke dalam form isian (misalnya nama atau komentar), berharap kode itu ikut berjalan saat ditampilkan ke orang lain.",
    urgency:
      "Sedang-Tinggi. Sistem biasanya sudah memblokir/membersihkan input berbahaya, tapi perlu dicek apakah ada yang lolos tersimpan.",
    steps: [
      "Periksa endpoint/field yang menjadi target — pastikan input tersebut disanitasi di backend.",
      "Cek apakah payload sempat tersimpan ke database (stored XSS) — jika ya, bersihkan data yang terkontaminasi.",
      "Mitigasi: blokir IP jika payload jelas berbahaya dan berulang.",
      "Verifikasi header Content-Security-Policy sudah aktif dengan benar.",
    ],
  },
  sql_injection_attempt: {
    label: "SQL Injection",
    whatHappened:
      "Ada yang mencoba menyisipkan perintah database ke dalam form isian, berharap bisa membaca, mengubah, atau menghapus data langsung dari database sekolah (data siswa, nilai, dll).",
    urgency:
      "Tinggi. Ini upaya mengakses data secara ilegal — perlu dicek segera apakah ada data yang bocor atau berubah.",
    steps: [
      "Segera identifikasi query/endpoint yang menjadi target dan pastikan menggunakan parameter binding (bukan string concatenation).",
      "Periksa log database untuk query anomali di jam yang sama.",
      "Mitigasi: blokir IP sumber, terutama jika payload menunjukkan usaha ekstraksi data (UNION SELECT, information_schema).",
      "Audit tabel sensitif (users, security_events) untuk indikasi akses tidak sah.",
    ],
  },
  command_injection: {
    label: "Command Injection",
    whatHappened:
      "Ada yang mencoba menjalankan perintah komputer langsung di server (seolah mengetik perintah di Command Prompt), yang berpotensi mengambil alih server sepenuhnya.",
    urgency:
      "Tinggi — paling berbahaya. Jangan tunda, blokir dan periksa server segera.",
    steps: [
      "Prioritas tinggi — periksa apakah ada proses/file mencurigakan di server dalam rentang waktu serangan.",
      "Mitigasi segera: blokir IP sumber tanpa menunggu approval tambahan.",
      "Audit endpoint yang menjadi target untuk memastikan tidak ada pemanggilan shell/system() dari input pengguna.",
      "Rotasi kredensial server jika ada indikasi command sempat berhasil dieksekusi.",
    ],
  },
  path_traversal: {
    label: "Path Traversal",
    whatHappened:
      "Ada yang mencoba mengakses file di luar folder yang seharusnya (misalnya mencoba membuka file konfigurasi rahasia server lewat trik alamat/URL).",
    urgency:
      "Sedang-Tinggi. Berpotensi membocorkan file sensitif jika berhasil.",
    steps: [
      "Periksa apakah ada akses file di luar direktori yang diizinkan (../../ pada log akses).",
      "Pastikan endpoint upload/download membatasi path secara ketat (whitelist, bukan blacklist).",
      "Mitigasi: blokir IP jika percobaan berulang.",
    ],
  },
  ssrf_attempt: {
    label: "Server-Side Request Forgery (SSRF)",
    whatHappened:
      "Ada yang mencoba memaksa server sekolah mengirim permintaan ke alamat internal/tersembunyi yang seharusnya tidak bisa diakses dari luar.",
    urgency: "Sedang-Tinggi. Bisa jadi jalan masuk ke sistem internal lain.",
    steps: [
      "Periksa endpoint yang menerima URL/host dari input pengguna (mis. webhook, image proxy).",
      "Pastikan akses ke IP internal/metadata cloud (169.254.169.254) diblokir di level jaringan.",
      "Mitigasi: blokir IP sumber, audit apakah ada respons balik yang bocor ke penyerang.",
    ],
  },
  template_injection: {
    label: "Template Injection",
    whatHappened:
      "Mirip XSS, tapi mencoba menyisipkan kode ke bagian template/tampilan website agar dieksekusi oleh server, bukan cuma browser pengunjung.",
    urgency: "Sedang-Tinggi.",
    steps: [
      "Identifikasi field yang di-render sebagai template — pastikan input pengguna tidak pernah dieval sebagai kode.",
      "Periksa apakah ada eksekusi kode di sisi server akibat payload ini.",
      "Mitigasi: blokir IP sumber.",
    ],
  },
  xxe_attempt: {
    label: "XML External Entity (XXE)",
    whatHappened:
      "Ada yang mengirim file XML yang dirancang khusus untuk membaca file rahasia di server lewat celah cara server memproses XML.",
    urgency: "Tinggi. Bisa membocorkan file sistem.",
    steps: [
      "Pastikan parser XML menonaktifkan resolusi external entity secara default.",
      "Periksa apakah ada file lokal yang berhasil dibaca melalui payload ini.",
      "Mitigasi: blokir IP sumber, prioritas tinggi karena XXE bisa membocorkan file sistem.",
    ],
  },
  prompt_injection_attempt: {
    label: "AI Prompt Injection",
    whatHappened:
      "Ada yang mencoba \"menipu\" asisten AI di aplikasi (misalnya AI Assistant belajar) agar mengabaikan aturan dan melakukan/mengatakan hal yang seharusnya tidak boleh.",
    urgency: "Rendah-Sedang, kecuali berulang dari sumber yang sama.",
    steps: [
      "Periksa log percakapan AI Assistant terkait untuk memastikan tidak ada kebijakan yang berhasil dilanggar.",
      "Pastikan system prompt/guardrail AI tidak terekspos dalam respons.",
      "Tidak perlu blokir otomatis kecuali disertai pola penyalahgunaan lain (mis. berulang dari IP yang sama).",
    ],
  },
  csrf_token_mismatch: {
    label: "CSRF Token Mismatch",
    whatHappened:
      "Ada permintaan yang datang tanpa \"tiket keamanan\" (token) yang seharusnya menyertai setiap aksi penting — bisa jadi pengguna biasa yang sesinya kedaluwarsa, atau percobaan pemalsuan aksi dari situs lain.",
    urgency: "Rendah, kecuali pola berulang pada endpoint sensitif.",
    steps: [
      "Periksa apakah ini kesalahan pengguna (sesi kedaluwarsa) atau percobaan pemalsuan permintaan sungguhan.",
      "Jika berulang dari IP/UA yang sama untuk endpoint sensitif, pertimbangkan mitigasi.",
    ],
  },
  unauthorized_access: {
    label: "Akses Tidak Sah",
    whatHappened:
      "Ada yang mencoba membuka halaman atau data yang bukan haknya (misalnya siswa mencoba mengakses halaman khusus admin).",
    urgency: "Sedang-Tinggi, tergantung data yang coba diakses.",
    steps: [
      "Periksa akun yang terlibat dan endpoint yang diakses — konfirmasi apakah ini percobaan eskalasi hak akses.",
      "Audit permission/role akun terkait.",
      "Mitigasi: blokir IP jika berasal dari luar, atau nonaktifkan sesi jika akun terkompromi.",
    ],
  },
  session_anomaly: {
    label: "Anomali Sesi",
    whatHappened:
      "Akun yang sedang login tiba-tiba terdeteksi dari perangkat/lokasi yang berbeda drastis dari biasanya — bisa jadi akunnya dipakai orang lain (dibajak).",
    urgency: "Sedang-Tinggi. Perlu konfirmasi cepat ke pemilik akun.",
    steps: [
      "Bandingkan IP/User-Agent sebelum dan sesudah perubahan — indikasi pembajakan sesi (session hijacking).",
      "Hubungi pengguna untuk konfirmasi aktivitas, sarankan logout paksa dan ganti password jika mencurigakan.",
    ],
  },
  file_upload_blocked: {
    label: "Upload File Berbahaya",
    whatHappened:
      "Ada yang mencoba mengunggah file yang berpotensi berbahaya (misalnya file program, bukan dokumen/gambar biasa) — sistem sudah menolaknya secara otomatis.",
    urgency: "Rendah-Sedang. Sudah diblokir otomatis, tapi baik untuk dipantau.",
    steps: [
      "Periksa jenis file yang dicoba diunggah dan endpoint tujuannya.",
      "Pastikan validasi MIME type dan magic bytes tetap aktif.",
      "Mitigasi: blokir IP jika percobaan berulang dengan jenis file berbahaya (mis. .php, .exe).",
    ],
  },
  rate_limit_exceeded: {
    label: "Rate Limit Terlampaui",
    whatHappened:
      "Satu sumber mengirim permintaan dalam jumlah sangat banyak dalam waktu singkat — bisa jadi robot/script otomatis, atau sekadar penggunaan wajar yang kebetulan padat.",
    urgency: "Rendah, biasanya tidak berbahaya sendirian.",
    steps: [
      "Periksa apakah ini traffic sah (mis. integrasi otomatis) atau percobaan scraping/DoS ringan.",
      "Mitigasi hanya jika pola menunjukkan penyalahgunaan yang disengaja.",
    ],
  },
};

const DEFAULT_GUIDANCE: IdsGuidance = {
  label: "Aktivitas Mencurigakan",
  whatHappened:
    "Sistem mendeteksi pola yang tidak biasa pada permintaan yang masuk, tapi belum bisa dipastikan jenis ancamannya secara spesifik.",
  urgency: "Perlu ditinjau manual untuk menentukan tingkat risikonya.",
  steps: [
    "Periksa detail payload dan endpoint yang terlibat untuk memahami jenis ancaman.",
    "Bandingkan dengan alert lain dari IP/user yang sama untuk melihat pola serangan.",
    "Gunakan aksi Mitigate untuk memblokir IP jika risiko tinggi, atau Resolve/False Positive setelah investigasi selesai.",
  ],
};

export function getIdsGuidance(activityType: string): IdsGuidance {
  return GUIDANCE[activityType] ?? DEFAULT_GUIDANCE;
}
