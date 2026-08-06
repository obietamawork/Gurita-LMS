# Uji Pengguna

## Tujuan dan Batasan

Uji pengguna mengukur penerimaan dan kepuasan pengguna akhir terhadap Gurita
LMS setelah fitur dinyatakan lulus Uji Blackbox (`uji-blackbox.md`). Ini
mengukur persepsi pengguna (mudah dipakai, sesuai kebutuhan), bukan menguji
ulang kebenaran fungsional — jika responden melaporkan fitur tidak berjalan,
catat sebagai temuan dan verifikasi lewat Uji Blackbox, bukan lewat kuisioner
ini.

Responden mencakup keempat role: admin, teacher, student, auditor. Setiap
role menjawab indikator yang sama (USE Questionnaire) tetapi dalam konteks
tugas yang relevan dengan role mereka.

## Responden

Ambil sampel yang merepresentasikan populasi riil sekolah untuk tiap role
(mis. beberapa kelas berbeda tingkat/konsentrasi untuk student, seluruh atau
sebagian besar guru aktif untuk teacher, admin dan auditor yang benar-benar
akan mengoperasikan sistem). Catat jumlah responden per role beserta tanggal
pengisian.

## Instrumen

Skala Likert 1–5, diadaptasi dari USE Questionnaire (Usefulness, Ease of Use,
Ease of Learning, Satisfaction). Kriteria penilaian mengikuti skala yang sama
dengan `uji-media.md` agar konsisten dan dapat direkap bersama secara metodologis:

| Skor | Kategori | Kriteria |
| ---- | -------- | -------- |
| 1 | Sangat Tidak Setuju (STS) | Responden sama sekali tidak merasakan pernyataan tersebut berlaku pada pengalamannya menggunakan sistem. |
| 2 | Tidak Setuju (TS) | Pernyataan tersebut sebagian besar tidak sesuai dengan pengalaman responden. |
| 3 | Ragu-ragu (RG) | Responden merasa netral atau belum yakin terhadap pernyataan tersebut. |
| 4 | Setuju (S) | Pernyataan tersebut sesuai dengan pengalaman responden. |
| 5 | Sangat Setuju (SS) | Pernyataan tersebut sangat sesuai dengan pengalaman responden. |

| No | Aspek | Pernyataan | STS (1) | TS (2) | RG (3) | S (4) | SS (5) |
| -- | ----- | ---------- | :-: | :-: | :-: | :-: | :-: |
| 1  | Usefulness | Sistem membantu saya menyelesaikan tugas saya di sekolah lebih efektif | | | | | |
| 2  | Usefulness | Fitur yang tersedia sesuai dengan kebutuhan peran saya | | | | | |
| 3  | Ease of Use | Saya bisa menggunakan sistem tanpa kesulitan berarti | | | | | |
| 4  | Ease of Use | Alur kerja (mis. mengumpulkan tugas, menilai, mengelola data) terasa sederhana | | | | | |
| 5  | Ease of Learning | Saya bisa mempelajari cara pakai sistem dengan cepat tanpa pelatihan formal | | | | | |
| 6  | Ease of Learning | Saya mudah mengingat cara menggunakan fitur setelah tidak membukanya beberapa waktu | | | | | |
| 7  | Satisfaction | Saya puas dengan tampilan dan kenyamanan penggunaan sistem | | | | | |
| 8  | Satisfaction | Saya akan merekomendasikan sistem ini untuk terus dipakai di sekolah | | | | | |
| | | **Jumlah Skor** | | | | | |

## Contoh Konteks Pernyataan per Role

Gunakan pernyataan di atas apa adanya, atau sesuaikan konteksnya bila
diperlukan agar responden memahami cakupan tugasnya:

- **Admin**: kelola pengguna, struktur akademik, import siswa, audit log.
- **Teacher**: buat kursus/kuis/tugas, menilai lewat Review Center.
- **Student**: mengikuti lesson, mengerjakan kuis dan tugas, memantau progres.
- **Auditor**: memantau IDS Center, menindaklanjuti alert, meninjau log keamanan.

## Perhitungan Kelayakan

```text
Persentase Kelayakan = (Total Skor / Skor Maksimal) x 100%
Skor Maksimal = Jumlah Pernyataan x 5 x Jumlah Responden
```

Hitung juga per role secara terpisah untuk melihat apakah ada role dengan
penerimaan jauh lebih rendah dari role lain, selain skor gabungan.

Skala interpretasi sama dengan Uji Media:

| Rentang | Kategori |
| ------- | -------- |
| 0–20%   | Sangat Tidak Layak |
| 21–40%  | Tidak Layak |
| 41–60%  | Cukup Layak |
| 61–80%  | Layak |
| 81–100% | Sangat Layak |

## Kriteria Kelulusan

Sesuai target di `README.md`: minimal 61% ("Layak") secara gabungan. Role
dengan skor di bawah target didalami lebih lanjut (wawancara singkat atau
kolom komentar terbuka) untuk menemukan penyebabnya sebelum revisi.

## Penyimpanan Hasil

Simpan data mentah kuisioner (CSV/Excel dari Google Form atau sejenis) dan
rekap skor per role di `docs/uji/hasil/uji-pengguna_<tanggal>.csv` dan
`docs/uji/hasil/uji-pengguna-rekap.md`.
