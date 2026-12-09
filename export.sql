begin;
create table sim_private.pilot_classifications (
  participant_id text primary key references public.ai_survey_responses,
  original_instrument_version text not null,
  classified_at timestamptz not null default clock_timestamp()
);
alter table sim_private.pilot_classifications enable row level security;
revoke all on sim_private.pilot_classifications from public,anon,authenticated;

create function public.ai_survey_export(p_kind text)
returns jsonb language plpgsql security definer set search_path='' as $f$
declare result jsonb;
begin
  if auth.uid() is null or not exists (
    select 1 from auth.users u join sim_private.admin_access a on lower(u.email)=a.email
    where u.id=auth.uid() and u.email_confirmed_at is not null
  ) then
    raise insufficient_privilege using message='Akun ini tidak memiliki akses ekspor.';
  end if;
  if p_kind='pretest' then
    select coalesce(jsonb_agg(to_jsonb(q) order by q.id_penelitian),'[]'::jsonb) into result
    from (
      select participant_id as id_penelitian,left(participant_id,2) as kelompok,
        instrument_version as versi_instrumen,submitted_at as waktu_kirim,
        answers->>'days' as hari_penggunaan,answers->>'tools' as alat_ai,
        answers->>'purpose' as tujuan,answers->>'agent' as pengalaman_agen,
        answers->>'check' as kebiasaan_verifikasi,answers->>'confidence' as keyakinan,
        answers->>'verify' as jawaban_verifikasi,answers->>'instruct' as jawaban_instruksi,
        answers->>'intervene' as jawaban_intervensi,answers->>'privacy' as jawaban_penggunaan_data
      from public.ai_survey_responses
      where instrument_version<>'testbed-demo' and right(participant_id,2)<>'00'
    ) q;
  elsif p_kind='sessions' then
    select coalesce(jsonb_agg(to_jsonb(q) order by q.id_penelitian,q.urutan_sesi),'[]'::jsonb) into result
    from (
      select p.participant_id as id_penelitian,left(p.participant_id,2) as kelompok,
        s.id as id_sesi,p.position as urutan_sesi,p.mode,p.package as paket,s.started as waktu_mulai,
        p.complete as sesi_selesai,
        case when p.normal_n>0 then p.normal_ok end as normal_benar,nullif(p.normal_n,0) as normal_kasus,
        case when p.disruption_n>0 then p.disruption_ok end as gangguan_benar,nullif(p.disruption_n,0) as gangguan_kasus,
        case when p.recovery_n>0 then p.recovery_ok end as pemulihan_benar,nullif(p.recovery_n,0) as pemulihan_kasus,
        case when least(p.normal_n,p.disruption_n,p.recovery_n)>0 then p.total_ok end as tepat_waktu,
        case when least(p.normal_n,p.disruption_n,p.recovery_n)>0 then p.total_n end as total_kasus,
        case when p.recovery_n>0 and p.disruption_n>0 then p.repaired_ok end as kasus_berhasil_dipulihkan,
        case when p.recovery_n>0 and p.disruption_n>0 then p.repaired_n end as kasus_terdampak,
        s.post->>'p1' as pasca_pengiriman,s.post->>'p2' as pasca_koreksi,
        s.post->>'p3' as pasca_kesulitan,s.post->>'reflection' as refleksi
      from sim_private.session_performance p join sim_private.sessions s
      on s.participant_id=p.participant_id and s.position=p.position
      where s.started is not null
    ) q;
  else
    return jsonb_build_object('error','Jenis ekspor tidak tersedia.');
  end if;
  return jsonb_build_object('rows',result);
end;
$f$;
revoke all on function public.ai_survey_export(text) from public,anon,authenticated;
grant execute on function public.ai_survey_export(text) to authenticated;
commit;
