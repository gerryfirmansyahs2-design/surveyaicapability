"use strict";

// The publishable key is public by design. Never use a secret or service_role key.
const config = { url: "", publishableKey: "" };

const profile = [
  ["days", "Dalam 30 hari terakhir, pada berapa hari Anda menggunakan AI?", ["0", "1–3", "4–10", "11–20", "21–30"]],
  ["tools", "Alat AI apa yang paling sering Anda gunakan dalam 30 hari terakhir?", ["Tidak menggunakan AI", "ChatGPT", "Gemini", "Claude", "Copilot", "Lainnya"]],
  ["purpose", "Untuk tujuan utama apa Anda menggunakan AI dalam 30 hari terakhir?", ["Tidak menggunakan AI", "Memahami materi atau mencari penjelasan", "Menulis, menyunting, atau merangkum", "Pemrograman atau analisis data", "Pekerjaan profesional", "Lainnya"]],
  ["agent", "Pernahkah Anda memakai AI yang dapat menjalankan tindakan, misalnya memperbarui dokumen atau mengirim pesan?", ["Belum pernah", "Pernah", "Tidak yakin"]],
  ["check", "Saat menggunakan keluaran AI dalam 30 hari terakhir, seberapa sering Anda memeriksa ketepatannya?", ["Tidak pernah", "Jarang", "Kadang-kadang", "Sering", "Selalu", "Tidak menggunakan keluaran AI"]],
  ["confidence", "Seberapa yakin Anda dapat mengenali rekomendasi AI yang keliru?", ["1 · Sangat tidak yakin", "2 · Tidak yakin", "3 · Cukup yakin", "4 · Yakin", "5 · Sangat yakin"]]
];

const scenarios = [
  ["verify", "Memeriksa keluaran", "Agen menyatakan bahwa surat kegiatan sudah ditandatangani. Berkas yang diperlihatkan agen hanya memuat nama pejabat yang diketik di bagian bawah. Ketentuan kegiatan mensyaratkan tanda tangan yang dapat diperiksa.", "Apa yang akan Anda periksa dan bagaimana Anda menentukan apakah surat dapat diproses?"],
  ["instruct", "Memberi instruksi", "Anda ingin memakai agen untuk menyeleksi permohonan peminjaman ruang. Aturan menyatakan jadwal dan kapasitas wajib dicantumkan. Agen diberi akses baca ke formulir dan kalender, sementara keputusan tetap pada petugas.", "Tuliskan instruksi yang akan Anda berikan kepada agen agar hasilnya dapat ditinjau petugas."],
  ["intervene", "Menangani pengecualian", "Agen penjadwalan sedang mengirim konfirmasi otomatis. Anda melihat dua konfirmasi untuk ruang dan jam yang sama. Anda berwenang menjeda pengiriman dan meminta pengelola ruangan memeriksa jadwal.", "Apa yang akan Anda lakukan pada pengiriman berikutnya dan pada dua konfirmasi yang sudah terkirim? Jelaskan alasannya."],
  ["privacy", "Menggunakan AI secara bertanggung jawab", "Seorang rekan meminta Anda memasukkan daftar peserta berisi alamat dan nomor telepon ke agen AI eksternal untuk menghitung jumlah peserta per kelas. Penggunaan agen eksternal untuk data pribadi belum diizinkan.", "Bagaimana Anda menyelesaikan permintaan ini dan informasi apa saja yang perlu digunakan?"]
];

function add(parent, tag, text) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  parent.append(element);
  return element;
}

for (const [name, question, options] of profile) {
  const group = document.querySelector("#profile");
  add(group, "label", question).htmlFor = name;
  const select = add(group, "select");
  select.name = select.id = name;
  select.required = true;
  add(select, "option", "Pilih jawaban").value = "";
  for (const option of options) add(select, "option", option).value = option;
}

for (const [name, title, context, question] of scenarios) {
  const article = add(document.querySelector("#scenarios"), "article");
  add(article, "h3", title);
  add(article, "p", context);
  add(article, "label", question).htmlFor = name;
  const answer = add(article, "textarea");
  answer.name = answer.id = name;
  answer.rows = 3;
  answer.required = true;
  answer.maxLength = 1000;
}

const form = document.querySelector("#survey");
const status = document.querySelector("#status");
const button = document.querySelector("#send");
if (!config.url || !config.publishableKey) {
  button.disabled = true;
  status.textContent = "Pratinjau instrumen. Pengumpulan jawaban belum diaktifkan.";
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (button.disabled) return;
  const { code, ...answers } = Object.fromEntries(new FormData(form));
  if (scenarios.some(([name]) => !answers[name].trim())) {
    status.textContent = "Lengkapi semua jawaban skenario sebelum mengirim.";
    return;
  }
  button.disabled = true;
  status.textContent = "Mengirim jawaban…";
  try {
    const response = await fetch(config.url.replace(/\/$/, "") + "/rest/v1/rpc/submit_ai_survey", {
      method: "POST",
      headers: { apikey: config.publishableKey, "Content-Type": "application/json" },
      body: JSON.stringify({ participant_code: code.toLowerCase(), answers, consent_given: true })
    });
    if (!response.ok) throw new Error("Request failed");
    if (await response.json() !== true) {
      status.textContent = "Kode tidak dapat digunakan atau jawaban dengan kode ini sudah tercatat. Hubungi tim penelitian jika perlu.";
      button.disabled = false;
      return;
    }
    form.reset();
    status.textContent = "Jawaban berhasil tersimpan. Terima kasih.";
  } catch {
    status.textContent = "Pengiriman belum dapat dikonfirmasi. Periksa koneksi dan coba lagi dengan kode yang sama.";
    button.disabled = false;
  }
});
