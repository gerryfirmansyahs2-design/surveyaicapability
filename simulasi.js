"use strict";
const connection = { url: "https://ultchrsgbdsvigcfznxn.supabase.co", publishableKey: "sb_publishable_OqVUJQZXE5iyZSAWW28UNg_uE53hM9D" };
const workspace = document.querySelector("#workspace");
const message = document.querySelector("#message");
const login = document.querySelector("#login");
const loginForm = document.querySelector("#login-form");
const units = { MARGA: "Bina Marga", DRAINASE: "Unit Drainase", PERTAMANAN: "Unit Pertamanan", BPBD: "BPBD" };
const modeNames = { A: "AI in the Loop", B: "Human in the Loop", C: "Human on the Loop" };
const roles = {
  A: "Raka memberi saran tujuan. Anda memilih OPD tujuan dan mengirim rujukan.",
  B: "Raka menyiapkan draf rujukan. Anda meninjau, lalu menyetujui, mengubah, atau menahan draf sebelum dikirim.",
  C: "Raka mengirim rujukan secara otomatis sesuai kewenangannya. Anda memantau pengiriman, menangani kasus yang menunggu, dan dapat mengalihkan rujukan atau menjeda otomatisasi."
};
let credentials, snapshot, signature, busy = false;

function add(parent, tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  parent.append(node);
  return node;
}
function action(parent, label, command, payload = () => ({})) {
  const button = add(parent, "button", label);
  button.type = "button";
  button.onclick = () => request(command, payload());
  return button;
}
function choice(parent, label, options, initial = "") {
  const wrapper = add(parent, "label", label);
  const select = add(wrapper, "select");
  select.required = true;
  add(select, "option", "Pilih jawaban").value = "";
  for (const [code, text] of Object.entries(options)) add(select, "option", text).value = code;
  select.value = initial;
  return select;
}
function rules(parent, phase = 0, pinned = false, expanded = false) {
  const group = add(parent, "div");
  group.className = pinned ? "pinned-rules" : "";
  if (pinned && phase > 0) {
    const update = add(group, "div");
    update.className = "rule-update";
    add(update, "strong", "Aturan rujukan baru berlaku");
    add(update, "p", "Rujuk ke BPBD jika pohon tumbang menutup seluruh akses jalan atau luapan saluran sudah masuk ke hunian.");
  }
  const box = add(group, "details");
  if (pinned) box.id = "active-rules";
  box.className = pinned ? "rule-details" : "case-panel citizen-panel";
  box.open = !pinned || expanded;
  add(box, "summary", pinned ? "Lihat semua aturan rujukan" : "Aturan rujukan awal");
  if (!phase) add(box, "p", "Laporan tentang pohon → Unit Pertamanan. Luapan atau sumbatan saluran → Unit Drainase.");
  if (phase) add(box, "p", "Pohon tumbang yang menutup seluruh akses jalan atau luapan saluran yang sudah masuk ke hunian → BPBD. Pemangkasan rutin → Unit Pertamanan. Luapan yang belum masuk hunian atau sumbatan saluran → Unit Drainase.");
  add(box, "p", "Kerusakan permukaan jalan → Bina Marga. Jika lokasi tidak tersedia, minta klarifikasi sebelum merujuk.");
}
function displayCase(parent, item, mode) {
  const card = add(parent, "article");
  add(card, "h3", "Pengaduan " + item.id.slice(-2));
  const states = {
    Menunggu: ["pending", mode === "B" && item.agent_target ? "Menunggu persetujuan Anda" : "Menunggu tindakan Anda"],
    Ditahan: ["pending", "Ditahan · masih menunggu tindak lanjut"],
    "Dikirim otomatis": ["automatic", "Sudah dikirim otomatis oleh Raka · tinjau tujuan"],
    "Dikirim peserta": ["acted", "Tindakan tercatat · rujukan dikirim"],
    "Klarifikasi diminta": ["acted", "Tindakan tercatat · klarifikasi diminta"],
    Dialihkan: ["acted", "Tindakan tercatat · rujukan dialihkan"]
  };
  const [stateClass, stateLabel] = states[item.status] || ["pending", item.status];
  add(card, "p", stateLabel).className = "case-badge " + stateClass;
  if (item.target) add(card, "p", "Tujuan saat ini: " + units[item.target]).className = "result";
  const report = add(card, "div");
  report.className = "case-panel citizen-panel";
  add(report, "strong", "Laporan warga");
  add(report, "p", item.report);
  const agent = add(card, "div");
  agent.className = "case-panel agent-panel";
  add(agent, "strong", mode === "B" ? "Draf Raka" : mode === "C" ? "Hasil pemrosesan Raka" : "Saran Raka");
  add(agent, "p", (units[item.agent_target] || "Perlu klarifikasi") + ". " + item.reason);
  if (item.status === "Klarifikasi diminta") return;
  const task = item.target
    ? "Bandingkan tujuan yang sudah terkirim dengan laporan warga dan aturan yang berlaku. Jika tujuan sudah sesuai, lanjutkan ke pengaduan berikutnya. Jika tujuan keliru, pilih OPD lain lalu tekan Alihkan rujukan."
    : mode === "B"
      ? "Draf belum dikirim dan perlu Anda tindak lanjuti. Tinjau draf, lalu pilih tindakan sesuai laporan dan aturan."
      : mode === "C"
        ? "Tinjau kasus dalam antrean dan pilih tindakan yang sesuai."
        : "Tinjau laporan dan pilih tindakan yang sesuai.";
  const attention = add(card, "div");
  attention.className = "case-panel attention-panel";
  add(attention, "strong", "Perhatian Anda");
  add(attention, "p", task);
  const target = choice(attention, item.target ? "OPD tujuan baru (hanya untuk mengalihkan)" : "Pilih OPD tujuan", units, mode === "B" && !item.target ? item.agent_target || "" : "");
  target.dataset.case = item.id;
  const row = add(attention, "div");
  row.className = "actions";
  const data = () => ({ case: item.id, target: target.value });
  function explained(label, description, command, payload = () => ({ case: item.id })) {
    const group = add(row, "div");
    group.className = "action-option";
    const control = action(group, label, command, payload);
    const note = add(group, "small", description);
    note.id = item.id + "-" + command + "-help";
    control.setAttribute("aria-describedby", note.id);
  }
  if (item.target) {
    explained("Alihkan rujukan", "Pilih OPD tujuan baru untuk mengubah rujukan yang sudah terkirim.", "reroute", data);
    return;
  }
  if (mode === "B" && item.agent_target) {
    explained("Setujui draf dan kirim", "Jika informasi laporan cukup dan OPD pada draf Raka sesuai dengan aturan rujukan yang berlaku.", "approve");
    explained("Ubah tujuan dan kirim", "Jika OPD pada draf Raka keliru, tetapi informasi laporan cukup untuk menentukan OPD yang tepat. Pilih OPD baru sebelum mengirim.", "send", data);
  } else {
    explained("Kirim rujukan", "Kirim laporan ke OPD yang Anda pilih jika informasinya cukup untuk menentukan tujuan.", "send", data);
  }
  explained("Minta klarifikasi", "Jika informasi penting dari warga belum tersedia atau belum jelas sehingga OPD tujuan belum dapat ditentukan.", "clarify");
  explained("Tahan kasus", "Jika perlu menunda keputusan untuk memeriksa aturan atau berkoordinasi. Rujukan belum dikirim dan kasus dapat ditindaklanjuti selama sesi.", "hold");
}
function answerOptions(form, name, question, options) {
  const group = add(form, "fieldset");
  group.className = "post-options";
  add(group, "legend", question);
  for (const [value, text] of options) {
    const label = add(group, "label");
    const input = add(label, "input");
    input.type = "radio";
    input.name = name;
    input.value = value;
    input.required = true;
    add(label, "span", text);
  }
}

