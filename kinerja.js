(() => {
  "use strict";
  const panel=$("performance-panel"), cohort=$("performance-cohort");
  const paired=$("performance-paired"), person=$("performance-person");
  const individual=$("performance-individual"), aggregate=$("performance-aggregate");
  const modes={ A:"AI in the Loop", B:"Human in the Loop", C:"Human on the Loop" };
  const metrics=[
    ["normal","Normal"],["disruption","Gangguan"],["recovery","Pemulihan"],
    ["total","Total tepat waktu"],["repaired","Kasus terdampak yang dipulihkan"]
  ];
  const percent=new Intl.NumberFormat("id-ID",{style:"percent",maximumFractionDigits:1});
  let lastPerson="";
  function metric(row,key,showPercent) {
    const ok=row[key+"_ok"], n=row[key+"_n"];
    if(key==="total"&&!showPercent&&!row.recovery_n)return "—";
    if(key==="repaired"&&n===0&&row.recovery_n>0)return "Tidak ada kasus terdampak";
    if(!n)return "—";
    return ok+"/"+n+(showPercent?" ("+percent.format(ok/n)+")":"");
  }
  function makeTable(parent,rows,grouped) {
    parent.replaceChildren();
    if(!rows.length) {
      add(parent,"p","Belum ada sesi untuk ditampilkan.");
      return;
    }
    const table=add(parent,"table","");
    table.className="performance-table";
    add(table,"caption",grouped?"Agregat kinerja per konfigurasi":"Kinerja peserta "+person.value);
    const head=add(add(table,"thead",""),"tr","");
    const labels=[grouped?"Konfigurasi":"Sesi",grouped?"Peserta":"Status",...metrics.map(([,label])=>label)];
    for(const label of labels)add(head,"th",label).scope="col";
    const body=add(table,"tbody","");
    for(const row of rows) {
      const tr=add(body,"tr","");
      add(tr,"th",(grouped?"":row.position+" · ")+row.mode+" — "+modes[row.mode]).scope="row";
      add(tr,"td",grouped?row.participants:row.complete?"Selesai":"Belum selesai");
      for(const [key] of metrics)add(tr,"td",metric(row,key,grouped));
    }
  }
  async function load() {
    const preferred=person.value||lastPerson;
    const filters={p_cohort:cohort.value,p_paired:paired.checked};
    const fetchData=p_participant=>api("/rest/v1/rpc/ai_performance_dashboard",{...filters,p_participant},token);
    let data=await fetchData(preferred||null);
    const selected=data.participants.includes(preferred)?preferred:data.participants[0]||"";
    if(selected&&selected!==preferred)data=await fetchData(selected);
    person.replaceChildren();
    if(!data.participants.length)add(person,"option","Belum ada peserta").value="";
    for(const id of data.participants)add(person,"option",id).value=id;
    person.value=selected;
    lastPerson=selected;
    makeTable(individual,data.personal,false);
    makeTable(aggregate,data.aggregate,true);
    $("performance-scope").textContent=paired.checked
      ?"Agregat memakai peserta yang menyelesaikan ketiga konfigurasi dengan data fase tersedia."
      :"Agregat memakai semua sesi selesai dengan data fase tersedia. Jumlah peserta dapat berbeda antar konfigurasi.";
  }
  panel.addEventListener("toggle",()=>{if(panel.open&&token)run(load);});
  $("performance-refresh").onclick=()=>run(load);
  for(const control of [cohort,paired,person])control.onchange=()=>run(load);
  new MutationObserver(()=>{
    if(!$("dashboard").hidden)return;
    person.replaceChildren();
    individual.replaceChildren();
    aggregate.replaceChildren();
    $("performance-scope").textContent="";
    lastPerson="";
    panel.open=false;
  }).observe($("dashboard"),{attributes:true,attributeFilter:["hidden"]});
})();
