begin;
create table sim_private.hit_ai_results (
  session_id uuid references sim_private.sessions,
  rubric_version text references sim_private.hit_rubrics,
  prompt_version text not null,
  model text not null,
  body jsonb not null,
  created_at timestamptz not null default clock_timestamp(),
  primary key(session_id,rubric_version)
);
alter table sim_private.hit_ai_results enable row level security;
revoke all on sim_private.hit_ai_results from public,anon,authenticated;

create function public.ai_hit_auto_status(p_participant text,p_version text)
returns jsonb language plpgsql security definer set search_path='' as $f$
declare sid uuid; item sim_private.hit_ai_results%rowtype; humans int;
begin
  if auth.uid() is null or not exists (
    select 1 from auth.users u join sim_private.admin_access a on lower(u.email)=a.email
    where u.id=auth.uid() and u.email_confirmed_at is not null
  ) then raise insufficient_privilege using message='Akun ini tidak memiliki akses penilaian.'; end if;
  select s.id into sid from sim_private.sessions s join public.ai_survey_responses p using(participant_id)
  where s.participant_id=p_participant and s.mode='B' and s.post is not null
    and p.instrument_version<>'testbed-demo' and right(s.participant_id,2)<>'00';
  if not found then return jsonb_build_object('error','Sesi tidak tersedia.'); end if;
  select * into item from sim_private.hit_ai_results a where a.session_id=sid and a.rubric_version=p_version;
  select count(distinct rater) into humans from sim_private.hit_ratings where session_id=sid and version=p_version;
  return jsonb_build_object('ready',item.session_id is not null,'humans',humans,
    'model',item.model,'prompt_version',item.prompt_version,'at',item.created_at,
    'items',case when humans>=2 then item.body end);
end;
$f$;

create function public.ai_hit_auto_store(p_participant text,p_version text,p_model text,p_prompt text,p_body jsonb)
returns boolean language plpgsql security definer set search_path='' as $f$
declare sid uuid;
begin
  select s.id into sid from sim_private.sessions s join public.ai_survey_responses p using(participant_id)
  where s.participant_id=p_participant and s.mode='B' and s.post is not null
    and p.instrument_version<>'testbed-demo' and right(s.participant_id,2)<>'00';
  if not found then return false; end if;
  insert into sim_private.hit_ai_results(session_id,rubric_version,model,prompt_version,body)
  values(sid,p_version,p_model,p_prompt,p_body)
  on conflict(session_id,rubric_version) do nothing;
  return found;
end;
$f$;
revoke all on function public.ai_hit_auto_status(text,text) from public,anon,authenticated;
grant execute on function public.ai_hit_auto_status(text,text) to authenticated;
revoke all on function public.ai_hit_auto_store(text,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.ai_hit_auto_store(text,text,text,text,jsonb) to service_role;
commit;