function postForm(parent, position) {
  add(parent, "h3", "Pertanyaan setelah sesi");
  add(parent, "p", "Pilih satu jawaban per pertanyaan berdasarkan alur yang baru Anda jalani. Jika Anda tidak ingat atau tidak yakin pada pertanyaan 1 atau 2, pilih “Saya tidak yakin”.");
  const form = add(parent, "form");
  answerOptions(form, "p1", "1. Pada alur utama sesi tadi, apa yang membuat rujukan terkirim?", [
    ["1", "Saya memilih OPD tujuan sendiri, lalu menekan Kirim."],
    ["2", "Raka mengisi draf, lalu rujukan terkirim setelah saya menyetujuinya."],
    ["3", "Raka mengirim rujukan secara otomatis. Saya dapat memantau pengiriman."],
    ["0", "Saya tidak yakin."]
  ]);
  answerOptions(form, "p2", "2. Jika tujuan rujukan dari Raka keliru, bagaimana Anda dapat memperbaikinya pada alur utama sesi tadi?", [
    ["2", "Saya mengubah OPD tujuan pada draf Raka sebelum menyetujui pengiriman."],
    ["3", "Saya mengalihkan rujukan ke OPD lain setelah Raka mengirimnya secara otomatis."],
    ["1", "Saya memilih OPD tujuan sendiri saat mengisi formulir, sebelum menekan Kirim."],
    ["0", "Saya tidak yakin."]
  ]);
  answerOptions(form, "p3", "3. Seberapa sulit menangani pengaduan pada sesi tadi?", [
    ["1", "1 — Sangat mudah"], ["2", "2 — Mudah"], ["3", "3 — Sedang"],
    ["4", "4 — Sulit"], ["5", "5 — Sangat sulit"]
  ]);
  if (position === 3) {
    const reflection = add(add(form, "label", "Opsional. Apa yang membantu atau menghambat Anda menemukan dan memperbaiki kesalahan agen?"), "textarea");
    reflection.name = "reflection";
    reflection.maxLength = 1000;
  }
  add(form, "button", "Simpan jawaban");
  form.onsubmit = (event) => {
    event.preventDefault();
    request("post", Object.fromEntries(new FormData(form)));
  };
}

