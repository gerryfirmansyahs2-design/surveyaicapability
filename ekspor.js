(() => {
  "use strict";
  const exportsByKind = {
    pretest: {
      file: "Hasil_Survei_Pretest.csv",
      columns: ["id_penelitian","kelompok","versi_instrumen","waktu_kirim","hari_penggunaan","alat_ai","tujuan","pengalaman_agen","kebiasaan_verifikasi","keyakinan","jawaban_verifikasi","jawaban_instruksi","jawaban_intervensi","jawaban_penggunaan_data"]
    },
    sessions: {
      file: "Hasil_Simulasi_dan_Pascasesi.csv",
      columns: ["id_penelitian","kelompok","id_sesi","urutan_sesi","mode","paket","waktu_mulai","sesi_selesai","normal_benar","normal_kasus","gangguan_benar","gangguan_kasus","pemulihan_benar","pemulihan_kasus","tepat_waktu","total_kasus","kasus_berhasil_dipulihkan","kasus_terdampak","pasca_pengiriman","pasca_koreksi","pasca_kesulitan","refleksi"]
    }
  };
  function csvCell(value) {
    let text=String(value??"");
    if (/^\s*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text)) text="'"+text;
    return '"'+text.replaceAll('"','""')+'"';
  }
  async function download(kind) {
    const {file,columns}=exportsByKind[kind];
    const {rows}=await api("/rest/v1/rpc/ai_survey_export",{p_kind:kind},token);
    if(!Array.isArray(rows))throw new Error("Data ekspor belum dapat dimuat.");
    const records=[columns,...rows.map(row=>columns.map(key=>row[key]))];
    const contents=records.map(row=>row.map(csvCell).join(",")).join("\r\n");
    const url=URL.createObjectURL(new Blob(["\uFEFF",contents],{type:"text/csv;charset=utf-8"}));
    const link=document.createElement("a");
    link.href=url;
    link.download=file;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    notice(rows.length
      ? "Ekspor selesai. "+rows.length+" baris diunduh."
      : "Belum ada data penelitian. CSV berisi judul kolom.");
  }
  $("export-pretest").onclick=()=>run(()=>download("pretest"));
  $("export-sessions").onclick=()=>run(()=>download("sessions"));
})();
