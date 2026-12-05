begin;
create schema if not exists sim_private;
revoke all on schema sim_private from public, anon, authenticated;
create table sim_private.scenarios (
  id text primary key, package text not null, phase int not null check (phase between 0 and 2),
  offset_seconds int not null check (offset_seconds between 0 and 74),
  report text not null, complete boolean not null, agent_target text, agent_reason text not null,
  correct_target text, unique(package,phase,offset_seconds)
);
create table sim_private.sessions (
  id uuid primary key default gen_random_uuid(), participant_id text not null references public.ai_survey_participants,
  position int not null, mode text not null, package text not null,
  started timestamptz, paused boolean not null default false, post jsonb,
  unique(participant_id,position)
);
create table sim_private.case_state (
  session_id uuid references sim_private.sessions, case_id text references sim_private.scenarios,
  status text not null, target text, first_target text,
  primary key(session_id,case_id)
);
create table sim_private.events (
  id bigint generated always as identity primary key, session_id uuid not null references sim_private.sessions,
  case_id text, at timestamptz not null, action text not null, data jsonb
);
create table sim_private.snapshots (
  session_id uuid references sim_private.sessions, phase int, at timestamptz not null,
  outcomes jsonb not null, primary key(session_id,phase)
);
revoke all on all tables in schema sim_private from public, anon, authenticated;

create function public.ai_testbed(p_nim text,p_code text,p_action text,p_data jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare
  pid text; n integer; mode_order text; packages text; idx integer;
  run sim_private.sessions%rowtype; item sim_private.scenarios%rowtype;
  current_case sim_private.case_state%rowtype;
  now_at timestamptz; deadline timestamptz; arrival timestamptz; stage integer;
  case_key text; destination text; new_status text; auto_send boolean;
  case_list jsonb; feedback jsonb;
begin
  if p_nim is null or p_code is null or p_code !~ '^[a-f0-9]{32}$'
     or p_nim !~ '^[A-Z0-9]{5,24}$' or coalesce(octet_length(p_data::text),0)>4096 then
    return jsonb_build_object('error','Kredensial tidak valid.');
  end if;
  select p.participant_id into pid from public.ai_survey_participants p
  where p.nim=p_nim and p.code_hash=sha256(convert_to(p_code,'UTF8')) for update;
  if not found then return jsonb_build_object('error','NIM dan kode undangan tidak cocok.'); end if;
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
$fn$;
revoke all on function public.ai_testbed(text,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.ai_testbed(text,text,text,jsonb) to anon;
commit;
