# Uji Kegunaan Human-in-the-Loop (Human Auditor Usefulness Study)

## Tujuan dan Batasan

Studi ini menguji klaim inti riset: bahwa triase LLM bersifat *advisory* dan
benar-benar membantu auditor manusia mengambil keputusan lebih baik, bukan
sekadar akurat di atas kertas. Ini **bukan** pengukuran kepuasan pengguna
(lihat `uji-pengguna.md`) dan **bukan** validasi akurasi model itu sendiri
(lihat `docs/RESEARCH.md` dan evidence LLM classification) — melainkan efek
kehadiran saran AI terhadap performa keputusan auditor manusia.

Karena partisipan hanya 1–3 orang (auditor resmi sekolah), studi ini memakai
desain **within-subject counterbalanced**: setiap partisipan mengerjakan
kedua kondisi (dengan AI dan tanpa AI), bukan dibagi ke grup terpisah,
supaya tetap punya daya statistik yang memadai meski N kecil.

## Desain Studi

Dua kondisi per partisipan, urutan dan set soal diacak silang (counterbalanced)
agar efek urutan/latihan dan tingkat kesulitan set soal tidak mencemari hasil:

| Partisipan | Sesi 1 | Sesi 2 |
| ---------- | ------ | ------ |
| P1 | Tanpa AI — Set A | Dengan AI — Set B |
| P2 | Dengan AI — Set A | Tanpa AI — Set B |
| P3 | Tanpa AI — Set B | Dengan AI — Set A |

- **Tanpa AI**: partisipan melihat alert IDS Center apa adanya (data mentah:
  jenis, payload, waktu, occurrence count) tanpa label/skor/saran dari AI
  Assistant, lalu memutuskan tindakan (resolve/mitigate/block/abaikan).
- **Dengan AI**: alert yang sama persis ditambah saran klasifikasi AI (label,
  tingkat keyakinan, rekomendasi tindakan) seperti yang muncul di produksi.
- **Set A** dan **Set B**: dua kumpulan alert berjumlah sama (disarankan
  15–20 butir), komposisi seimbang antara serangan nyata dan trafik jinak
  (false-positive-like), diambil dari data pengujian yang sudah ada di
  `docs/evidence/` (bukan dibuat baru) supaya representatif dan terlacak.
- Beri jeda antar-sesi (mis. hari berbeda) untuk mengurangi efek kelelahan
  dan supaya partisipan tidak mengenali ulang alert dari sesi sebelumnya.

### Menyertakan kasus AI salah (untuk mengukur *unsafe acceptance*)

Ambil beberapa alert di Set A/Set B dari kasus yang *diketahui* keliru
diklasifikasikan model pada evidence yang ada (mis. kasus salah pada
`evidence/model-sensitivity-equal-n-comparison` atau kasus sulit pada
`evidence/ablation-study` / `evidence/poisoned-log-resilience`), bukan
rekayasa/label palsu. Ini penting secara etik: partisipan tidak ditipu,
mereka hanya diberi keluaran AI yang benar-benar pernah terjadi, termasuk
saat AI keliru — sama seperti kondisi nyata di produksi. Beri tahu hal ini
saat debrief (lihat bagian Etik & Consent).

## Partisipan

- Auditor resmi sekolah yang akan benar-benar mengoperasikan IDS Center.
- Jika hanya 1 orang tersedia, tetap jalankan kedua sesi (AB, dengan Set A
  dan Set B) — laporkan sebagai studi kasus tunggal (case study) dengan
  batasan generalisasi yang dinyatakan eksplisit di naskah.
- Catat nama, peran, lama pengalaman terkait TI/keamanan, dan tanggal tiap
  sesi.

## Prosedur Pelaksanaan

1. Jelaskan tujuan studi secara umum ke partisipan (lihat Etik & Consent),
   minta persetujuan tertulis.
2. Sesi berlangsung di lingkungan stabil (staging/production), akun auditor
   nyata, IDS Center dalam kondisi seperti produksi.
3. Untuk tiap alert dalam set: tampilkan alert (± saran AI sesuai kondisi),
   mulai stopwatch saat alert ditampilkan, hentikan saat partisipan
   menekan/menyatakan keputusan final.
4. Setelah keputusan, minta partisipan menyatakan tingkat keyakinan
   (1–5) terhadap keputusannya sendiri.
