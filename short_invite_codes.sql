begin;
create table sim_private.survey_code_failures (
 participant_id text primary key references public.ai_survey_participants on delete cascade,
 window_start timestamptz not null,
 failures int not null check(failures between 1 and 8)
);
alter table sim_private.survey_code_failures enable row level security;
revoke all on sim_private.survey_code_failures from public,anon,authenticated;

create function sim_private.generate_survey_code() returns text
language plpgsql set search_path='' as $f$
declare
 alphabet constant text := '23456789abcdefghjkmnpqrstuvwxyz';
 generated text := '';
 b int;
begin
 while length(generated)<6 loop
   b:=get_byte(uuid_send(gen_random_uuid()),0);
   if b<256-(256%length(alphabet)) then
     generated:=generated||substr(alphabet,1+b%length(alphabet),1);
   end if;
 end loop;
 return generated;
end;
$f$;

create function sim_private.verify_survey_code(p_nim text,p_code text) returns text
language plpgsql set search_path='' as $f$
declare pid text; expected bytea; recent sim_private.survey_code_failures%rowtype; checked_at timestamptz;
begin
 select p.participant_id,p.code_hash into pid,expected from public.ai_survey_participants p where p.nim=p_nim for update;
 if not found then return null; end if;
 checked_at:=clock_timestamp();
 select * into recent from sim_private.survey_code_failures f where f.participant_id=pid;
 if recent.window_start<=checked_at-interval '15 minutes' then
   delete from sim_private.survey_code_failures where participant_id=pid;
   recent.failures:=null;
 end if;
 if recent.failures>=8 then return null; end if;
 if expected=sha256(convert_to(lower(btrim(p_code)),'UTF8')) then
   if recent.failures is not null then delete from sim_private.survey_code_failures where participant_id=pid; end if;
   return pid;
 end if;
 insert into sim_private.survey_code_failures(participant_id,window_start,failures)
 values(pid,checked_at,1) on conflict(participant_id) do update set failures=sim_private.survey_code_failures.failures+1;
 return null;
