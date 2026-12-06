begin;

create view sim_private.session_performance with (security_invoker=true) as
with outcomes as (
  select t.session_id,t.phase as snapshot_phase,k.phase as case_phase,k.id as case_id,
         (x->>'correct')::boolean is true as correct
  from sim_private.snapshots t
  cross join lateral jsonb_array_elements(t.outcomes) x
  join sim_private.scenarios k on k.id=x->>'case_id'
), timely as (
  select session_id,
    count(*) filter (where case_phase=0 and correct) as normal_ok,
    count(*) filter (where case_phase=0) as normal_n,
    count(*) filter (where case_phase=1 and correct) as disruption_ok,
    count(*) filter (where case_phase=1) as disruption_n,
    count(*) filter (where case_phase=2 and correct) as recovery_ok,
    count(*) filter (where case_phase=2) as recovery_n,
    count(*) filter (where correct) as total_ok, count(*) as total_n
  from outcomes where snapshot_phase=case_phase group by session_id
), repaired as (
  select g.session_id,count(*) filter(where f.correct) as repaired_ok,count(*) as repaired_n
  from outcomes g join outcomes f on f.session_id=g.session_id and f.case_id=g.case_id and f.snapshot_phase=2
  where g.snapshot_phase=1 and g.case_phase=1 and not g.correct group by g.session_id
)
select s.participant_id,s.position,s.mode,s.package,(s.post is not null) as complete,
  coalesce(t.normal_ok,0) as normal_ok,coalesce(t.normal_n,0) as normal_n,
  coalesce(t.disruption_ok,0) as disruption_ok,coalesce(t.disruption_n,0) as disruption_n,
  coalesce(t.recovery_ok,0) as recovery_ok,coalesce(t.recovery_n,0) as recovery_n,
  coalesce(t.total_ok,0) as total_ok,coalesce(t.total_n,0) as total_n,
  coalesce(r.repaired_ok,0) as repaired_ok,coalesce(r.repaired_n,0) as repaired_n
from sim_private.sessions s join public.ai_survey_responses p using(participant_id)
left join timely t on t.session_id=s.id left join repaired r on r.session_id=s.id
where p.instrument_version<>'testbed-demo' and right(s.participant_id,2)<>'00';

revoke all on sim_private.session_performance from public,anon,authenticated;

create function public.ai_performance_dashboard(
  p_participant text default null, p_cohort text default 'all', p_paired boolean default true
) returns jsonb language plpgsql security definer set search_path='' as $fn$
declare actor uuid:=auth.uid(); people jsonb; personal jsonb; aggregate jsonb;
begin
  if actor is null or not exists(
    select 1 from auth.users u join sim_private.admin_access a on lower(u.email)=a.email
    where u.id=actor and u.email_confirmed_at is not null
  ) then raise insufficient_privilege using message='Akun ini tidak memiliki akses dashboard.'; end if;
  if p_cohort is null or p_cohort not in ('all','S1','S2')
     or (p_participant is not null and p_participant !~ '^S[12]-[0-9]{2}$') then
    return jsonb_build_object('error','Filter dashboard tidak valid.');
  end if;

  select coalesce(jsonb_agg(id order by id),'[]'::jsonb) into people
  from (select distinct participant_id as id from sim_private.session_performance
    where p_cohort='all' or left(participant_id,2)=p_cohort) q;

  select coalesce(jsonb_agg(to_jsonb(s)-'participant_id' order by position),'[]'::jsonb) into personal
  from sim_private.session_performance s where participant_id=p_participant
    and (p_cohort='all' or left(participant_id,2)=p_cohort);

  with completed as (
    select * from sim_private.session_performance
    where complete and normal_n>0 and disruption_n>0 and recovery_n>0
      and (p_cohort='all' or left(participant_id,2)=p_cohort)
  ), paired as (
    select participant_id from completed group by participant_id having count(distinct mode)=3
  ), grouped as (
    select mode,count(distinct participant_id) as participants,
      sum(normal_ok) as normal_ok,sum(normal_n) as normal_n,
      sum(disruption_ok) as disruption_ok,sum(disruption_n) as disruption_n,
      sum(recovery_ok) as recovery_ok,sum(recovery_n) as recovery_n,
      sum(total_ok) as total_ok,sum(total_n) as total_n,
      sum(repaired_ok) as repaired_ok,sum(repaired_n) as repaired_n
    from completed c where not coalesce(p_paired,true)
      or exists(select 1 from paired p where p.participant_id=c.participant_id)
    group by mode
  )
  select jsonb_agg(jsonb_build_object('mode',m.mode,'participants',coalesce(g.participants,0),
    'normal_ok',g.normal_ok,'normal_n',g.normal_n,'disruption_ok',g.disruption_ok,'disruption_n',g.disruption_n,
    'recovery_ok',g.recovery_ok,'recovery_n',g.recovery_n,'total_ok',g.total_ok,'total_n',g.total_n,
    'repaired_ok',g.repaired_ok,'repaired_n',g.repaired_n) order by m.mode)
  into aggregate from (values ('A'),('B'),('C')) m(mode) left join grouped g on g.mode=m.mode;
  return jsonb_build_object('participants',people,'personal',personal,'aggregate',aggregate);
end;
$fn$;
revoke all on function public.ai_performance_dashboard(text,text,boolean) from public,anon,authenticated;
grant execute on function public.ai_performance_dashboard(text,text,boolean) to authenticated;
commit;
