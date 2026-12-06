# Survei kapabilitas AI

Draf instrumen untuk uji coba disertasi. Target eksperimen utama adalah 50 mahasiswa S1 dan 50 mahasiswa S2. Profil dan pretest diambil sekali per peserta. Gunakan ID penelitian yang sama pada simulasi A, B, dan C. Sepuluh aparatur merupakan kelompok eksploratoris terpisah. Sistem kode yang disediakan di sini mencakup cohort mahasiswa.

## Landasan dan pengukuran

| Bagian | Landasan | Operasionalisasi |
|---|---|---|
| Pengalaman dan persepsi | [Carolus dkk. (2023), MAILS](https://doi.org/10.1016/j.chbah.2023.100014) memberi contoh pendekatan kuesioner literasi AI. | Enam butir profil yang disusun untuk studi ini, termasuk pengalaman dan satu butir keyakinan verifikasi. Analisis sebagai indikator terpisah. |
| Kapabilitas awal | [Long dan Magerko (2020)](https://doi.org/10.1145/3313831.3376727) memberi kerangka konseptual kompetensi literasi AI. | Empat respons tertulis tentang verifikasi, formulasi instruksi, intervensi, dan penggunaan yang bertanggung jawab. Ini mengukur unjuk kerja tertulis pada skenario. |
| Penyesuaian konteks | [UNESCO](https://connect.unevoc.unesco.org/home/Digital%2BCompetence%2BFrameworks/lang%3Den/id%3D31) untuk konteks aparatur, [SFIA 9](https://sfia-online.org/en/sfia-9) untuk keterampilan dan tanggung jawab, [SKKNI](https://jdih.kemnaker.go.id/peraturan/detail/3020/keputusan-menteri-ketenagakerjaan-nomor-103-tahun-2026) untuk kriteria yang sesuai subbidang pekerjaan, serta [NIST NICE](https://www.nist.gov/itl/applied-cybersecurity/nice/nice-framework-resource-center/about/nice-framework-latest-updates) untuk aspek keamanan. | Pakar memeriksa relevansi setiap indikator terhadap peran peserta. Referensi tersebut menjadi rujukan isi dan konteks instrumen. |
| Resiliensi kinerja | Diukur di dalam simulasi A, B, dan C. | Gunakan log perilaku untuk menilai perubahan penyelesaian kasus dari kondisi normal ke gangguan dan pemulihan. |

Butir ditulis untuk penelitian ini. Draf ini belum memiliki bukti validitas dan reliabilitas. Untuk penetapan versi penelitian, lakukan penelaahan isi oleh pakar, wawancara kognitif pada perwakilan S1 dan S2, serta pilot dengan dua penilai. Simpan rubrik per kasus dan contoh jawaban secara privat. Untuk setiap skenario, siapkan tiga kriteria perilaku yang dapat diamati dan beri satu poin per kriteria, sehingga skor kasus 0–3. Skor total 0–12 dapat dipakai sebagai indeks awal jika cakupan isi dan konsistensi penilaian mendukung. Pertahankan skor per skenario dan laporkan kesepakatan penilai sebelum rekonsiliasi. Frekuensi dan keyakinan tidak masuk skor tersebut.

Gunakan pretest sebelum pengarahan mode. Pertahankan materi pretest yang berbeda dari tugas simulasi. Sebelum rekrutmen, lengkapi informasi persetujuan sesuai protokol kampus, termasuk kontak penelitian, masa penyimpanan, dan tata cara penarikan data. Data berkode tetap dapat ditautkan ke individu oleh tim yang memegang daftar pasangan kode. Pisahkan daftar itu dari data analisis.

## Penetapan level kapabilitas awal

Laporkan **profil empat dimensi** per peserta: verifikasi, instruksi dan batas tindakan, intervensi, serta penggunaan data yang aman. Pertanyaan tentang jumlah alat, frekuensi penggunaan, dan keyakinan diri menjadi data profil. Simpan skor kapabilitas awal sebelum peserta menjalani ketiga mode eksperimen.

| Level usulan | Deskripsi perilaku |
|---|---|
| 0 — Belum tampak | Jawaban belum menunjukkan tindakan yang sesuai dengan situasi. |
| 1 — Dasar | Peserta mengenali sebagian persoalan atau menyebut tindakan umum, dengan langkah penting yang masih terlewat. |
| 2 — Mandiri pada tugas terstruktur | Peserta memilih tindakan inti yang sesuai dengan informasi, aturan, dan kewenangannya, serta memberi alasan yang relevan. |
| 3 — Mampu menangani pengecualian | Peserta memenuhi kriteria tingkat sebelumnya dan menunjukkan langkah lanjutan yang tepat untuk mengelola ketidakpastian, pengecualian, atau dampak tindakan. |

Deskriptor ini merupakan usulan untuk pilot. Turunkan menjadi jangkar perilaku spesifik per soal dan simpan rubrik rinci secara privat. Satu soal per dimensi memberi indikasi awal, sehingga tambahkan tugas paralel atau observasi praktik bila level individu akan dipakai untuk keputusan penting. Siapkan dua penilai, gunakan respons pilot untuk membandingkan kesepakatan sebelum rekonsiliasi, lalu tetapkan aturan klasifikasi sebelum pengumpulan data utama. Jangan mengubah ambang setelah melihat hasil simulasi.

Jika dibutuhkan ringkasan satu tingkat, uji aturan konservatif **tingkat tertinggi yang dicapai di semua dimensi**. Contoh skor 3, 2, 1, 3 menghasilkan tingkat minimum terkonfirmasi 1 dan tetap ditampilkan bersama profil lengkap. Jawaban hilang diberi status belum dapat dinilai. Untuk analisis moderasi, simpan skor numerik awal dan tetapkan aturan agregasinya sebelum analisis. Level digunakan untuk pelaporan profil dan dibedakan dari konfigurasi A, B, dan C, yang merupakan pengaturan pembagian kewenangan dalam eksperimen.

## Menjalankan formulir

Proyek Supabase `surveyaicapability` menggunakan region Singapura. Skema `storage.sql` sudah diterapkan pada proyek tersebut. Untuk proyek baru, jalankan skrip satu kali. Formulir menggunakan URL proyek dan publishable key. Gunakan GitHub Pages dari branch `main`, folder root, untuk menyajikan formulir.

### Mendaftarkan peserta

Untuk proyek baru, terapkan `storage.sql`, `testbed.sql`, `admin.sql`, dan `short_invite_codes.sql` sesuai urutan tersebut. Dashboard menerbitkan kode acak 6 karakter. Kode lama tetap valid sampai diganti.

1. Siapkan daftar privat dengan dua kolom `participant_id` dan `nim`. Gunakan S1-01 sampai S1-50 dan S2-01 sampai S2-50. Simpan NIM sebagai teks agar angka nol di depan tetap ada.
2. Di dasbor privat Supabase, gunakan pola kueri berikut dengan pasangan ID dan NIM yang telah diperiksa. Contoh memakai data fiktif. Jangan commit daftar riil atau hasil kueri.
3. Bagikan kode undangan secara privat kepada masing-masing mahasiswa. Masukkan ID penelitian pada log simulasi A/B/C. Untuk ekspor analisis, gunakan tabel `ai_survey_responses`, yang menyimpan jawaban dan ID penelitian tanpa kolom NIM.

```sql
with roster(participant_id, nim) as (
  values ('S1-00', 'FIKTIF01')
), codes as materialized (
  select participant_id, upper(btrim(nim)) as nim,
         sim_private.generate_survey_code() as code
  from roster
), inserted as (
  insert into public.ai_survey_participants (participant_id, nim, code_hash)
  select participant_id, nim, sha256(convert_to(code, 'UTF8')) from codes
  returning participant_id
)
select codes.participant_id, codes.code from codes join inserted using (participant_id);
```

Pengiriman identik dikonfirmasi kembali tanpa menambah baris. Pengiriman berbeda dengan kode yang sama tidak menimpa respons. NIM disimpan di tabel pemetaan, dengan akses baca publik ditutup. Sebelum mengundang mahasiswa, uji satu peserta fiktif melalui tautan yang dipublikasikan dan periksa barisnya di dasbor.
