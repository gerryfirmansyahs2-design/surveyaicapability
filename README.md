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

1. Sajikan folder melalui server statis, misalnya dari root repo dengan `python3 -m http.server 8000`. Formulir berfungsi sebagai pratinjau sampai konfigurasi penyimpanan diisi.
2. Buat proyek Supabase dan jalankan `storage.sql` satu kali di SQL Editor.
3. Sebelum membuat kode produksi, lakukan uji dengan satu ID mahasiswa khusus, misalnya S1-00. Setelah verifikasi simpan, ulang kirim, dan ekspor dari dasbor privat, pisahkan atau hapus respons uji sesuai protokol.
4. Jalankan kueri berikut sekali untuk membuat 100 kode acak. Simpan hasil kueri di tempat yang hanya dapat diakses tim penelitian. Bagikan satu kode per peserta secara privat. Kolom `participant_id` seperti S1-01 dipakai untuk mencocokkan dengan log simulasi. Kode acak digunakan hanya untuk mengotorisasi pengiriman formulir.

```sql
with codes as materialized (
  select cohort || '-' || lpad(n::text, 2, '0') as id,
         replace(gen_random_uuid()::text, '-', '') as code
  from (values ('S1'), ('S2')) groups(cohort)
  cross join generate_series(1, 50) series(n)
), inserted as (
  insert into public.ai_survey_participants
  select id, sha256(convert_to(code, 'UTF8')) from codes
  on conflict do nothing
  returning participant_id
)
select id, code from codes join inserted on id = participant_id order by id;
```

5. Isi URL proyek dan **publishable key** Supabase pada `survey.js`. Simpan kunci rahasia, hasil kueri kode, dan CSV respons di luar repositori publik.
6. Di GitHub, pilih **Settings → Pages** dan publikasikan dari branch `main`, folder root, setelah formulir dan penyimpanan lulus uji.
7. Ekspor tabel `ai_survey_responses` secara privat. Kolom `answers` berisi JSON dengan indikator profil dan jawaban skenario.

Penyimpanan hanya menerima kode terbit yang valid. Pengiriman identik dengan kode yang sudah tercatat dikonfirmasi kembali tanpa membuat baris tambahan. Pengiriman dengan isi yang berbeda tidak menimpa jawaban. Akses baca tabel melalui peran publik ditutup.
