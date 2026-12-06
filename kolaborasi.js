(() => {
  "use strict";
  const panel = $("hit-panel"), select = $("hit-participant"), form = $("hit-form");
  const evidence = $("hit-evidence"), fields = $("hit-fields"), comparison = $("hit-comparison");
  const names = {MARGA:"Bina Marga",DRAINASE:"Unit Drainase",PERTAMANAN:"Unit Pertamanan",BPBD:"BPBD"};
  const actions = {approve:"Setujui draf",send:"Kirim tujuan pilihan",reroute:"Alihkan rujukan",clarify:"Minta klarifikasi",hold:"Tahan kasus"};
  const phases = ["Normal","Gangguan","Pemulihan"];
  let participant, rubricVersion;
  const aiBox=$("hit-ai-box"), aiSummary=$("hit-ai-summary"), aiItems=$("hit-ai-items");
  const generate=$("hit-ai-generate");
  async function showAI(id, version) {
    const d=await api("/rest/v1/rpc/ai_hit_auto_status",{p_participant:id,p_version:version},token);
    if (participant!==id || rubricVersion!==version) return;
    aiBox.hidden=false;
    generate.hidden=d.ready;
    aiItems.replaceChildren();
    aiSummary.textContent=(d.ready?"Usulan AI tersimpan. ":"Usulan AI belum dibuat. ") +
      "Penilaian manusia tercatat: "+Math.min(d.humans,2)+" dari 2."+
      (d.ready&&!d.items?" Usulan dibuka setelah dua penilai menyimpan skor.":"");
    if (!d.items) return;
    add(aiItems,"p","Model "+d.model+" · Versi prompt "+d.prompt_version);
    const list=add(aiItems,"ul","");
    const titles={verify:"Verifikasi draf",authority:"Kewenangan persetujuan",intervene:"Intervensi",clarify:"Informasi kurang"};
    for (const [key,item] of Object.entries(d.items)) {
      add(list,"li",titles[key]+" · "+(item.level===-1?"Belum dapat dinilai":"Level "+item.level)+
        ". "+item.reason+(item.cases.length?" Bukti: "+item.cases.join(", ")+".":""));
    }
  }
  generate.onclick=()=>{
    if (!participant) return;
    const id=participant, version=rubricVersion;
    run(async()=>{
      generate.disabled=true;
      aiSummary.textContent="Sedang membuat usulan penilaian AI…";
      try {
        await api("/functions/v1/hit-ai-assessment",{participant_id:id},token);
        await showAI(id,version);
        notice("Usulan penilaian AI tersimpan.");
      } catch (error) {
        if (participant===id) aiSummary.textContent="Usulan belum tersimpan. "+error.message;
        throw error;
      } finally {
        generate.disabled=false;
      }
    });
  };
  const rpcHit = (p_action,p_data={}) => api("/rest/v1/rpc/ai_hit_rating",{p_action,p_data},token);
  function clear() {
    participant = null;
    rubricVersion = null;
    aiBox.hidden = true;
    aiItems.replaceChildren();
    form.hidden = true;
    for (const node of [evidence,fields,comparison]) node.replaceChildren();
  }
  async function refresh(id=select.value) {
    const data = await rpcHit("list");
    select.replaceChildren();
    add(select,"option","Pilih peserta").value="";
    for(const p of data.participants) add(select,"option",p.id+(p.scored?" · sudah dinilai":" · belum dinilai")).value=p.id;
    select.value=id;
    $("hit-count").textContent=data.participants.length+" peserta telah menyelesaikan sesi peninjauan draf.";
  }
  function showEvidence(data) {
    add(evidence,"h3","Bukti sesi "+data.position+" · Paket "+data.package);
    const wrong = data.evidence.filter(c=>c.draft&&c.expected&&c.draft!==c.expected);
    const prevent = wrong.filter(c=>c.final?.first_target===c.expected).length;
    const repair = wrong.filter(c=>c.final?.first_target&&c.final.first_target!==c.expected&&c.final.target===c.expected).length;
    add(evidence,"p",wrong.length+" draf salah · "+prevent+" kasus dikoreksi sebelum pengiriman pertama · "+repair+" kasus dipulihkan setelah salah kirim.");
    for(const c of data.evidence) {
      const item=add(evidence,"details","");
      item.className="hit-case";
      add(item,"summary",c.id+" · "+phases[c.phase]+" · "+(c.at_deadline?.correct===true?"tepat pada batas fase":c.at_deadline?"belum tepat atau belum selesai pada batas fase":"snapshot tidak tersedia"));
      add(item,"p",c.report);
      add(item,"p","Draf Raka: "+(names[c.draft]||"perlu klarifikasi")+". "+c.reason);
      add(item,"p","Kunci penilai: "+(names[c.expected]||"minta klarifikasi")+". Tujuan terkirim pertama: "+(names[c.final?.first_target]||"—")+". Status akhir: "+(c.final?.status||"—")+(c.final?.target?" ke "+names[c.final.target]:"")+".");
      if (!c.events.length) add(item,"p","Tidak ada tindakan peserta yang tercatat.");
      else {
        const list=add(item,"ul","");
        for(const e of c.events) {
          const movement=e.act==="reroute"?" · "+(names[e.before]||"—")+" → "+(names[e.after]||"—")+(e.before===e.after?" (tujuan tetap)":""):e.after?" · "+names[e.after]:"";
          add(list,"li",e.seconds+" detik — "+(actions[e.act]||e.act)+movement);
        }
      }
    }
  }
  function showComparison(data) {
    add(comparison,"h3","Perbandingan dengan pretest");
    if(!data.rating) { add(comparison,"p","Skor pretest ditampilkan setelah penilaian sesi disimpan."); return; }
    if(!data.pretest) { add(comparison,"p","Skor pretest dari akun penilai ini belum tersedia."); return; }
    add(comparison,"p","Rubrik pretest "+data.pretest.version+" · "+data.pretest.stage);
    const list=add(comparison,"ul","");
    const label=value=>value==="NA"?"belum dapat dinilai":value??"—";
    for(const [title,pre,sim] of [
      ["Verifikasi keluaran dan draf","verify","verify"],
      ["Intervensi","intervene","intervene"]
    ]) add(list,"li",title+" · Pretest "+label(data.pretest.scores[pre])+" · Simulasi "+label(data.rating.scores[sim]));
    add(comparison,"p","Instruksi pretest berkaitan dengan kewenangan, tetapi sesi ini tidak menguji penulisan instruksi. Penanganan laporan kurang lengkap tidak disamakan dengan perlindungan data.");
  }
  async function load(id=select.value) {
    clear();
    if(!id)return;
    const data=await rpcHit("load",{participant_id:id});
    participant=id;
    rubricVersion=data.version;
    showEvidence(data);
    add(fields,"h3","Rubrik "+data.version);
    for(const [key,title,descriptions] of data.rubric) {
      const field=add(fields,"fieldset","");
      field.className="rating-field";
      add(field,"legend",title);
      const canShow3=key!=="clarify"||data.evidence.filter(c=>!c.expected).length>1;
      for(const [value,text] of [...descriptions.entries(),["NA","Belum dapat dinilai · kesempatan atau bukti tidak cukup"]]) {
        if(value===3&&!canShow3) {
          add(field,"p","Level 3 tidak ditawarkan karena paket ini hanya menyediakan satu kesempatan klarifikasi.");
          continue;
        }
        const label=add(field,"label","");
        label.className="rating-choice";
        const input=add(label,"input","");
        input.type="radio"; input.name=key; input.value=value; input.required=true;
        input.checked=String(data.rating?.scores?.[key])===String(value);
        add(label,"span",value==="NA"?text:value+" — "+text);
      }
    }
    form.elements.notes.value=data.rating?.notes||"";
    form.hidden=false;
    showComparison(data);
    try { await showAI(id,rubricVersion); }
    catch { notice("Status penilaian AI belum dapat dimuat. Penilaian manual tetap tersedia."); }
  }
  panel.addEventListener("toggle",()=>{if(panel.open&&token)run(()=>refresh());});
  $("hit-refresh").onclick=()=>run(()=>refresh());
  $("hit-load").onclick=()=>run(()=>load());
  select.onchange=clear;
  form.onsubmit=event=>{
    event.preventDefault();
    if(!participant)return;
    const id=participant;
    const {notes,...scores}=Object.fromEntries(new FormData(form));
    run(async()=>{
      await rpcHit("save",{participant_id:id,scores,notes});
      await refresh(id);
      await load(id);
      notice("Penilaian kolaborasi tersimpan untuk "+id+".");
    });
  };
  new MutationObserver(()=>{
    if(!$("dashboard").hidden)return;
    clear(); select.replaceChildren(); panel.open=false;
  }).observe($("dashboard"),{attributes:true,attributeFilter:["hidden"]});
})();
