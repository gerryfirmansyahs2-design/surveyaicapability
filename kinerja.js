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
  function chart(rows) {
    const root=$("performance-chart");
    root.replaceChildren();
    if(!rows.some(row=>row.participants>0)) {
      add(root,"p","Belum ada sesi selesai untuk filter ini.");
      return;
    }
    const legend=add(root,"div","");
    legend.className="performance-legend";
    for(const row of rows) {
      const key=add(legend,"span",row.mode+" — "+modes[row.mode]+" · "+row.participants+" peserta");
      key.className="performance-mode mode-"+row.mode;
    }
    const grid=add(root,"div","");
    grid.className="performance-charts";
    for(const [title,items] of [
      ["Kasus baru selesai benar per fase",metrics.slice(0,3)],
      ["Hasil keseluruhan dan perbaikan",metrics.slice(3)]
    ]) {
      const card=add(grid,"div","");
      add(card,"h3",title);
      for(const [key,label] of items) {
        add(card,"h4",label);
        for(const row of rows) {
          const line=add(card,"div","");
          line.className="performance-bar-row";
          line.setAttribute("aria-label",row.mode+" "+label+" "+metric(row,key,true));
          add(line,"strong",row.mode);
          const track=add(line,"div","");
          track.className="performance-track";
          track.setAttribute("aria-hidden","true");
          if(row[key+"_n"]>0) {
            const bar=add(track,"div","");
            bar.className="mode-"+row.mode;
            bar.style.width=(100*row[key+"_ok"]/row[key+"_n"])+"%";
          }
          add(line,"span",metric(row,key,true));
        }
      }
    }
  }
  function conclusions(rows) {
    const output=$("performance-conclusions");
    output.replaceChildren();
    if(!rows.some(row=>row.participants>0))return;
    add(output,"h3","Ringkasan per konfigurasi");
    const list=add(output,"ul","");
    function trend(fromOk,fromN,toOk,toN) {
      const direction=toOk*fromN-fromOk*toN;
      return direction<0?"turun":direction>0?"naik":"tetap";
    }
    for(const row of rows) {
      const item=add(list,"li","");
      add(item,"strong",row.mode+" — "+modes[row.mode]+". ");
      if(!row.participants) {
        add(item,"span","Belum ada sesi yang memenuhi filter.");
        continue;
      }
      const change=trend(row.normal_ok,row.normal_n,row.disruption_ok,row.disruption_n);
      const recovery=trend(row.disruption_ok,row.disruption_n,row.recovery_ok,row.recovery_n);
      const repaired=row.repaired_n
        ? " Dari "+row.repaired_n+" kasus terdampak, "+row.repaired_ok+" dipulihkan."
        : " Tidak ada kasus terdampak pada akhir gangguan.";
      add(item,"span","Ketepatan "+change+" dari "+metric(row,"normal",true)+" pada fase normal menjadi "+
        metric(row,"disruption",true)+" saat gangguan, lalu "+recovery+" menjadi "+metric(row,"recovery",true)+
        " pada kasus baru di fase pemulihan. Total tepat waktu "+metric(row,"total",true)+"."+repaired+
        (row.mode==="C"?" Rujukan otomatis yang tepat dapat terjadi tanpa intervensi peserta.":""));
    }
    add(output,"p","Ringkasan ini bersifat deskriptif. Lihat jumlah peserta dan penyebut kasus sebelum membandingkan konfigurasi.");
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
    chart(data.aggregate);
    conclusions(data.aggregate);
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
    $("performance-chart").replaceChildren();
    $("performance-conclusions").replaceChildren();
    $("performance-scope").textContent="";
    lastPerson="";
    panel.open=false;
  }).observe($("dashboard"),{attributes:true,attributeFilter:["hidden"]});
})();
