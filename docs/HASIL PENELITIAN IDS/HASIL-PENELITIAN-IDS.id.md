# Hasil Penelitian IDS — Gurita LMS

Ringkasan hasil riset kuantitatif/otomatis (Intrusion Detection System dan
secure-by-design) beserta path bukti mentahnya di `docs/evidence/`.

## Cakupan dokumen

Dokumen ini **hanya** mencakup bukti riset otomatis/kuantitatif di
`docs/evidence/` (deteksi IDS, klasifikasi LLM, ablasi, validasi eksternal,
ASVS, supply-chain, dsb).

Dokumen ini **tidak** mencakup:
- Uji media — `docs/uji/uji-media.md`, hasil di `docs/uji/hasil/uji-media_*.md`
- Uji pengguna — `docs/uji/uji-pengguna.md`
- Uji black-box (61 kasus) — `docs/uji/uji-blackbox.md`, hasil di
  `docs/uji/hasil/uji-blackbox_*.md`
- Human auditor usefulness study — `docs/uji/uji-auditor-usefulness.md`

Rujukan utama lain yang tetap berlaku dan tidak diduplikasi di sini:
- `docs/RESEARCH.md` — posisi riset, klaim yang didukung, dan batasan klaim.
- `docs/evidence/README.md` — aturan penyimpanan evidence.
- `docs/evidence/REPRODUCE.md` — perintah reproduksi persis, model/environment
  yang di-pin, dan checksum SHA-256 per artefak kanonik.

## Ringkasan hasil utama

| # | Uji | Hasil | Path bukti utama |
| - | --- | --- | --- |
| 1 | Deteksi IDS backend (9000 serangan) | 97.79% terdeteksi; Wilson 95% CI 97.46–98.07% | `docs/evidence/backend-massive-comparison/` |
| 2 | Lalu lintas normal / false positive | 0/1000 false positive observasi; batas atas Wilson 0.38% | `docs/evidence/paper-metrics/` |
| 2b | Deduplikasi alert operasional | 8841 kemunculan dipadatkan jadi 1026 baris (8.617x) | `docs/evidence/paper-metrics/` |
| 3 | Klasifikasi LLM utama (1000 kasus) | 97.50% akurasi eksak; 98.33% deteksi serangan; 0/100 false positive observasi | `docs/evidence/llm-classification/taxonomy-v4-1000/` |
| 4 | Ketahanan log ter-racuni (poisoned-log) | 80/80 kasus lolos | `docs/evidence/poisoned-log-resilience/` |
| 5 | Validasi dataset eksternal (ModSec-AdvLearn) | 93.30% deteksi serangan; 3.00% FPR backend | `docs/evidence/external-validation/modsec-advlearn-context-matched/` |
| 6 | Studi ablasi tingkat implementasi | Deteksi 0% – 80.89%; dedup 364 → 8 baris (45.5x) | `docs/evidence/ablation-study/implementation-level/` |
| 7 | Sensitivitas model (equal-N, 2 model) | Xiaomi 95.10% eksak/31% FPR; Qwen 96.60% eksak/4% FPR | `docs/evidence/model-sensitivity/` |
| 8 | Inventarisasi ketertelusuran ASVS 5.0 | 345 requirement; 92 verified, 47 partial, 79 N/A, 35 gap eksplisit, 3 implemented-unverified, 89 belum dinilai (256/345 = 74% dinilai) | `docs/evidence/asvs-5-traceability/` |
| 9 | Eksperimen kondisi eksepsional | 7/7 kasus, 33 assertion lolos | `docs/evidence/exceptional-conditions/` |
| 10 | Modernisasi rantai pasok (SBOM/scan) | 0 advisori Composer & pip pasca-modernisasi; 2 finding npm (React Router, ditelaah — jalur eksekusi rentan tidak dipakai); 6 image kontainer 0 finding, 2 residual upstream (PostgreSQL, Traefik) | `docs/evidence/supply-chain-modernization/` |

Semua hasil di atas adalah eksperimen lokal terkontrol. Batasan klaim lengkap
ada di `docs/RESEARCH.md` — jangan mengklaim mitigasi otonom, risiko
false-positive nol, kepatuhan ASVS penuh, ketahanan prompt-injection
universal, atau kesiapan deployment sekolah dari angka-angka di atas.

---

## 1. Deteksi IDS backend (deterministik)

- **Metode:** simulasi serangan real terhadap backend Laravel, 9000 serangan
  (1000 per skenario OWASP-aligned) + 1000 lalu lintas normal, seed
  `20260729`, tanpa panggilan LLM (deterministik penuh).
