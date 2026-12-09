# Draft Google Form — Uji Pengguna (Siswa)

Naskah siap-salin untuk dibuat di [forms.google.com](https://forms.google.com).
Isi tiap bagian di bawah persis sesuai urutan dan jenis pertanyaan yang
disebutkan, lalu salin teksnya ke Google Forms. Versi cetak/lengkap dengan
kisi-kisi dan cara olah data ada di `uji-pengguna.md` — dokumen ini hanya
format siap-input untuk Forms.

## Pengaturan Form

- **Judul Form**: Kuisioner Uji Pengguna Gurita LMS — Siswa
- **Deskripsi Form** (tempel di kotak deskripsi bawah judul):

  > Kuisioner ini untuk mengetahui pendapatmu tentang penggunaan Gurita LMS
  > selama belajar. Isi setelah kamu sudah pernah: login, membuka dashboard,
  > melihat "Kelas Saya", membuka materi (teks/dokumen/video), mengerjakan
  > minimal satu kuis, mengerjakan minimal satu tugas, dan mencoba Asisten
  > Belajar AI. Tidak ada jawaban benar/salah — isi sesuai pengalamanmu
  > sendiri. Jawaban akan digunakan untuk penelitian skripsi dan perbaikan
  > sistem.

- **Setelan (ikon gerigi → Responses)**: matikan "Collect email addresses"
  agar siswa tidak perlu akun Google tertentu, kecuali sekolah memang
  memakai Google Workspace terbatas dan ingin melacak siapa yang sudah
  mengisi.
- **Setelan (Presentation)**: aktifkan "Shuffle question order" **tidak
  perlu** dinyalakan (urutan aspek USE sengaja berurutan).
- Semua pertanyaan skala sebaiknya diberi tanda **Required**.

## Bagian 1 — Identitas Responden

Judul section: `Identitas Responden`

1. **Nama Lengkap** — Short answer, Required
2. **Kelas** — Short answer, Required
   *(atau ganti jadi Dropdown/Multiple choice berisi daftar kelas riil
   sekolah agar hasilnya seragam dan mudah direkap per kelas)*
3. **Jurusan/Konsentrasi** — Short answer, Required
   *(atau Dropdown berisi daftar jurusan yang ada di sekolah)*

Timestamp pengisian sudah otomatis dicatat Google Forms — tidak perlu
pertanyaan tanggal terpisah.

## Bagian 2 — Cara Mengisi

Judul section: `Cara Mengisi`

Tambahkan sebagai **teks deskripsi section** (bukan pertanyaan):

> Untuk setiap pernyataan di bagian berikut, pilih angka 1–5 sesuai
> seberapa setuju kamu:
> 1 = Sangat Tidak Setuju, 2 = Tidak Setuju, 3 = Ragu-ragu,
> 4 = Setuju, 5 = Sangat Setuju.

## Bagian 3 — Manfaat (Usefulness)

Judul section: `Manfaat`

Untuk setiap nomor, gunakan jenis pertanyaan **Linear scale**, rentang
**1 sampai 5**, label kiri (1) = "Sangat Tidak Setuju", label kanan (5) =
"Sangat Setuju", Required.

4. Sistem membantu saya mengikuti pelajaran dan mengerjakan tugas sekolah
   lebih mudah
5. Fitur yang tersedia (materi, kuis, tugas, progres belajar) sesuai
   kebutuhan belajar saya
6. Asisten Belajar AI membantu saya memahami materi atau menjawab
   pertanyaan seputar pelajaran

## Bagian 4 — Kemudahan Pakai (Ease of Use)

Judul section: `Kemudahan Pakai`

Jenis pertanyaan **Linear scale 1–5** (label sama seperti di atas),
Required.

7. Membuka kursus dan materi (teks, dokumen, video) mudah dilakukan tanpa
   kesulitan
8. Mengerjakan dan mengumpulkan kuis mudah dilakukan
9. Mengerjakan dan mengumpulkan tugas (termasuk unggah berkas) mudah
   dilakukan
10. Memantau progres belajar (kursus diikuti, nilai, status tugas) lewat
    menu "Kelas Saya" mudah dilakukan

## Bagian 5 — Kemudahan Belajar (Ease of Learning)

Judul section: `Kemudahan Belajar`

Jenis pertanyaan **Linear scale 1–5**, Required.

11. Cara memakai sistem ini bisa saya pelajari dengan cepat tanpa perlu
    diajari ulang
12. Cara menggunakan fitur (membuka materi, mengerjakan kuis/tugas) mudah
    saya ingat walau sudah lama tidak membuka sistem

## Bagian 6 — Kepuasan (Satisfaction)

Judul section: `Kepuasan`

Jenis pertanyaan **Linear scale 1–5**, Required.

13. Tampilan sistem nyaman dilihat dan digunakan
14. Saya tidak menemukan error/gangguan yang berarti selama menggunakan
    sistem
15. Saya lebih puas belajar dengan sistem ini dibanding cara sebelumnya
    (mis. hanya WhatsApp/kertas)
16. Saya ingin sistem ini terus dipakai di sekolah

## Bagian 7 — Saran

Judul section: `Saran`

17. **Saran atau keluhan lain tentang Gurita LMS (opsional)** — Paragraph,
    Not required

---

## Setelah Form Selesai Dibuat

1. Buka tab **Responses** di Google Forms, klik ikon Sheets untuk
   menghubungkan hasil ke Google Sheets otomatis.
2. Uji coba isi form sendiri 1 kali sebelum disebar, pastikan urutan
   pertanyaan dan skala 1–5 tampil benar di HP (mayoritas siswa mengisi
   lewat HP).
3. Setelah pengumpulan selesai, unduh hasil dari Sheets sebagai CSV, simpan
   sebagai `docs/uji/hasil/uji-pengguna_<tanggal>.csv`, lalu hitung skor dan
   rekap mengikuti rumus di bagian **F. Catatan untuk Peneliti** pada
   `uji-pengguna.md` (persentase kelayakan, skala interpretasi, ambang
   ≥61%).
4. Nomor pertanyaan 4–16 pada Google Form sama urutannya dengan indikator
   1–13 di kisi-kisi `uji-pengguna.md` — pakai pemetaan ini saat merekap
   supaya tidak tertukar aspek (Usefulness/Ease of Use/Ease of
   Learning/Satisfaction).
