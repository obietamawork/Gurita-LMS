# Uji Blackbox

## Tujuan dan Batasan

Uji blackbox memverifikasi bahwa setiap fitur berperilaku sesuai spesifikasi
melalui input dan output yang teramati, tanpa memeriksa kode di dalamnya.
Pengujian ini **bukan** pengujian keamanan/penetrasi. Ketahanan terhadap
serangan (SQL injection, XSS, brute force, dsb.) sudah diuji dan didokumentasikan
terpisah di `docs/SECURITY.md` dan evidence IDS pada `docs/RESEARCH.md`; jangan
menduplikasi cakupan itu di sini.

Skenario disusun per role (admin, teacher, student, auditor) mengikuti scope
produk di `docs/PROJECT.md`. Setiap skenario diuji dengan akun nyata pada
lingkungan yang stabil (staging atau production setelah rilis), dicatat dengan
tanggal dan penguji, dan disimpan sebagai bukti yang dapat ditelusuri ulang.

## Metode

Equivalence partitioning: setiap fungsi diuji dengan data valid dan tidak
valid untuk memastikan sistem menerima kasus yang benar dan menolak kasus yang
salah dengan pesan yang sesuai. Kolom `Status` diisi **Valid** jika hasil
aktual sama dengan hasil yang diharapkan, atau **Tidak Valid** jika berbeda.
Setiap baris Tidak Valid wajib dicatat sebagai temuan (lihat
`docs/PROJECT.md#current-engineering-gaps` untuk gap yang sudah diketahui
sebelum menguji ulang).

## Template Kasus Uji

| No | Modul | Role | Skenario Pengujian | Langkah | Data Uji | Hasil yang Diharapkan | Hasil Aktual | Status |
| -- | ----- | ---- | ------------------- | ------- | -------- | ---------------------- | ------------- | ------ |
|    |       |      |                      |         |          |                         |               |        |

## Cakupan Skenario per Role

### Autentikasi (lintas role)

- Login dengan kredensial valid/tidak valid.
- Setup dan verifikasi 2FA (wajib untuk admin dan auditor).
- Login ditolak saat 2FA aktif tapi belum diverifikasi.
- Logout dan invalidasi sesi.
- Ubah password saat sudah login (`PUT /profile/password`). **Tidak ada**
  reset password mandiri via email (tidak ada route backend maupun UI untuk
  itu) — alur resminya admin mereset password pengguna lewat panel admin.

### Admin

- Kelola pengguna (buat, edit, aktifkan/nonaktifkan, blokir, arsipkan, batch action).
- Kelola struktur akademik (departemen, jenjang, kelas, tahun ajaran, promosi kelas).
- Import siswa dari Excel/CSV, termasuk pemetaan kolom dan preview konflik.
- Kelola kursus (buat, edit, arsipkan, ubah kelas yang diampu).
- Lihat dan ekspor log audit.
- Kelola akun admin/auditor lewat direktori akun umum.

### Teacher

- Buat/edit kursus, modul, lesson, kuis, tugas.
- Review Center: menilai tugas, melihat gradebook per modul.
- Analitik kursus.
- Akses AI Assistant untuk bantuan pembuatan konten.

### Student

- Melihat dan mendaftar kursus.
- Mengikuti lesson, mengerjakan kuis, mengumpulkan tugas.
- Melihat progres dan riwayat pembelajaran (termasuk kursus yang sudah selesai).
- Akses AI Assistant dengan batasan role student.

### Auditor

- IDS Center: melihat alert, riwayat deteksi.
- Alur aksi IDS: resolve, mitigate, block, unblock, ekspor log.
- Security Logs dan Active Sessions.
- Akses view-only sesuai permission role auditor (tidak bisa mengubah data LMS).

## Rencana Kasus Uji

Kasus uji konkret di bawah ini diturunkan dari cakupan skenario per role di
atas, disusun agar dapat dieksekusi dan diisi langsung (kolom Hasil Aktual
dan Status) terhadap lingkungan yang berjalan (lokal/staging/production).
Setiap baris bertipe valid mewakili jalur normal (equivalence partitioning
kelas valid); baris yang ditandai *(invalid)* mewakili kelas data
tidak valid yang wajib ditolak sistem dengan pesan yang sesuai.