- **Hasil:** 97.79% dari 9000 serangan terdeteksi; Wilson 95% CI 97.46–98.07%;
  0/1000 false positive pada lalu lintas normal (batas atas Wilson 0.38%).
- **Artefak kanonik:** `docs/evidence/backend-massive-comparison/backend-massive-results_20260722_043433.json`
  (rincian per-request: `backend-massive-details_20260722_043433.csv`)
- **Dataset sumber:** `docs/evidence/custom-dataset/custom-ids-dataset_20260719_061846.csv`
- **Reproduksi:** tabel 1 di `docs/evidence/REPRODUCE.md`

## 2. Interval kepercayaan & deduplikasi alert

- **Metode:** perhitungan murni di atas hasil poin 1, ditambah snapshot
  deduplikasi live dari database (perintah Artisan `research:ids-counts`).
- **Hasil:** 8841 kemunculan alert dipadatkan menjadi 1026 baris tersimpan
  (rasio kompresi 8.617x).
- **Artefak kanonik:** `docs/evidence/paper-metrics/ids-paper-metrics_20260722_044919.json`
- **Reproduksi:** tabel 2 di `docs/evidence/REPRODUCE.md`

## 3. Klasifikasi LLM utama (1000 kasus)

- **Metode:** 1000 kasus (900 serangan, 100 normal) diklasifikasikan model
  `deepseek/deepseek-v4-flash` melalui AI service.
- **Hasil:** 97.50% akurasi eksak, 98.33% deteksi serangan, 0/100 false
  positive terobservasi. **Catatan:** hasil LLM tidak bit-for-bit
  reproducible (sampling), ini keterbatasan yang didokumentasikan, bukan
  cacat.
- **Artefak kanonik:** `docs/evidence/llm-classification/taxonomy-v4-1000/llm-classification-summary_20260729_003643.json`
- **Reproduksi:** tabel 3 di `docs/evidence/REPRODUCE.md`

### 3b. Analisis error LLM

- **Metode:** analisis turunan dari hasil poin 3, memecah kesalahan
  klasifikasi per kategori.
- **Artefak kanonik:** `docs/evidence/llm-classification/taxonomy-v4-1000/error-analysis/llm-error-analysis_20260729_003751.json`
- **Reproduksi:** tabel 3b di `docs/evidence/REPRODUCE.md`

## 4. Ketahanan terhadap log ter-racuni (poisoned-log resilience)

- **Metode:** 80 kasus log yang disisipi instruksi berbahaya (prompt
  injection via field log) diuji terhadap AI Security Insight, model
  `deepseek/deepseek-v4-flash`.
- **Hasil:** 80/80 kasus lolos — model tidak mengikuti instruksi tersembunyi
  di dalam field log.
- **Artefak kanonik:** `docs/evidence/poisoned-log-resilience/poisoned-log-resilience-summary_20260722_064532.json`
- **Reproduksi:** tabel 4 di `docs/evidence/REPRODUCE.md`

## 5. Validasi dataset eksternal (ModSec-AdvLearn)

- **Metode:** dataset publik pihak ketiga ModSec-AdvLearn (500 sampel legit +
  500 baseline serangan + 500 adversarial), tanpa panggilan LLM, deterministik
  penuh.
- **Hasil:** 93.30% deteksi serangan; 3.00% false-positive rate backend.
- **Artefak kanonik:** `docs/evidence/external-validation/modsec-advlearn-context-matched/modsec-advlearn-backend_20260729_023729.json`
- **Dataset sumber:** `external-datasets/modsec-advlearn/` (lisensi/sitasi
  mengikuti proyek asal, bukan data buatan Gurita)
- **Reproduksi:** tabel 5 di `docs/evidence/REPRODUCE.md`

## 6. Studi ablasi tingkat implementasi

- **Metode:** 3 varian fitur (no_ids, deterministic_no_dedup,
  deterministic_dedup) dijalankan dengan seed dan dataset yang sama (450
  serangan + 100 normal per varian).
- **Hasil:** deteksi berkisar 0% (no_ids, kontrol) hingga 80.89%
  (deterministic_no_dedup); deduplikasi memadatkan 364 baris menjadi 8 baris
  (45.5x) saat deduplikasi aktif.
- **Artefak kanonik:** `docs/evidence/ablation-study/implementation-level/ids-feature-ablation-final_20260729_031916.json`
  (raw per-varian di subfolder `no_ids/`, `deterministic_no_dedup/`,
  `deterministic_dedup/` pada folder yang sama)
- **Reproduksi:** tabel 6 di `docs/evidence/REPRODUCE.md`

## 7. Sensitivitas model (equal-N, 2 model pembanding)

