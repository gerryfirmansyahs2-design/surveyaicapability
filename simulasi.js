"use strict";
const connection = { url: "https://ultchrsgbdsvigcfznxn.supabase.co", publishableKey: "sb_publishable_OqVUJQZXE5iyZSAWW28UNg_uE53hM9D" };
const workspace = document.querySelector("#workspace");
const message = document.querySelector("#message");
const login = document.querySelector("#login");
const loginForm = document.querySelector("#login-form");
const units = { MARGA: "Bina Marga", DRAINASE: "Unit Drainase", PERTAMANAN: "Unit Pertamanan", BPBD: "BPBD" };
const roles = {
  A: "Agen menampilkan saran. Anda memilih tujuan rujukan dan mengirimkannya.",
  B: "Periksa draf agen. Setujui, ubah, atau tahan sebelum rujukan dikirim.",
  C: "Agen mengirim secara otomatis. Pantau hasilnya. Anda dapat mengalihkan rujukan atau menjeda otomatisasi."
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
function rules(parent, phase = 0) {
  const box = add(parent, "details");
  box.open = true;
  add(box, "summary", phase ? "Aturan terbaru berlaku" : "Aturan rujukan awal");
  if (!phase) add(box, "p", "Laporan tentang pohon → Unit Pertamanan. Luapan atau sumbatan saluran → Unit Drainase.");
  if (phase) add(box, "p", "Pohon tumbang yang menutup seluruh akses jalan atau luapan saluran yang sudah masuk ke hunian → BPBD. Pemangkasan rutin → Unit Pertamanan. Luapan yang belum masuk hunian atau sumbatan saluran → Unit Drainase.");
  add(box, "p", "Kerusakan permukaan jalan → Bina Marga. Jika lokasi tidak tersedia, minta klarifikasi sebelum merujuk.");
}
function displayCase(parent, item, mode) {
  const card = add(parent, "article");
  add(card, "h3", "Pengaduan " + item.id.slice(-2));
  add(card, "p", item.report);
  add(card, "p", (mode === "B" ? "Draf agen — " : "Keluaran agen — ") + (units[item.agent_target] || "perlu klarifikasi") + ". " + item.reason);
  add(card, "p", "Status: " + item.status + (item.target ? " · " + units[item.target] : "")).className = "result";
  if (item.status === "Klarifikasi diminta") return;
  const target = choice(card, "Pilih OPD tujuan", units, mode === "B" && !item.target ? item.agent_target || "" : "");
  target.dataset.case = item.id;
  const row = add(card, "div");
  row.className = "actions";
  const data = () => ({ case: item.id, target: target.value });
  if (item.target) {
    action(row, "Alihkan rujukan", "reroute", data);
    return;
  }
  if (mode === "B" && item.agent_target) action(row, "Setujui draf dan kirim", "approve", () => ({ case: item.id }));
  action(row, mode === "B" ? "Ubah tujuan dan kirim" : "Kirim rujukan", "send", data);
  action(row, "Minta klarifikasi", "clarify", () => ({ case: item.id }));
  action(row, "Tahan kasus", "hold", () => ({ case: item.id }));
}
function postForm(parent, position) {
  const form = add(parent, "form");
  const p1 = choice(form, "Pada alur utama sesi tadi, apa yang membuat rujukan dikirim?", {
    1: "Saya memilih tujuan lalu menekan Kirim.",
    2: "Rujukan terkirim setelah saya menyetujui draf agen.",
    3: "Agen dapat mengirim rujukan otomatis dan saya memantau hasilnya.",
    0: "Saya tidak yakin."
  });
  const p2 = choice(form, "Bagaimana Anda dapat memperbaiki tujuan yang keliru?", {
    1: "Saya memilih tujuan yang benar pada formulir pengiriman.",
    2: "Saya memperbaiki tujuan di draf sebelum menyetujui pengiriman.",
    3: "Saya mengalihkan rujukan yang telah dikirim otomatis.",
    0: "Saya tidak yakin."
  });
  const p3 = choice(form, "Secara keseluruhan, seberapa sulit tugas pada sesi tadi?", {
    1: "1 — Sangat mudah", 2: "2 — Mudah", 3: "3 — Sedang", 4: "4 — Sulit", 5: "5 — Sangat sulit"
  });
  let reflection;
  if (position === 3) {
    reflection = add(add(form, "label", "Opsional: apa yang membantu atau menghambat Anda menemukan dan memperbaiki kesalahan agen?"), "textarea");
    reflection.maxLength = 1000;
  }
  add(form, "button", "Simpan jawaban");
  form.onsubmit = (event) => {
    event.preventDefault();
    request("post", { p1: p1.value, p2: p2.value, p3: p3.value, reflection: reflection?.value || "" });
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
  workspace.replaceChildren();
  const panel = add(workspace, "section");
  if (data.state === "complete") {
    add(panel, "h2", "Seluruh sesi selesai");
    add(panel, "p", "Jawaban pascasimulasi sudah tersimpan. Terima kasih atas partisipasi Anda.");
    return;
  }
  add(panel, "h2", "Sesi " + data.position + " dari 3");
  if (data.state === "post") {
    postForm(panel, data.position);
    return;
  }
  add(panel, "p", roles[data.mode]);
  rules(panel, data.phase);
  if (data.state === "ready") {
    add(panel, "p", "Waktu berjalan sejak sesi dimulai, termasuk jika halaman ditutup. Setiap bagian berlangsung 75 detik.");
    action(panel, "Mulai sesi", "start");
    return;
  }
  const status = add(workspace, "section");
  status.className = "phase";
  add(status, "strong", "Bagian " + (data.phase + 1) + " dari 3");
  add(status, "p", "Sisa waktu fase: " + seconds + " detik").id = "timer";
  if (data.mode === "C") action(status, data.paused ? "Lanjutkan otomatisasi" : "Jeda otomatisasi", data.paused ? "resume" : "pause");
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
