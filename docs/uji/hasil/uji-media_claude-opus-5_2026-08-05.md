# Hasil Uji Media — Claude Opus 5 (Ahli Media, sesi kolaborasi)

Nama Lengkap Validator: Claude Opus 5 (AI, berperan sebagai ahli media atas permintaan pengembang)
Pekerjaan/Jabatan: -
Institusi Asal: -
Tanggal Penilaian: 2026-08-05

## Catatan Metodologi

Pengujian ini dilakukan di **lingkungan lokal** (`http://localhost:5173`, dev
stack), bukan production, menggunakan browser otomatis (Playwright) untuk
menavigasi sebagai role admin, teacher, dan student. Role auditor tidak
diuji langsung (memerlukan 2FA yang tidak tersedia saat sesi ini), tetapi
halaman IDS Center-nya sudah teramati lewat akses admin (halaman yang sama,
berlabel "Admin / Auditor").

**Ini bukan pengganti validasi ahli manusia sungguhan.** Skor di bawah
adalah penilaian teknis awal untuk membantu revisi sebelum uji media resmi
dengan validator manusia (dosen pembimbing/pakar UI-UX), sesuai rencana di
`docs/RESEARCH.md` poin 7. Jumlah validator minimal 2 orang tetap wajib
dipenuhi untuk keperluan skripsi.

**Koreksi pasca-sesi:** dashboard student menampilkan label statis
"Sertifikat tersedia" di kartu "Kursus Selesai" walau nilainya 0 (terlihat di
`screenshots/12-student-dashboard.png`). Ini **bukan** ilusi container stale —
dicek langsung, source code saat itu (`StudentDashboardPage.tsx:265`) memang
berisi teks statis tanpa syarat. Lebih dalam lagi: `Enrollment::issueCertificate()`
di backend ternyata tidak pernah dipanggil di mana pun, jadi sertifikat memang
belum pernah benar-benar diterbitkan meski kursus selesai — bukan cuma salah
label, fiturnya sendiri belum tersambung. Sudah diperbaiki di sesi ini
(teks sekarang kondisional: `"Kursus telah diselesaikan"` vs
`"Belum ada kursus selesai"`), dibuild ulang, dan diverifikasi. Fitur generate
sertifikat sungguhan (PDF/download) masih belum diimplementasikan — perlu
keputusan terpisah apakah mau dikerjakan atau tetap jadi gap yang diakui di
`docs/PROJECT.md`.

## Lembar Penilaian

| No | Aspek | Indikator | Skor (1-5) | Catatan |
| -- | ----- | --------- | ---------- | ------- |
| 1  | Rekayasa Perangkat Lunak | Kelengkapan menu/fitur sesuai kebutuhan tiap peran | 4 | Admin, teacher, student punya menu sidebar yang jelas dan sesuai peran. Auditor tidak diuji langsung karena 2FA. |
| 2  | Rekayasa Perangkat Lunak | Sistem stabil tanpa error mengganggu | 4 | Tidak ada crash selama navigasi. Satu kegagalan AI provider (502) ditangani dengan fallback pesan yang baik, bukan error mentah. |
| 3  | Rekayasa Perangkat Lunak | Waktu muat dan respons antarmuka wajar | 4 | Navigasi terasa cepat di lokal; belum diukur dengan metrik formal (mis. Lighthouse) atau dibandingkan di production. |
| 4  | Rekayasa Perangkat Lunak | Antarmuka chatbot AI jelas dan mudah dipahami | 5 | Kartu quick-prompt, bubble chat user/AI berbeda warna, disclaimer "AI dapat membuat kesalahan" jelas. |
| 5  | Rekayasa Perangkat Lunak | Dashboard IDS Center jelas dan mudah dipahami | 4 | Informasi lengkap dan warna semantik konsisten (merah/hijau/oranye), tapi halaman sangat panjang — lihat saran perbaikan. |
| 6  | Rekayasa Perangkat Lunak | Dapat diakses baik di berbagai browser/perangkat | 4 | Hanya diuji di Chromium (Playwright). Firefox/Safari belum diverifikasi — bukan kegagalan, tapi belum tercakup. |
| 7  | Komunikasi Visual | Layout konsisten antar halaman dan peran | 5 | Pola sidebar + card konsisten di admin, teacher, student. |
| 8  | Komunikasi Visual | Warna, kontras, tipografi nyaman dibaca | 5 | Palet biru/putih/abu-abu konsisten, kontras baik, warna semantik (merah=kritis, hijau=selesai) dipakai tepat. |
| 9  | Komunikasi Visual | Navigasi memudahkan perpindahan antarhalaman | 4 | Sidebar jelas, tapi ditemukan bug kecil: tombol "Masuk" di header tetap tampil walau sudah login saat berada di halaman `/login` — lihat saran perbaikan. |
| 10 | Komunikasi Visual | Ikon dan elemen visual sesuai konteks | 5 | Ikon (buku, shield, robot AI, dsb.) sesuai dengan fungsinya. |
| 11 | Komunikasi Visual | Responsif pada desktop, tablet, mobile | 5 | Diverifikasi langsung: sidebar berubah jadi menu hamburger + drawer di mobile (375px), card menyusun ulang rapi di tablet (768px). |
| 12 | Komunikasi Visual | Umpan balik sistem jelas dan mudah dipahami | 4 | Fallback error AI sangat baik. Toast error login (`variant: destructive`, delay 1000000ms, limit 1) sudah benar di kode — kegagalan menangkapnya di screenshot sesi sebelumnya adalah masalah timing pengujian, bukan bug produk. Dikoreksi dari skor 3. |

**Jumlah Skor: 53 / 60**

## Perhitungan Kelayakan (skor sesi ini, 1 validator)

```text
Persentase = 53 / 60 x 100% = 88.3%
```

Kategori: **Sangat Layak** (81–100%) — untuk validator ini saja. Rekap resmi
skripsi tetap harus menggabungkan minimal 2 validator manusia sesuai
`uji-media.md`.

## Saran/Masukan Perbaikan

1. **Redirect sesi aktif dari halaman login.** Saat pengguna sudah login lalu
   membuka `/login` (mis. lewat back button atau bookmark), halaman tetap
   menampilkan form login lengkap dengan header yang menunjukkan "Halo,
   [Nama]" dan tombol Logout — membingungkan status login pengguna.
   Sebaiknya `/login` otomatis redirect ke dashboard sesuai role jika sesi
   masih aktif.
2. ~~Perjelas umpan balik login gagal~~ — **dicoret setelah verifikasi kode**:
   toast error login sudah benar diimplementasikan (destructive, tidak
   auto-dismiss cepat). Temuan awal adalah kesalahan waktu screenshot, bukan
   bug produk.
3. **Pertimbangkan pemecahan halaman IDS Center.** Halaman ini sudah bagus
   secara konten, tapi sangat panjang (banyak kartu berturut-turut). Tab
   atau section yang bisa di-collapse dapat mengurangi beban kognitif,
   terutama untuk auditor yang membukanya setiap hari.
4. **Verifikasi lintas browser.** Sesi ini hanya menguji Chromium. Uji ulang
   minimal di Firefox dan Safari/WebKit sebelum menutup indikator nomor 6.

## Lampiran

Tangkapan layar mentah pengujian tersimpan di `docs/uji/hasil/screenshots/`
(`01-landing.png` sampai `16-tablet-student.png`), urut sesuai alur
pengujian: landing → login → admin dashboard → IDS Center → teacher
dashboard → AI Assistant → student dashboard → tampilan mobile/tablet.