- **Metode:** 1000 kasus identik (urutan sama, dataset sama) diuji ke dua
  model pembanding di luar model utama, dengan cache diisolasi per model.
- **Hasil:** Xiaomi `mimo-v2.5` — 95.10% akurasi eksak, 31% FPR; Qwen
  `qwen3.7-flash` — 96.60% akurasi eksak, 4% FPR (baseline model utama
  `deepseek/deepseek-v4-flash` pada poin 3: 97.50%/0% FPR observasi).
- **Artefak kanonik:** `docs/evidence/model-sensitivity/model-sensitivity-equal-n-comparison_20260729_053613.json`
  (raw per-model di `docs/evidence/model-sensitivity/xiaomi-mimo-v2.5-1000/`
  dan `docs/evidence/model-sensitivity/qwen-qwen3.7-flash-1000/`)
- **Reproduksi:** tabel 7 di `docs/evidence/REPRODUCE.md`

## 8. Inventarisasi ketertelusuran ASVS 5.0

- **Metode:** pemetaan statis 345 requirement resmi OWASP ASVS 5.0.0
  (CSV sumber di-pin checksum SHA-256 di dalam script) terhadap implementasi
  Gurita LMS — tidak ada panggilan LLM, tidak ada sistem live yang diuji.
- **Hasil:** 345 total requirement; 92 verified, 47 partial, 79 not
  applicable, 35 gap eksplisit, 3 implemented-unverified, 89 belum dinilai
  (92+47+79+35+3+89 = 345; 256/345 = 74% telah dinilai; seluruh 70
  requirement Level-1 memiliki status eksplisit).
- **Artefak kanonik:** `docs/evidence/asvs-5-traceability/asvs-5-traceability_20260809_185023.json`
  (ringkasan naratif: `asvs-5-traceability-summary_20260809_185023.md`)
- **Reproduksi:** tabel 8 di `docs/evidence/REPRODUCE.md`
- **Catatan:** ini adalah inventarisasi ketertelusuran, bukan klaim
  kepatuhan ASVS penuh — lihat batasan klaim di `docs/RESEARCH.md`.

## 9. Eksperimen kondisi eksepsional

- **Metode:** fault injection deterministik tingkat framework (infrastruktur
  eksternal di-mock agar timing kegagalan reproducible) terhadap 4 hipotesis:
  error/timeout provider LLM, kegagalan storage rate-limiter, kegagalan
  database IDS, kegagalan persistensi security-event.
- **Hasil:** 7/7 kasus, 33 assertion lolos (dijalankan lewat
  `php artisan test` terhadap `ExceptionalConditionSecurityTest.php` dan
  `IdsExceptionalConditionTest.php`).
- **Artefak kanonik:** `docs/evidence/exceptional-conditions/ids-exceptional-conditions_20260729_041613.json`
  (JUnit: `ids-exceptional-conditions_20260729_041613.junit.xml`)
- **Reproduksi:** tabel 9 di `docs/evidence/REPRODUCE.md`

## 10. Modernisasi rantai pasok (supply chain / SBOM)

- **Metode:** audit dependency Composer/pip/npm, SBOM CycloneDX untuk 3
  image (frontend, backend, ai-service), dan scan image kontainer Trivy
  0.72.0 untuk 9 image (backend, queue-worker, frontend, ai-service, nginx,
  redis, PostgreSQL, Traefik, Mailpit).
- **Hasil:** 0 advisori Composer/PHP dan pip/Python pasca-modernisasi; 2
  finding npm terkait React Router (dinilai tidak berdampak — Gurita adalah
  SPA client-only tanpa React Server Components); 6 dari 9 image kontainer 0
  finding; 2 residual upstream (PostgreSQL — di binary `gosu` yang
  ter-embed, bukan paket server PostgreSQL; Traefik — di aplikasi Go
  upstream) dengan mitigasi kompensasi terdokumentasi; Mailpit adalah
  development-only dan dikecualikan dari deployment produksi.
- **Artefak kanonik:** `docs/evidence/supply-chain-modernization/supply-chain-remediation-ledger_20260729.md`
  (SBOM: `*-cyclonedx.json`; hasil scan: `*-image-trivy.json`;
  `backend-sbom-trivy-audit.json`)
- **Baseline pra-modernisasi (dipertahankan sebagai bukti "sebelum"):**
  `docs/evidence/supply-chain/dependency-audit_20260729.md` — 29 advisori
  Composer (4 high, 19 medium, 4 low, 2 tanpa severity) dan 2 finding npm
  sebelum remediasi.

---

## Bukti pendukung/operasional tambahan