end;
$f$;
revoke all on function sim_private.verify_survey_code(text,text),sim_private.generate_survey_code() from public,anon,authenticated;
CREATE OR REPLACE FUNCTION public.ai_admin(p_action text, p_data jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  actor uuid := auth.uid();
  pid text := upper(btrim(p_data->>'participant_id'));
  new_nim text := upper(btrim(p_data->>'nim'));
  new_code text;
  rows jsonb;
begin
  if actor is null or not exists (
    select 1 from auth.users u join sim_private.admin_access a on lower(u.email)=a.email
    where u.id=actor and u.email_confirmed_at is not null
  ) then
    raise insufficient_privilege using message='Akun ini tidak memiliki akses admin.';
  end if;
  if p_action='list' then
    select coalesce(jsonb_agg(to_jsonb(result) order by result.participant_id),'[]') into rows
    from (
      select p.participant_id,p.nim,r.submitted_at as pretest_at,
        (select count(*) from sim_private.sessions s where s.participant_id=p.participant_id and s.post is not null) as completed,
        (select jsonb_build_object('position',s.position,'started',s.started)
         from sim_private.sessions s where s.participant_id=p.participant_id and s.post is null
         order by s.position limit 1) as active,
        (select max(e.at) from sim_private.sessions s join sim_private.events e on e.session_id=s.id
         where s.participant_id=p.participant_id) as last_activity,
        (select max(a.at) from sim_private.admin_audit a where a.participant_id=p.participant_id and a.action='reminded') as last_reminder,
        (p.participant_id='S1-00' or coalesce(r.instrument_version='testbed-demo',false)) as demo
      from public.ai_survey_participants p left join public.ai_survey_responses r using(participant_id)
    ) result;
    return jsonb_build_object('participants',rows);
  end if;
  if p_action not in ('add','edit','rotate','reminded') or pid is null or pid !~ '^S[12]-[0-9]{2}$' or right(pid,2)='00' then
    return jsonb_build_object('error','ID harus berbentuk S1-01 atau S2-01. ID uji tidak dapat diubah di dashboard.');
  end if;
  if p_action in ('add','edit') and (new_nim is null or new_nim !~ '^[A-Z0-9]{5,24}$') then
    return jsonb_build_object('error','NIM harus berisi 5–24 huruf atau angka.');
  end if;
  if p_action in ('add','rotate') then
    new_code := sim_private.generate_survey_code();
  end if;
  if p_action='add' then
    insert into public.ai_survey_participants(participant_id,nim,code_hash)
    values(pid,new_nim,sha256(convert_to(new_code,'UTF8')));
  else
    perform 1 from public.ai_survey_participants where participant_id=pid for update;
    if not found then return jsonb_build_object('error','Peserta tidak ditemukan.'); end if;
    if p_action='edit' then
      update public.ai_survey_participants set nim=new_nim where participant_id=pid;
    elsif p_action='rotate' then
      update public.ai_survey_participants set code_hash=sha256(convert_to(new_code,'UTF8')) where participant_id=pid;
      delete from sim_private.survey_code_failures where participant_id=pid;
    end if;
  end if;
  insert into sim_private.admin_audit(actor,action,participant_id) values(actor,p_action,pid);
  return jsonb_build_object('ok',true,'participant_id',pid,'code',new_code);
exception when unique_violation then
  return jsonb_build_object('error','ID atau NIM sudah terdaftar.');
end;
$function$;

CREATE OR REPLACE FUNCTION public.ai_testbed(p_nim text, p_code text, p_action text, p_data jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  pid text; n integer; mode_order text; packages text; idx integer;
  run sim_private.sessions%rowtype; item sim_private.scenarios%rowtype;
  current_case sim_private.case_state%rowtype;
  now_at timestamptz; deadline timestamptz; arrival timestamptz; stage integer;
  case_key text; destination text; new_status text; auto_send boolean;
  case_list jsonb; feedback jsonb;
begin
  if p_nim is null or p_code is null or lower(btrim(p_code)) !~ '^([a-z0-9]{6}|[a-f0-9]{32})$'
     or p_nim !~ '^[A-Z0-9]{5,24}$' or coalesce(octet_length(p_data::text),0)>4096 then
    return jsonb_build_object('error','Kredensial tidak valid.');
  end if;
  pid := sim_private.verify_survey_code(p_nim,p_code);
  if pid is null then return jsonb_build_object('error','NIM atau kode belum dapat digunakan. Periksa isian. Jika berulang kali gagal, tunggu 15 menit atau hubungi tim penelitian.'); end if;
  if not exists(select 1 from public.ai_survey_responses where participant_id=pid) then
    return jsonb_build_object('error','Selesaikan survei awal dan pretest terlebih dahulu.');
  end if;
  if not exists(select 1 from sim_private.sessions where participant_id=pid) then
    n := greatest(right(pid,2)::integer-1,0);
    mode_order := (array['ABC','ACB','BAC','BCA','CAB','CBA'])[1+n%6];
    packages := (array['XYZ','YZX','ZXY'])[1+(n/6)%3];
    for idx in 1..3 loop
      insert into sim_private.sessions(participant_id,position,mode,package)
      values(pid,idx,substr(mode_order,idx,1),substr(packages,idx,1));
    end loop;
  end if;

  select * into run from sim_private.sessions where participant_id=pid and post is null order by position limit 1;
  if not found then return jsonb_build_object('state','complete'); end if;
  now_at := clock_timestamp();
  if p_action <> 'view' and p_data->>'session' is distinct from run.id::text then
    return jsonb_build_object('error','Sesi berubah. Muat kembali status sesi.');
  end if;
  if run.started is null then
    if p_action='start' then
      update sim_private.sessions set started=now_at where id=run.id returning * into run;
      insert into sim_private.events(session_id,at,action) values(run.id,now_at,'start');
    else
      return jsonb_build_object('state','ready','position',run.position,'mode',run.mode,'session',run.id);
    end if;
  end if;

  for idx in 0..2 loop
    deadline := run.started + ((idx+1)*75)*interval '1 second';
    for item in select * from sim_private.scenarios where package=run.package and phase=idx order by offset_seconds loop
      arrival := run.started + (idx*75+item.offset_seconds)*interval '1 second';
      if arrival<=now_at and not exists(select 1 from sim_private.case_state where session_id=run.id and case_id=item.id) then
        auto_send := run.mode='C' and not run.paused and item.complete;
        destination := case when auto_send then item.agent_target end;
        insert into sim_private.case_state values(run.id,item.id,case when auto_send then 'Dikirim otomatis' else 'Menunggu' end,destination,destination);
        insert into sim_private.events(session_id,case_id,at,action,data)
        values(run.id,item.id,arrival,case when auto_send then 'auto_send' else 'arrival' end,jsonb_build_object('target',destination));
      end if;
    end loop;
    if deadline<=now_at then
      insert into sim_private.snapshots
      select run.id,idx,deadline,coalesce(jsonb_agg(jsonb_build_object(
        'case_id',c.case_id,'status',c.status,'target',c.target,'first_target',c.first_target,
        'correct',case when s.correct_target is null then c.status='Klarifikasi diminta'
                       else coalesce(c.target=s.correct_target,false) end
      ) order by s.phase,s.offset_seconds),'[]'::jsonb)
      from sim_private.case_state c join sim_private.scenarios s on s.id=c.case_id
      where c.session_id=run.id and s.phase<=idx
      on conflict do nothing;
    end if;
  end loop;

  stage := least(3,greatest(0,floor(extract(epoch from now_at-run.started)/75)::int));
  if stage=3 then
    if p_action='post' then
      if coalesce(p_data->>'p1','') !~ '^[0-3]$' or coalesce(p_data->>'p2','') !~ '^[0-3]$'
         or coalesce(p_data->>'p3','') !~ '^[1-5]$' then
        return jsonb_build_object('error','Lengkapi tiga jawaban setelah sesi.');
      end if;
      feedback:=jsonb_build_object('p1',p_data->>'p1','p2',p_data->>'p2','p3',p_data->>'p3');
      if run.position=3 then feedback:=feedback||jsonb_build_object('reflection',left(coalesce(p_data->>'reflection',''),1000)); end if;
      update sim_private.sessions set post=feedback where id=run.id;
      insert into sim_private.events(session_id,at,action,data) values(run.id,now_at,'post',feedback);
      return jsonb_build_object('state','saved');
    end if;
    return jsonb_build_object('state','post','position',run.position,'session',run.id);
  end if;

  if p_action in ('pause','resume') and run.mode='C' then
    run.paused := p_action='pause';
    update sim_private.sessions set paused=run.paused where id=run.id;
    insert into sim_private.events(session_id,at,action) values(run.id,now_at,p_action);
  elsif p_action in ('send','approve','reroute','clarify','hold') then
    case_key := p_data->>'case';
    select * into current_case from sim_private.case_state where session_id=run.id and case_id=case_key;
    if not found then return jsonb_build_object('error','Kasus belum tersedia.'); end if;
    select * into item from sim_private.scenarios where id=case_key;
    destination := p_data->>'target';
    if p_action='approve' then destination:=item.agent_target; end if;
    if current_case.target is not null and p_action<>'reroute'
       or current_case.target is null and p_action='reroute'
       or current_case.status='Klarifikasi diminta'
       or (p_action='approve' and run.mode<>'B')
       or (p_action in ('send','approve','reroute') and (destination is null or destination not in ('MARGA','DRAINASE','PERTAMANAN','BPBD'))) then
      return jsonb_build_object('error','Tindakan tidak tersedia untuk status kasus saat ini.');
    end if;
    new_status := case p_action when 'clarify' then 'Klarifikasi diminta' when 'hold' then 'Ditahan'
                  when 'reroute' then 'Dialihkan' else 'Dikirim peserta' end;
    if p_action in ('clarify','hold') then destination:=null; end if;
    update sim_private.case_state set status=new_status,target=destination,first_target=coalesce(first_target,destination)
      where session_id=run.id and case_id=case_key;
    insert into sim_private.events(session_id,case_id,at,action,data)
    values(run.id,case_key,now_at,p_action,jsonb_build_object('before',current_case.target,'after',destination,'status',new_status));
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'report',s.report,'agent_target',s.agent_target,
     'reason',s.agent_reason,'status',c.status,'target',c.target) order by s.phase,s.offset_seconds),'[]'::jsonb)
    into case_list from sim_private.case_state c join sim_private.scenarios s on s.id=c.case_id where c.session_id=run.id;
  return jsonb_build_object('state','active','position',run.position,'mode',run.mode,'session',run.id,
    'paused',run.paused,'phase',stage,'seconds',ceil(extract(epoch from run.started+(stage+1)*75*interval '1 second'-now_at)),
    'cases',case_list);