| No | Modul | Role | Skenario Pengujian | Langkah | Data Uji | Hasil yang Diharapkan | Hasil Aktual | Status |
| -- | ----- | ---- | ------------------- | ------- | -------- | ---------------------- | ------------- | ------ |
| 1 | Autentikasi | Admin | Login kredensial valid | Buka halaman login, isi email/password admin, submit | Akun admin aktif | Redirect ke dashboard admin | | |
| 2 | Autentikasi | Teacher | Login kredensial valid | Sama seperti di atas, akun guru | Akun guru aktif | Redirect ke dashboard guru | | |
| 3 | Autentikasi | Student | Login kredensial valid | Sama seperti di atas, akun siswa | Akun siswa aktif | Redirect ke dashboard siswa | | |
| 4 | Autentikasi | Auditor | Login kredensial valid | Sama seperti di atas, akun auditor | Akun auditor aktif | Redirect ke dashboard/IDS Center | | |
| 5 | Autentikasi | Semua | Login password salah *(invalid)* | Isi email valid, password salah, submit | Email terdaftar, password acak | Ditolak, pesan error, tetap di halaman login | | |
| 6 | Autentikasi | Semua | Login email tidak terdaftar *(invalid)* | Isi email tidak terdaftar, submit | Email acak | Ditolak, pesan error generik (tidak bocorkan email valid/tidak) | | |
| 7 | Autentikasi | Admin | Setup 2FA | Buka pengaturan 2FA, scan/isi secret, verifikasi kode | Aplikasi authenticator | 2FA aktif, kode benar diterima | | |
| 8 | Autentikasi | Admin | Verifikasi 2FA kode salah *(invalid)* | Masukkan kode OTP salah saat challenge | Kode acak 6 digit | Ditolak, tetap di halaman challenge | | |
| 9 | Autentikasi | Admin/Auditor | Login dengan 2FA aktif belum diverifikasi | Login lalu jangan selesaikan challenge, coba akses fitur privileged write | Akun dengan 2FA required belum setup | Dashboard read-only dapat dilihat, aksi privileged write diblokir | | |
| 10 | Autentikasi | Semua | Logout dan invalidasi sesi | Klik logout, lalu coba akses URL dashboard langsung | Sesi aktif | Redirect ke login, akses ditolak | | |
| 11 | Autentikasi | Semua | Ubah password saat sudah login | Buka tab Keamanan di profil, isi password lama + baru, submit | Akun aktif, password lama benar | Password baru tersimpan, berhasil dipakai login ulang | | |
| 12 | Manajemen Pengguna | Admin | Buat pengguna baru | Isi form user baru (guru) dengan data valid, submit | Data guru valid, email unik | User tersimpan, muncul di daftar | | |
| 13 | Manajemen Pengguna | Admin | Buat pengguna email duplikat *(invalid)* | Isi form user baru dengan email yang sudah ada | Email sudah terdaftar | Ditolak, pesan error duplikat | | |
| 14 | Manajemen Pengguna | Admin | Edit data pengguna | Ubah salah satu field profil user, simpan | User existing | Perubahan tersimpan dan tampil | | |
| 15 | Manajemen Pengguna | Admin | Nonaktifkan/aktifkan pengguna | Toggle status nonaktif, coba login sebagai user itu, lalu aktifkan kembali | User existing | User nonaktif gagal login; setelah aktif bisa login lagi | | |
| 16 | Manajemen Pengguna | Admin | Blokir pengguna | Blokir user, coba login sebagai user itu | User existing | Login ditolak, tercatat di log | | |
| 17 | Manajemen Pengguna | Admin | Arsipkan pengguna | Arsipkan user, cek daftar aktif | User existing | User hilang dari daftar aktif, ada di arsip | | |
| 18 | Manajemen Pengguna | Admin | Batch action nonaktifkan banyak user | Pilih beberapa user, jalankan aksi massal nonaktifkan | Beberapa user existing | Semua user terpilih berubah status | | |
| 19 | Struktur Akademik | Admin | Buat departemen/jenjang/kelas/tahun ajaran | Isi form masing-masing entitas, simpan | Data valid | Tersimpan dan tersedia dipakai di form lain | | |
| 20 | Struktur Akademik | Admin | Promosi kelas | Jalankan promosi kelas untuk satu kelas | Kelas dengan siswa aktif | Siswa berpindah ke kelas/tahun ajaran baru | | |
| 21 | Import Siswa | Admin | Import Excel/CSV valid | Upload file, mapping kolom, preview, commit | File contoh data valid | Data ter-preview benar, commit berhasil | | |
| 22 | Import Siswa | Admin | Import format tidak valid *(invalid)* | Upload file dengan format/struktur salah | File corrupt/format salah | Ditolak, pesan error jelas | | |
| 23 | Import Siswa | Admin | Import dengan data konflik | Upload file berisi data yang bentrok dengan data existing | File dengan duplikat NIS/email | Preview menampilkan konflik sebelum commit | | |
| 24 | Kursus | Admin | Buat kursus baru | Isi form kursus, simpan | Data kursus valid | Tersimpan, muncul di daftar | | |
| 25 | Kursus | Admin | Edit kursus (ubah kelas yang diampu) | Ubah relasi kelas pada kursus existing | Kursus existing | Perubahan tersimpan | | |
| 26 | Kursus | Admin | Arsipkan kursus | Arsipkan kursus, cek daftar aktif siswa/guru | Kursus existing | Tidak muncul di daftar aktif | | |
| 27 | Audit Log | Admin | Lihat log audit | Buka halaman log audit | - | Daftar aksi tampil dengan aktor, waktu, aksi | | |
| 28 | Audit Log | Admin | Ekspor log audit | Klik ekspor, unduh file | - | File terunduh, format/checksum sesuai | | |
| 29 | Akun Admin/Auditor | Admin | Kelola akun admin/auditor | CRUD akun lewat direktori akun umum | Data admin/auditor baru | Aksi CRUD berjalan sesuai role | | |
| 30 | Kursus | Teacher | Buat kursus baru | Isi form kursus sebagai guru, simpan | Data kursus valid | Tersimpan | | |
| 31 | Konten | Teacher | Buat modul & lesson teks | Tambah modul, tambah lesson teks, simpan | Konten teks valid | Tersimpan, tampil ke siswa | | |
| 32 | Konten | Teacher | Buat lesson dokumen (PDF) | Upload file PDF sebagai lesson | File PDF valid | Upload berhasil, dapat dibuka siswa | | |
| 33 | Konten | Teacher | Buat lesson video | Upload/embed video sebagai lesson | File/link video valid | Berhasil, dapat diputar siswa | | |
| 34 | Kuis | Teacher | Buat kuis | Tambah soal pilihan ganda, simpan | Data kuis valid | Tersimpan, dapat dikerjakan siswa | | |
| 35 | Tugas | Teacher | Buat tugas dengan deadline | Isi form tugas, set deadline, simpan | Data tugas valid | Tersimpan, muncul ke siswa | | |
| 36 | Review Center | Teacher | Menilai tugas siswa | Buka submission siswa, beri nilai/feedback, simpan | Submission existing | Nilai tersimpan, muncul di gradebook | | |
| 37 | Review Center | Teacher | Lihat gradebook per modul | Buka gradebook satu modul | Data nilai existing | Nilai seluruh siswa tampil benar | | |
| 38 | Analitik | Teacher | Lihat analitik kursus | Buka halaman analitik kursus | Data aktivitas existing | Statistik (partisipasi, rata-rata) sesuai data aktual | | |
| 39 | AI Assistant | Teacher | Akses AI Assistant | Kirim prompt bantuan pembuatan konten | Prompt contoh | Respons relevan muncul | | |
| 40 | Kursus | Student | Lihat daftar kursus tersedia | Buka katalog kursus | - | Daftar kursus tampil | | |
| 41 | Kursus | Student | Daftar (enroll) ke kursus | Klik daftar pada satu kursus | Kursus tersedia | Status terdaftar, muncul di "kursus saya" | | |
| 42 | Lesson | Student | Mengikuti lesson teks | Buka lesson teks, tandai selesai | Lesson teks existing | Konten tampil, progres tercatat selesai | | |
| 43 | Lesson | Student | Mengikuti lesson dokumen (PDF) | Buka lesson PDF | Lesson PDF existing | Dapat dibuka/diunduh dalam sistem | | |
| 44 | Lesson | Student | Mengikuti lesson video | Buka lesson video | Lesson video existing | Dapat diputar dalam sistem | | |
| 45 | Kuis | Student | Mengerjakan kuis lengkap | Jawab semua soal, submit sebelum batas waktu | Jawaban lengkap valid | Skor muncul sesuai jawaban benar | | |
| 46 | Kuis | Student | Kuis tidak lengkap/lewat waktu *(invalid)* | Biarkan waktu habis atau submit sebagian | Jawaban tidak lengkap | Auto-submit atau ditolak sesuai aturan yang berlaku | | |
| 47 | Tugas | Student | Mengumpulkan tugas file valid | Upload file sesuai format/ukuran, submit | File tugas valid | Berhasil terunggah, status "submitted" | | |
| 48 | Tugas | Student | Mengumpulkan tugas file tidak valid *(invalid)* | Upload file format/ukuran salah | File .exe atau melebihi batas ukuran | Ditolak, pesan error jelas | | |
| 49 | Tugas | Student | Mengumpulkan tugas lewat deadline *(invalid)* | Submit tugas setelah waktu deadline | Tugas dengan deadline lampau | Ditolak atau ditandai terlambat sesuai kebijakan | | |
| 50 | Progres | Student | Lihat progres pembelajaran | Buka halaman progres | Aktivitas belajar existing | Persentase/status sesuai aktivitas yang dilakukan | | |
| 51 | Progres | Student | Lihat riwayat kursus selesai | Buka riwayat kursus | Kursus yang sudah selesai | Daftar kursus selesai tampil | | |
| 52 | AI Assistant | Student | Akses AI Assistant dengan batasan role | Kirim prompt, coba akses fitur guru/admin | Prompt contoh | Fitur sesuai batasan role student, fitur privileged tidak dapat diakses | | |
| 53 | IDS Center | Auditor | Lihat daftar alert | Buka IDS Center | Alert existing (dari trafik uji) | Alert tampil dengan jenis, waktu, occurrence count | | |
| 54 | IDS Center | Auditor | Lihat riwayat deteksi | Buka riwayat/histori deteksi, gunakan filter | Data histori existing | Histori tersedia dan dapat difilter | | |
| 55 | IDS Center | Auditor | Resolve alert | Pilih alert, jalankan aksi resolve | Alert existing | Status berubah "resolved", tercatat di log aksi | | |
| 56 | IDS Center | Auditor | Mitigate alert | Pilih alert, jalankan aksi mitigate | Alert existing | Status berubah "mitigated", aksi tercatat | | |
| 57 | IDS Center | Auditor | Block entitas | Jalankan aksi block pada IP/user tertentu | Alert/entitas existing | Entitas diblokir, tercatat di log | | |
| 58 | IDS Center | Auditor | Unblock entitas | Jalankan aksi unblock pada entitas yang diblokir | Entitas dalam status blocked | Entitas kembali bisa akses, tercatat | | |
| 59 | IDS Center | Auditor | Ekspor log IDS/security | Klik ekspor, unduh file | - | File terunduh dengan checksum | | |
| 60 | Security Logs | Auditor | Lihat Security Logs & Active Sessions | Buka halaman security logs / active sessions | Sesi aktif existing | Data sesi aktif tampil akurat | | |
| 61 | Kontrol Akses | Auditor | Akses view-only (percobaan write ditolak) *(invalid)* | Coba ubah data LMS (mis. nilai/kursus) sebagai auditor | Akun auditor | Percobaan write ditolak (403/UI dinonaktifkan) | | |

Kasus di atas dieksekusi dan diisi (kolom Hasil Aktual, Status) terhadap
build yang sudah stabil, dengan skenario kritis (baris 1–4, 45, 47, 53–58)
wajib 100% Valid sesuai Kriteria Kelulusan di bawah.

## Kriteria Kelulusan

Sesuai target di `README.md`: skenario fungsional minimal 95% lulus (Valid),
dengan fitur kritis (login, pengumpulan tugas, penilaian, alur IDS) wajib
100% lulus sebelum rilis dianggap tervalidasi.

## Penyimpanan Hasil

Simpan kasus uji yang sudah diisi (format tabel di atas, per role atau
digabung) di `docs/uji/hasil/uji-blackbox_<tanggal>.csv` atau `.md`, ditandatangani
penguji dan diberi tanggal pengujian.
