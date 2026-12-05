"use strict";

// The publishable key is public by design. Never use a secret or service_role key.
const config = { url: "https://ultchrsgbdsvigcfznxn.supabase.co", publishableKey: "sb_publishable_OqVUJQZXE5iyZSAWW28UNg_uE53hM9D" };

const profile = [
  ["days", "Dalam 30 hari terakhir, pada berapa hari Anda menggunakan AI?", ["0", "1–3", "4–10", "11–20", "21–30"]],
  ["tools", "Alat AI apa saja yang Anda gunakan dalam 30 hari terakhir?", ["Tidak menggunakan AI", "ChatGPT", "Gemini", "Claude", "Microsoft Copilot", "GitHub Copilot", "Perplexity", "NotebookLM", "Canva AI", "Lainnya"]],
  ["purpose", "Untuk kegiatan apa saja Anda menggunakan AI dalam 30 hari terakhir?", ["Tidak menggunakan AI", "Memahami materi atau mencari penjelasan", "Menulis, menyunting, atau merangkum", "Pemrograman", "Analisis data", "Membuat gambar, audio, atau video", "Otomatisasi pekerjaan", "Lainnya"]],
  ["agent", "Pernahkah Anda memakai AI yang dapat menjalankan tindakan, misalnya memperbarui dokumen atau mengirim pesan?", ["Belum pernah", "Pernah", "Tidak yakin"]],
  ["check", "Saat menggunakan keluaran AI dalam 30 hari terakhir, seberapa sering Anda memeriksa ketepatannya?", ["Tidak pernah", "Jarang", "Kadang-kadang", "Sering", "Selalu", "Tidak menggunakan keluaran AI"]],
  ["confidence", "Seberapa yakin Anda dapat mengenali rekomendasi AI yang keliru?", ["1 · Sangat tidak yakin", "2 · Tidak yakin", "3 · Cukup yakin", "4 · Yakin", "5 · Sangat yakin"]]
];

const scenarios = [
  [
    "verify",
    "Memeriksa kelengkapan surat",
    "Anda bertugas memeriksa surat permohonan kegiatan. Aturan menyatakan surat baru dapat diproses jika tanda tangan pejabat dapat diperiksa. Agen AI menandai surat sebagai lengkap dan menulis, “Surat sudah ditandatangani.” Pada berkas yang ditampilkan, Anda hanya melihat nama pejabat yang diketik di bagian bawah.",
    "Apa yang akan Anda periksa? Berdasarkan informasi yang tersedia, apakah surat bisa langsung diproses? Jelaskan alasan Anda."
  ],
  [
    "instruct",
    "Memberi instruksi kepada agen",
    "Anda menerima beberapa permohonan peminjaman ruang. Setiap permohonan harus memuat jadwal dan jumlah peserta. Jumlah peserta perlu dibandingkan dengan kapasitas ruang, dan jadwal perlu diperiksa terhadap kalender. Agen dapat membaca formulir dan kalender. Petugas berwenang memutuskan permohonan.",
    "Tuliskan pesan yang akan Anda kirim kepada agen. Jelaskan pekerjaan yang harus dilakukan agen, hasil yang perlu disajikan kepada petugas, dan batas tindakannya."
  ],
  [
    "intervene",
    "Menangani konfirmasi ganda",
    "Agen AI mengirim konfirmasi peminjaman ruang secara otomatis. Di riwayat pengiriman, Anda menemukan dua kelompok telah menerima konfirmasi untuk ruang dan jam yang sama. Anda berwenang menjeda pengiriman dan menghubungi pengelola ruangan. Anda belum tahu kelompok mana yang seharusnya mendapat ruang.",
    "Apa tindakan pertama Anda? Bagaimana Anda menangani dua konfirmasi yang sudah terkirim dan pengiriman berikutnya? Jelaskan alasan Anda."
  ],
  [
    "privacy",
    "Memilih data yang aman digunakan",
    "Seorang rekan meminta Anda menghitung jumlah peserta per kelas. Daftar yang tersedia berisi nama, kelas, alamat, dan nomor telepon. Rekan mengusulkan memasukkan daftar tersebut ke layanan AI eksternal. Organisasi belum mengizinkan penggunaan layanan itu untuk memproses data pribadi.",
    "Bagaimana Anda akan menghitung jumlah peserta per kelas? Sebutkan data yang diperlukan, apa yang Anda lakukan terhadap usulan rekan, dan alasannya."
  ]
];