5. Untuk kondisi Dengan AI, catat juga apakah keputusan akhir partisipan
   **mengikuti** atau **berbeda** dari saran AI.
6. Ulangi untuk seluruh alert dalam set, lalu ganti kondisi sesuai tabel
   counterbalancing di atas (sesi terpisah).
7. Setelah kedua sesi selesai, lakukan debrief singkat: sampaikan bahwa
   beberapa saran AI memang sengaja diambil dari kasus yang diketahui keliru,
   dan tanyakan kesan umum partisipan terhadap AI Assistant sebagai alat
   bantu triase.

## Instrumen Pengukuran (diisi per alert)

| No | Kondisi | Set | Alert (ref. ID) | Ground Truth | Saran AI (jika ada) | Keputusan Partisipan | Waktu (detik) | Keyakinan (1-5) | Ikut Saran AI? | Keputusan Benar? |
| -- | ------- | --- | ---------------- | ------------- | -------------------- | ---------------------- | -------------- | ----------------- | --------------- | ------------------ |
|    |         |     |                   |               |                       |                         |                |                    |                 |                     |

- **Ground Truth**: label sebenarnya dari data evidence sumber (serangan/jinak).
- **Keputusan Benar?**: Ya jika keputusan partisipan sesuai Ground Truth.
- **Ikut Saran AI?**: hanya diisi pada kondisi Dengan AI (Ya/Tidak/Sebagian).

## Instrumen Post-Sesi (subjektif, singkat)

Diisi partisipan setelah kondisi Dengan AI, skala STS–SS seperti
`uji-pengguna.md`:

| No | Pernyataan | STS (1) | TS (2) | RG (3) | S (4) | SS (5) |
| -- | ---------- | :-: | :-: | :-: | :-: | :-: |
| 1 | Saran AI membantu saya memutuskan lebih cepat | | | | | |
| 2 | Saya tetap memverifikasi alert secara mandiri, tidak langsung percaya saran AI | | | | | |
| 3 | Saya merasa yakin kapan harus mempercayai dan kapan harus meragukan saran AI | | | | | |

## Perhitungan Metrik

Bandingkan kondisi Dengan AI vs Tanpa AI per partisipan (paired, karena
within-subject):

- **Waktu triase rata-rata** per kondisi.
- **Akurasi prioritisasi** = proporsi Keputusan Benar per kondisi.
- **Kalibrasi**: bandingkan rata-rata Keyakinan saat Keputusan Benar vs saat
  salah — kalibrasi baik jika keyakinan lebih tinggi saat benar.
- **Unsafe acceptance rate** = dari alert Dengan AI di mana Saran AI salah,
  persentase yang tetap diikuti partisipan (Ikut Saran AI = Ya dan
  Keputusan Benar = Tidak). Ini metrik keamanan paling penting dari studi
  ini.

Karena N kecil, laporkan sebagai perbandingan deskriptif per partisipan
(before/after per orang) daripada uji signifikansi berbasis grup; sebutkan
ini eksplisit sebagai batasan (bukan generalisasi populasi).

## Etik & Consent — yang harus Anda urus

1. Konsultasikan ke pembimbing/kampus apakah studi ini butuh persetujuan
   etik formal (biasanya wajib untuk penelitian melibatkan subjek manusia).
2. Siapkan lembar informed consent: tujuan studi, prosedur, bahwa sesi
   direkam waktu/keputusan (bukan data pribadi sensitif), hak mengundurkan
   diri kapan saja, dan rencana debrief soal kasus AI-salah yang disengaja.
3. Jadwalkan dan pandu sesi secara langsung (stopwatch/log manual atau
   perekaman layar dengan izin).
4. Simpan consent yang sudah ditandatangani terpisah dari data hasil,
   anonimkan identitas partisipan pada rekap yang dipakai di naskah bila
   diperlukan kebijakan kampus.

## Penyimpanan Hasil

Simpan log per partisipan/sesi di
`docs/uji/hasil/uji-auditor-usefulness_<inisial-partisipan>_<tanggal>.md`
atau `.csv`, dan rekap perbandingan Dengan AI vs Tanpa AI di
`docs/uji/hasil/uji-auditor-usefulness-rekap.md`. Simpan consent
yang ditandatangani secara terpisah dan tidak diunggah ke repository publik.