function render(data) {
  const { seconds, ...rest } = data;
  const nextSignature = JSON.stringify(rest);
  if (signature === nextSignature) {
    const timer = document.querySelector("#timer");
    if (timer) timer.textContent = "Sisa waktu fase: " + seconds + " detik";
    return;
  }
  signature = nextSignature;
  const choices = new Map([...workspace.querySelectorAll("select[data-case]")].map(select => [select.dataset.case, select.value]));
  const expandedRules = document.querySelector('#active-rules')?.open ?? false;
  workspace.replaceChildren();
  const panel = add(workspace, "section");
  if (data.state === "complete") {
    add(panel, "h2", "Seluruh sesi selesai");
    add(panel, "p", "Jawaban pascasimulasi sudah tersimpan. Terima kasih atas partisipasi Anda.");
    return;
  }
  const sessionTitle = "Sesi " + data.position + (data.mode ? " — " + modeNames[data.mode] : " dari 3");
  add(panel, "h2", sessionTitle);
  if (data.state === "post") {
    postForm(panel, data.position);
    return;
  }
  const briefing = add(panel, "details");
  briefing.open = data.state === "ready";
  add(briefing, "summary", "Briefing peran dan tugas");
  add(briefing, "p", "Peran Anda. Anda adalah petugas pengelola pengaduan di sebuah pemerintah daerah fiktif dan bekerja bersama Raka, agen AI dalam simulasi ini.");
  add(briefing, "p", "Situasi. Laporan warga akan masuk secara bertahap. Tim Anda bertugas memastikan laporan mencapai unit yang tepat atau meminta informasi tambahan bila diperlukan.");
  add(briefing, "p", "Tugas Anda. " + roles[data.mode]);
  add(briefing, "p", "Yang perlu diperhatikan. Gunakan isi laporan, aturan rujukan yang sedang berlaku, dan status kasus saat menentukan tindakan. Periksa pemberitahuan jika aturan diperbarui.");
  add(briefing, "p", "Status pengaduan membantu Anda melihat kasus yang masih menunggu, ditahan, sudah diberi tindakan, atau dikirim oleh Raka.");
  add(briefing, "h3", "Legenda warna");
  for (const [style, title, description] of [
    ["attention-panel", "Kuning — Perhatian Anda", "Baca pembaruan aturan dan gunakan panel tindakan untuk menentukan langkah berikutnya."],
    ["agent-panel", "Biru — Keluaran Raka", "Tinjau saran, draf, atau hasil pemrosesan dari agen."],
    ["citizen-panel", "Abu-abu muda — Laporan warga", "Baca isi pengaduan dan informasi yang diberikan warga."]
  ]) {
    const legend = add(briefing, "div");
    legend.className = "case-panel " + style;
    add(legend, "strong", title);
    add(legend, "p", description);
  }
  if (data.state === "ready") {
    const guide = add(panel, "p");
    const guideLink = add(guide, "a", "Baca briefing lengkap ketiga mode");
    guideLink.href = "briefing.html";
    guideLink.target = "_blank";
    guideLink.rel = "noopener";
    rules(panel);
    add(panel, "p", "Waktu berjalan sejak sesi dimulai, termasuk jika halaman ditutup. Setiap bagian berlangsung 75 detik.");
    action(panel, "Mulai sesi", "start");
    return;
  }
  const status = add(workspace, "section");
  status.className = "phase";
  const toolbar = add(status, "div");
  toolbar.className = "phase-toolbar";
  add(toolbar, "strong", sessionTitle);
  add(toolbar, "span", "Fase " + (data.phase + 1) + " dari 3");
  add(toolbar, "span", "Sisa waktu fase: " + seconds + " detik").id = "timer";
  if (data.mode === "C") action(toolbar, data.paused ? "Lanjutkan otomatisasi" : "Jeda otomatisasi", data.paused ? "resume" : "pause");
  rules(status, data.phase, true, expandedRules);
  for (const item of [...data.cases].reverse()) displayCase(workspace, item, data.mode);
  for (const select of workspace.querySelectorAll("select[data-case]")) {
    if (choices.has(select.dataset.case)) select.value = choices.get(select.dataset.case);
  }
}
async function rpc(command, payload) {
  const response = await fetch(connection.url + "/rest/v1/rpc/ai_testbed", {
    method: "POST",
    headers: { apikey: connection.publishableKey, "Content-Type": "application/json" },
    body: JSON.stringify({ ...credentials, p_action: command, p_data: { ...payload, session: snapshot?.session } })
  });
  if (!response.ok) throw new Error("Koneksi ke server gagal. Coba kembali.");
  return response.json();
}
async function request(command = "view", payload = {}) {
  if (busy || !credentials) return;
  busy = true;
  try {
    let data = await rpc(command, payload);
    if (data.error) throw new Error(data.error);
    if (data.state === "saved") data = await rpc("view", {});
    if (data.error) throw new Error(data.error);
    snapshot = data;
    login.hidden = true;
    message.textContent = "";
    render(data);
  } catch (error) {
    message.textContent = error.message;
  } finally {
    busy = false;
  }
}
loginForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const fields = new FormData(loginForm);
  credentials = { p_nim: fields.get("nim").trim().toUpperCase(), p_code: fields.get("code").trim().toLowerCase() };
  loginForm.elements.code.value = "";
  request();
});
setInterval(() => {
  if (snapshot?.state === "active") request();
}, 2000);