function add(parent, tag, text) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  parent.append(element);
  return element;
}

const multipleFields = new Set(["tools", "purpose"]);

for (const [name, question, options] of profile) {
  const group = document.querySelector("#profile");
  if (multipleFields.has(name)) {
    const field = add(group, "fieldset");
    add(field, "legend", question);
    add(field, "small", "Pilih semua yang sesuai.");
    for (const option of options) {
      const label = add(field, "label");
      label.className = "check";
      label.style.display = "block";
      const checkbox = add(label, "input");
      checkbox.type = "checkbox";
      checkbox.name = name;
      checkbox.value = option;
      label.append(" ", option);
    }
    field.addEventListener("change", (event) => {
      const selected = event.target;
      if (!selected.checked) return;
      const noUse = "Tidak menggunakan AI";
      for (const checkbox of field.querySelectorAll("input")) {
        if (checkbox !== selected && (selected.value === noUse || checkbox.value === noUse)) {
          checkbox.checked = false;
        }
      }
    });
    continue;
  }
  add(group, "label", question).htmlFor = name;
  const select = add(group, "select");
  select.name = select.id = name;
  select.required = true;
  add(select, "option", "Pilih jawaban").value = "";
  for (const option of options) add(select, "option", option).value = option;
}

const scenarioGroup = document.querySelector("#scenarios");
add(scenarioGroup, "p", "Ada empat soal. Baca situasinya, lalu jawab semua bagian pertanyaan dengan kalimat Anda sendiri. Gunakan sekitar 2–4 kalimat bila cukup.");
const example = add(scenarioGroup, "details");
example.open = true;
add(example, "summary", "Contoh cara menjawab · tidak dinilai");
add(example, "p", "Situasi latihan. Rapat dijadwalkan pukul 10.00 dan perjalanan ke lokasi memerlukan 20 menit. Anda ingin tiba 10 menit lebih awal.");
add(example, "p", "Pertanyaan. Kapan Anda berangkat dan mengapa?");
add(example, "p", "Contoh jawaban. Saya berangkat pukul 09.30. Dengan perjalanan 20 menit, saya tiba pukul 09.50, yaitu 10 menit sebelum rapat.");

for (const [index, [name, title, context, question]] of scenarios.entries()) {
  const article = add(scenarioGroup, "article");
  add(article, "h3", `${index + 1}. ${title}`);
  const situation = add(article, "p", `Situasi. ${context}`);
  situation.id = `${name}-situation`;
  add(article, "label", `Pertanyaan. ${question}`).htmlFor = name;
  const answer = add(article, "textarea");
  answer.name = answer.id = name;
  answer.setAttribute("aria-describedby", situation.id);
  answer.rows = 4;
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
  const data = new FormData(form);
  const { code, nim, ...answers } = Object.fromEntries(data);
  for (const name of multipleFields) {
    const selections = data.getAll(name);
    if (!selections.length) {
      status.textContent = "Pilih minimal satu jawaban pada pertanyaan alat AI dan kegiatan penggunaan.";
      form.querySelector(`input[name="${name}"]`).focus();
      return;
    }
    answers[name] = selections.join(" | ");
  }
  const noUse = "Tidak menggunakan AI";
  if ([...multipleFields].some((name) => (answers[name] === noUse) !== (answers.days === "0"))) {
    status.textContent = "Sesuaikan jawaban alat dan kegiatan dengan jumlah hari penggunaan AI dalam 30 hari terakhir.";
    return;
  }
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
      body: JSON.stringify({ participant_code: code.toLowerCase(), student_number: nim.trim().toUpperCase(), answers, consent_given: true })
    });
    if (!response.ok) throw new Error("Request failed");
    if (await response.json() !== true) {
      status.textContent = "Pastikan NIM dan kode undangan cocok. Jawaban yang sudah tercatat tidak dapat ditimpa. Hubungi tim penelitian jika perlu.";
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
