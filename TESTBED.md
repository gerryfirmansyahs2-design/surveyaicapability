# Testbed simulasi pengaduan

Buka `simulasi.html` melalui GitHub Pages. Peserta terdaftar masuk menggunakan NIM dan kode undangan yang sama dengan pretest. Supabase menetapkan tiga urutan mode dan paket berdasar nomor ID pada setiap jenjang. Pasangan alokasi dirotasi per enam nomor. Keseimbangan aktual perlu diperiksa jika ada peserta yang tidak menyelesaikan ketiga sesi.

## Protokol awal

- Peserta mendapat instruksi per sesi serta tautan ke `briefing.html` setelah pretest dan sebelum timer dimulai. Nomor sesi mengikuti urutan yang ditugaskan. Nama mode aktual ditampilkan selama sesi; kode A/B/C disimpan sebagai metadata. Catat pembaruan briefing ini sebagai perubahan antarmuka pilot untuk membedakan pengamatan sebelum dan sesudah penerbitan.
- Setiap sesi memuat tiga fase, masing-masing 75 detik. Kasus masuk pada detik 0, 20 dan 40 relatif terhadap awal fase. Timer server tetap berjalan setelah halaman ditutup. Setelah masuk lagi, peserta kembali ke posisi yang tersimpan.
- Pada perubahan aturan, beberapa keluaran agen sengaja memakai aturan lama. Paket, jadwal, dan keluaran bersifat deterministik.
- Setelah setiap sesi peserta mengisi tiga pertanyaan. Refleksi opsional muncul pada sesi ketiga. Durasi dan kesetaraan paket masih perlu dikonfirmasi melalui pilot peserta.

## Data dan pengukuran

| Tabel privat | Isi |
|---|---|
| sim_private.sessions | ID sesi, ID penelitian, urutan, mode, paket, waktu mulai, kuesioner dan refleksi. |
| sim_private.events | Waktu server, peristiwa kedatangan/pengiriman otomatis, tindakan peserta, tujuan sebelum dan sesudah. |
| sim_private.snapshots | Salinan kasus dengan status, tujuan pertama, tujuan akhir, dan ketepatan pada batas setiap fase. |
| sim_private.scenarios | Bank 27 kasus dengan kunci penilaian. |

Untuk skor setiap fase, gunakan kasus yang masuk pada fase tersebut dan nilai dari snapshot fase yang sama. Untuk pemulihan kasus lama, bandingkan status kasus terdampak pada akhir fase gangguan dan akhir pemulihan. Ekspor melalui akses admin. Pisahkan data uji `S1-00` dari analisis. Skema ada di `testbed.sql`. Muatan bank kasus dan kunci diimpor secara privat ke Supabase dan tidak disertakan dalam repositori.

Sebelum pengumpulan data utama, jalankan pilot peserta, periksa kejelasan instruksi, uji koneksi ulang, dan tetapkan durasi final serta rencana analisis.
