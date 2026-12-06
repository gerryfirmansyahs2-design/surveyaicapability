"use strict";
const config = { url: "https://ultchrsgbdsvigcfznxn.supabase.co", publishableKey: "sb_publishable_OqVUJQZXE5iyZSAWW28UNg_uE53hM9D" };
const $ = (id) => document.getElementById(id);
const login = $("login"), editor = $("editor");
let token, participants = [], editing, reminderId, busy = false;
const study = new URL("./", location.href).href;
const timezone = new Intl.DateTimeFormat("id-ID", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Jakarta" });
const date = (value) => value ? timezone.format(new Date(value)) + " WIB" : "—";
const notice = (message) => { $("notice").textContent = message; };

function add(parent, tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  parent.append(node);
  return node;
}
function button(parent, label, handler) {
  const b = add(parent, "button", label);
  b.className = "secondary";
  b.onclick = handler;
}
async function api(path, data, auth) {
  const headers = { apikey: config.publishableKey, "Content-Type": "application/json" };
  if (auth) headers.Authorization = "Bearer " + auth;
  const response = await fetch(config.url + path, { method: "POST", headers, body: JSON.stringify(data) });
  const result = await response.json();
  if (!response.ok || result.error) {
    if (response.status === 401 && auth) resetLogin();
    throw new Error(result.message || result.msg || result.error_description || result.error || "Permintaan gagal.");
  }
  return result;
}
const rpc = (p_action, p_data = {}) => api("/rest/v1/rpc/ai_admin", { p_action, p_data }, token);
async function run(task) {
  if (busy) return;
  busy = true;
  notice("");
  try { await task(); } catch (error) { notice(error.message); }
  finally { busy = false; }
}
function status(p) {
  if (!p.pretest_at) return ["pretest", "Belum mengisi pretest"];
  if (p.completed >= 3) return ["complete", "Selesai · 3 dari 3 sesi"];
  if (p.active?.started) {
    const elapsed = Date.now() - Date.parse(p.active.started);
    return ["simulation", elapsed >= 225000
      ? "Menunggu jawaban setelah sesi " + p.active.position
      : "Sesi " + p.active.position + " sedang berjalan"];
  }
  return ["simulation", p.completed + " dari 3 sesi selesai"];
}
function render() {
  const query = $("search").value.trim().toLowerCase();
  const filter = $("filter").value;
  const rows = $("rows");
  rows.replaceChildren();
  const real = participants.filter(p => !p.demo);
  const finished = real.filter(p => p.completed === 3).length;
  $("counts").textContent = real.length + " peserta · " + real.filter(p => p.pretest_at).length + " sudah pretest · " + finished + " selesai tiga sesi";
  for (const p of participants) {
    if (p.demo !== (filter === "demo")) continue;
    const [stage, text] = status(p);
    if (filter && filter !== "demo" && filter !== stage) continue;
    if (query && ![p.nim, p.participant_id].some(value => value.toLowerCase().includes(query))) continue;
    const row = add(rows, "tr", "");
    for (const value of [p.participant_id, p.nim, text, date(p.last_activity || p.pretest_at), date(p.last_reminder)]) add(row, "td", value);
    const tools = add(row, "td", "");
    if (p.demo) continue;
    button(tools, "Edit NIM", () => {
      editing = p.participant_id;
      editor.elements.id.value = editing;
      editor.elements.id.readOnly = true;
      editor.elements.nim.value = p.nim;
      $("editor-title").textContent = "Perbaiki NIM " + editing;
      $("cancel").hidden = false;
      editor.elements.nim.focus();
    });
    button(tools, "Kode baru", () => {
      if (confirm("Kode lama untuk " + p.participant_id + " akan langsung tidak berlaku. Terbitkan kode baru?")) {
        run(async () => showCode(await rpc("rotate", { participant_id: p.participant_id })));
      }
    });
    if (stage !== "complete") button(tools, "Pengingat", () => {
      reminderId = p.participant_id;
      $("reminder-text").value = "Halo, peserta " + reminderId + ". Mohon " +
        (stage === "pretest" ? "isi survei awal dan pretest" : "lanjutkan sesi simulasi yang belum selesai") +
        " melalui " + study + " menggunakan NIM dan kode undangan Anda. Terima kasih.";
      $("reminder").hidden = false;
      $("reminder-text").focus();
    });
  }
  if (!rows.children.length) add(add(rows, "tr", ""), "td", "Tidak ada peserta yang cocok.").colSpan = 6;
}
async function refresh() { participants = (await rpc("list")).participants; render(); }
function resetEditor() {
  editing = null;
  editor.reset();
  editor.elements.id.readOnly = false;
  $("editor-title").textContent = "Tambah peserta";
  $("cancel").hidden = true;
}
function showCode(result) {
  $("code").textContent = result.code;
  $("secret").hidden = false;
  $("copy-code").focus();
}
function hideCode() { $("code").textContent = ""; $("secret").hidden = true; }
function resetLogin() {
  token = null;
  participants = [];
  $("rows").replaceChildren();
  $("reminder").hidden = true;
  $("reminder-text").value = "";
  reminderId = null;
  resetEditor();
  hideCode();
  $("dashboard").hidden = true;
  $("gate").hidden = false;
}
login.onsubmit = (event) => {
  event.preventDefault();
  const signup = event.submitter?.value === "signup";
  const data = Object.fromEntries(new FormData(login));
  login.elements.password.value = "";
  run(async () => {
    if (signup) {
      await api("/auth/v1/signup?redirect_to=" + encodeURIComponent(new URL("admin.html", study).href), data);
      notice("Jika diminta, konfirmasi email aktivasi, lalu kembali ke halaman ini untuk masuk.");
      return;
    }
    token = (await api("/auth/v1/token?grant_type=password", data)).access_token;
    try { await refresh(); } catch (error) { resetLogin(); throw error; }
    $("gate").hidden = true;
    $("dashboard").hidden = false;
  });
};
editor.onsubmit = (event) => {
  event.preventDefault();
  run(async () => {
    const result = await rpc(editing ? "edit" : "add", { participant_id: editor.elements.id.value, nim: editor.elements.nim.value });
    resetEditor();
    if (result.code) showCode(result);
    await refresh();
    notice("Data peserta tersimpan.");
  });
};
$("cancel").onclick = resetEditor;
$("refresh").onclick = () => run(refresh);
$("logout").onclick = () => run(async () => {
  try { if (token) await api("/auth/v1/logout", {}, token); }
  finally { resetLogin(); }
});
$("search").oninput = render;
$("filter").onchange = render;
$("close-code").onclick = hideCode;
$("copy-code").onclick = () => run(async () => { await navigator.clipboard.writeText($("code").textContent); notice("Kode disalin."); });
$("copy-reminder").onclick = () => run(async () => { await navigator.clipboard.writeText($("reminder-text").value); notice("Pesan disalin."); });
$("mark-reminder").onclick = () => run(async () => {
  if (!reminderId) return;
  await rpc("reminded", { participant_id: reminderId });
  $("reminder").hidden = true;
  reminderId = null;
  await refresh();
  notice("Waktu pengingat tercatat.");
});
