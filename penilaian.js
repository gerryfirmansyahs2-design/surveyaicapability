(() => {
  "use strict";
  const panel = $("pretest-rating");
  const choices = $("rating-participant");
  const stageSelect = $("rating-stage");
  const form = $("rating-form");
  const area = $("rating-fields");
  const output = $("rating-result");
  let active = null;
  const levels = ["Belum tampak", "Dasar", "Mandiri pada tugas terstruktur", "Mampu menangani pengecualian"];

  const rating = (p_action, p_data = {}) => api("/rest/v1/rpc/ai_pretest_rating", { p_action, p_data }, token);
  function clear() {
    active = null;
    area.replaceChildren();
    output.textContent = "";
    form.hidden = true;
  }
  async function list(selected = choices.value) {
    const data = await rating("list");
    choices.replaceChildren();
    add(choices, "option", "Pilih peserta").value = "";
    for (const p of data.participants) {
      add(choices, "option", p.id + (p.scored ? " · sudah dinilai" : " · belum dinilai")).value = p.id;
    }
    choices.value = selected;
    $("rating-count").textContent = data.participants.length + " pretest tersedia · " +
      data.participants.filter(p => p.scored).length + " dinilai pada tahap independen oleh akun ini";
  }
  function result(values) {
    if (!values.every(value => /^[0-3]$/.test(value ?? ""))) {
      output.textContent = "Level ringkas belum dapat ditetapkan.";
      return;
    }
    const scores = values.map(Number);
    const level = Math.min(...scores);
    const total = scores.reduce((a,b) => a+b,0);
    output.textContent = "Level ringkas " + level + " — " + levels[level] + " · Indeks " + total + "/12";
  }
  async function load() {
    clear();
    const participant = choices.value, stage = stageSelect.value;
    if (!participant) return;
    const d = await rating("load", { participant_id: participant, stage });
    active = { participant, stage, keys: d.rubric.map(([key]) => key) };
    add(area,"p","Rubrik " + d.version + " · Peserta " + participant);
    for (const [key, title, descriptors] of d.rubric) {
      const field = add(area,"fieldset","");
      field.className = "rating-field";
      add(field,"legend",title);
      add(field,"strong","Jawaban peserta");
      add(field,"p",d.answers[key]?.trim() || "Jawaban tidak tersedia.").className = "rating-answer";
      for (const [value, text] of [...descriptors.entries(), ["NA","Belum dapat dinilai · jawaban tidak tersedia"]]) {
        const label = add(field,"label","");
        label.className = "rating-choice";
        const input = add(label,"input","");
        input.type="radio"; input.name=key; input.value=value; input.required=true;
        input.checked=String(d.rating?.scores?.[key])===String(value);
        add(label,"span", value==="NA" ? text : value+" — "+text);
      }
      const note = add(field,"label","Catatan bukti (opsional)");
      const text = add(note,"textarea","");
      text.name=key+"_note"; text.rows=2; text.maxLength=500;
      text.value=d.rating?.notes?.[key] || "";
    }
    form.hidden = false;
    result(active.keys.map(key => new FormData(form).get(key)));
  }
  $("rating-refresh").onclick = () => run(() => list());
  panel.addEventListener("toggle", () => {
    if (panel.open && token) run(() => list());
  });
  $("rating-load").onclick = () => run(load);
  choices.onchange = stageSelect.onchange = clear;
  form.oninput = () => {
    if (!active) return;
    const values = new FormData(form);
    result(active.keys.map(key => values.get(key)));
  };
  form.onsubmit = event => {
    event.preventDefault();
    if (!active) return;
    const values = new FormData(form), selected = active;
    run(async () => {
      await rating("save", {
        participant_id: selected.participant, stage: selected.stage,
        scores: Object.fromEntries(selected.keys.map(key => [key,values.get(key)])),
        notes: Object.fromEntries(selected.keys.map(key => [key,values.get(key+"_note")]))
      });
      await list(selected.participant);
      notice("Penilaian pretest tersimpan untuk " + selected.participant + ".");
    });
  };
  new MutationObserver(() => {
    if (!$("dashboard").hidden) return;
    clear();
    choices.replaceChildren();
    panel.open=false;
    $("rating-count").textContent="";
  }).observe($("dashboard"),{attributes:true,attributeFilter:["hidden"]});
})();
