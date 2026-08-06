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
- Reset password melalui email.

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

## Kriteria Kelulusan

Sesuai target di `README.md`: skenario fungsional minimal 95% lulus (Valid),
dengan fitur kritis (login, pengumpulan tugas, penilaian, alur IDS) wajib
100% lulus sebelum rilis dianggap tervalidasi.

## Penyimpanan Hasil

Simpan kasus uji yang sudah diisi (format tabel di atas, per role atau
digabung) di `docs/uji/hasil/uji-blackbox_<tanggal>.csv` atau `.md`, ditandatangani
penguji dan diberi tanggal pengujian.