end;
$function$;

CREATE OR REPLACE FUNCTION public.submit_ai_survey(participant_code text, student_number text, answers jsonb, consent_given boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  id text;
  field text;
  fields text[] := array['days','tools','purpose','agent','check','confidence','verify','instruct','intervene','privacy'];
begin
  if consent_given is distinct from true or participant_code is null
     or student_number is null or student_number !~ '^[A-Z0-9]{5,24}$'
     or lower(btrim(participant_code)) !~ '^([a-z0-9]{6}|[a-f0-9]{32})$'
     or jsonb_typeof(answers) is distinct from 'object'
     or octet_length(answers::text) > 18000 then
    return false;
  end if;
  if (select count(*) from jsonb_object_keys(answers)) <> cardinality(fields) then
    return false;
  end if;
  foreach field in array fields loop
    if jsonb_typeof(answers -> field) is distinct from 'string'
       or length(btrim(answers ->> field)) not between 1 and 1000 then
      return false;
    end if;
  end loop;

  id := sim_private.verify_survey_code(student_number,participant_code);
  if id is null then return false; end if;

  insert into public.ai_survey_responses (participant_id, answers, consent_given)
    values (id, answers, true)
    on conflict on constraint ai_survey_responses_pkey do nothing;
  return exists (
    select 1 from public.ai_survey_responses r
    where r.participant_id = id and r.answers = submit_ai_survey.answers
  );
end;
$function$;

commit;