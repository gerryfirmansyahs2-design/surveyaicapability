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
  const metricHelp={
    normal:"Dari semua kasus baru yang masuk sebelum aturan berubah, berapa yang selesai dengan benar sebelum batas waktu fase normal.",
    disruption:"Dari semua kasus baru yang masuk setelah aturan berubah dan Raka masih dapat memberi rujukan berdasarkan aturan lama, berapa yang selesai dengan benar sebelum batas waktu fase gangguan.",
    recovery:"Dari semua kasus baru yang masuk pada fase pemulihan, berapa yang selesai dengan benar sebelum batas waktu fase itu. Perbaikan kasus dari fase sebelumnya dihitung pada indikator tersendiri.",
    total:"Jumlah kasus yang selesai dengan benar sebelum batas waktu fase masing-masing, dibagi seluruh kasus baru pada ketiga fase.",
    repaired:"Dari kasus yang masuk saat gangguan dan masih salah atau tertunda saat fase itu berakhir, berapa yang berhasil diselesaikan dengan benar pada akhir pemulihan."
  };
  function leaders(rows,key) {
    const eligible=rows.filter(row=>row[key+"_n"]>0);
    if(!eligible.length)return [];
    const best=eligible.reduce((a,b)=>a[key+"_ok"]*b[key+"_n"]>=b[key+"_ok"]*a[key+"_n"]?a:b);
    return eligible.filter(row=>row[key+"_ok"]*best[key+"_n"]===best[key+"_ok"]*row[key+"_n"]);
  }
  function leading(rows,key,label) {
    const top=leaders(rows,key);
    if(!top.length)return "";
    const results=top.map(row=>row.mode+" "+metric(row,key,true)).join(" dan ");
    return label+" tercatat pada "+results+".";
  }
  function chartSummary(rows,kind) {
    if(kind===0) {
      const compared=rows.filter(row=>row.normal_n>0&&row.disruption_n>0);
      const fell=compared.filter(row=>row.disruption_ok*row.normal_n<row.normal_ok*row.disruption_n);
      const statement=fell.length
        ?"Ketepatan turun dari fase normal ke gangguan pada "+fell.map(row=>row.mode).join(", ")+"."
        : compared.length?"Tidak ada penurunan ketepatan dari fase normal ke gangguan pada mode yang memiliki data.":"Data normal dan gangguan belum cukup untuk dibandingkan.";
      return [statement,leading(rows,"recovery","Persentase tertinggi untuk kasus baru pada fase pemulihan")].filter(Boolean).join(" ");
    }
    const repairs=rows.filter(row=>row.repaired_n>0);
    const report=repairs.length
      ?"Pemulihan kasus terdampak tercatat "+repairs.map(row=>row.mode+" "+metric(row,"repaired",true)).join(", ")+"."
      :"Belum ada kasus terdampak untuk menghitung tingkat pemulihan.";
    return [leading(rows,"total","Persentase total tepat waktu tertinggi"),report].filter(Boolean).join(" ");
  }
  function chart(rows) {
    const root=$("performance-chart");
    root.replaceChildren();
    if(!rows.some(row=>row.participants>0)) {
      add(root,"p","Belum ada sesi selesai untuk filter ini.");
      return;
    }
    add(root,"p","Cara baca: 3/6 (50%) berarti 3 dari 6 kasus memenuhi indikator. Tanda — berarti angka belum tersedia. Persentase dihitung dari kasus, sementara jumlah peserta ditampilkan pada legenda.");
    const legend=add(root,"div","");
    legend.className="performance-legend";
    for(const row of rows) {
      const key=add(legend,"span",row.mode+" — "+modes[row.mode]+" · "+row.participants+" peserta");
      key.className="performance-mode mode-"+row.mode;
    }
    const grid=add(root,"div","");
    grid.className="performance-charts";
    for(const [index,[title,items]] of [
      ["Kasus baru selesai benar per fase",metrics.slice(0,3)],
      ["Hasil keseluruhan dan perbaikan",metrics.slice(3)]
    ].entries()) {
      const card=add(grid,"div","");
      add(card,"h3",title);
      for(const [key,label] of items) {
        add(card,"h4",label);
        add(card,"p",metricHelp[key]).className="performance-help";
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
      const summary=add(card,"div","");
      summary.className="performance-summary";
      add(summary,"strong","Kesimpulan grafik");
      add(summary,"p",chartSummary(rows,index));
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