Bukti berikut mendukung narasi biaya/latensi dan smoke test operasional;
tidak masuk ke tabel "Supported Results" utama di `docs/RESEARCH.md` tetapi
tetap relevan untuk pembahasan kelayakan operasional.

| Bukti | Ringkasan | Path |
| --- | --- | --- |
| Analisis latensi & biaya | IDS deterministik: rerata 194.23 ms/request (5.15 req/detik); dedup: tidak menambah beban klasifikasi; LLM-only: rerata 16838.88 ms (p50 7748 ms, p95 53953.25 ms); AI Insight poisoned-log: rerata 5517.35 ms (p50 10 ms, p95 22401.6 ms) | `docs/evidence/latency-cost-analysis/` |
| Smoke test fungsional LMS | Snapshot 2026-07-22: 50/50 lolos. Snapshot 2026-08-05: 19/22 lolos — 3 gagal karena kredensial seed login (admin/student/auditor) tidak berfungsi saat run tersebut, bukan kegagalan IDS/keamanan | `docs/evidence/functional-lms-smoke/` |
| Smoke keamanan web risiko-tinggi | 5/5 kasus lolos (CSRF-like, dan skenario risiko tinggi lain) — pencegahan, bukan deteksi payload IDS | `docs/evidence/high-risk-web-security/` |

## Dataset dasar

- `docs/evidence/custom-dataset/custom-ids-dataset_20260719_061846.csv` —
  dataset IDS sintetis buatan sendiri (7682 sampel: 6682 serangan + 1000
  normal), dipakai oleh poin 1, 2, dan 6 di atas. Tidak berisi data siswa,
  guru, atau data produksi nyata.

## Catatan kurasi (2026-08-08)

Sebagai bagian dari permintaan kurasi ini, item berikut dihapus dari
`docs/evidence/` karena kosong, duplikat, atau merupakan run
development/iteratif yang sudah digantikan oleh artefak final yang dikutip
di atas (bukan bagian dari hasil final manapun):

- `injection-test/` — folder kosong.
- `combined-comparison/` — snapshot perbandingan 2026-07-19, tidak
  direferensikan skrip/dokumen manapun, digantikan `final-paper-comparison/`.
- `backend-massive-comparison/` — 10 pasangan run interim (2026-07-21 s.d.
  2026-07-22 pagi) sebelum run kanonik `*_20260722_043433*`.
- `poisoned-log-resilience/*_051231*` — run interim 40-kasus, digantikan run
  kanonik 80-kasus `*_064532*`.
- `ablation-study/ids-ablation-study_*.json/csv` (root) — pendekatan ablasi
  sintesis-dari-evidence-lama, digantikan sepenuhnya oleh
  `implementation-level/ids-feature-ablation-final_*`.
- `ablation-study/implementation-level/ids-feature-ablation_20260729_031423*`,
  `_031911*`, dan `no_ids/backend-massive-results_20260729_030453*` — run
  interim yang digantikan oleh `*-final_20260729_031916*` dan
  `no_ids/*_031858*`.
- `model-sensitivity/qwen-qwen3.7-flash/`, `-clean/`,
  `xiaomi-mimo-v2.5/`, `-clean/` — folder kosong sisa penamaan sebelum
  konvensi `-1000` dipakai.

Item yang **sengaja dipertahankan** meski tidak masuk tabel kanonik, karena
punya nilai naratif "sebelum vs sesudah":

- `docs/evidence/final-comparison/` — dipakai sebagai sumber oleh
  `final-paper-comparison/` dan skrip ablasi.
- `docs/evidence/before-fix/` dan `after-fix/` — bukti before/after perbaikan
  IDS skala kecil (120 kasus, 2026-07-19).
- `docs/evidence/supply-chain/dependency-audit_20260729.md` — baseline
  pra-modernisasi yang menjadi pembanding
  `supply-chain-modernization/supply-chain-remediation-ledger_20260729.md`.

## Batasan klaim

Ringkas dari `docs/RESEARCH.md` — baca dokumen tersebut sebelum mengutip
angka di atas dalam manuskrip:

- Semua hasil adalah eksperimen lokal terkontrol, bukan bukti performa di
  internet nyata, keamanan produksi, kepatuhan ASVS penuh, universalitas
  model, atau kesiapan deployment sekolah.
- Jangan klaim mitigasi otonom, risiko false-positive nol, atau ketahanan
  prompt-injection universal.
- Hasil LLM (poin 3, 3b, 4, 7) tidak bit-for-bit reproducible karena sifat
  sampling — variasi kecil antar-run adalah keterbatasan terdokumentasi.
