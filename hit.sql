begin;
create table sim_private.hit_rubrics (version text primary key, body jsonb not null);
create table sim_private.hit_ratings (
 session_id uuid references sim_private.sessions, rater uuid not null,
 version text references sim_private.hit_rubrics, scores jsonb not null, notes text not null,
 updated_at timestamptz not null default clock_timestamp(), primary key(session_id,rater,version)
);
alter table sim_private.hit_rubrics enable row level security;
alter table sim_private.hit_ratings enable row level security;
revoke all on sim_private.hit_rubrics,sim_private.hit_ratings from public,anon,authenticated;
create function public.ai_hit_rating(p_action text,p_data jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare actor uuid:=auth.uid(); pid text:=p_data->>'participant_id'; v text:='hit-pilot-v0.1';
 run sim_private.sessions%rowtype; current_rating sim_private.hit_ratings%rowtype;
 scores jsonb:=p_data->'scores'; notes text:=coalesce(p_data->>'notes','');
 keys text[]:=array['verify','authority','intervene','clarify']; k text;
 result jsonb; evidence jsonb; prior jsonb;
begin
 if actor is null or not exists(select 1 from auth.users u join sim_private.admin_access a on lower(u.email)=a.email
 where u.id=actor and u.email_confirmed_at is not null) then
   raise insufficient_privilege using message='Akun ini tidak memiliki akses penilaian.';
 end if;
 if p_action='list' then
   select coalesce(jsonb_agg(jsonb_build_object('id',s.participant_id,'scored',r.session_id is not null)
     order by s.participant_id),'[]') into result
   from sim_private.sessions s join public.ai_survey_responses p using(participant_id)
   left join sim_private.hit_ratings r on r.session_id=s.id and r.rater=actor and r.version=v
   where s.mode='B' and s.post is not null and p.instrument_version<>'testbed-demo' and right(s.participant_id,2)<>'00';
   return jsonb_build_object('participants',result);
 end if;
 if p_action not in ('load','save') then return jsonb_build_object('error','Tindakan tidak tersedia.'); end if;
 select s.* into run from sim_private.sessions s join public.ai_survey_responses p using(participant_id)
 where s.participant_id=pid and s.mode='B' and s.post is not null
 and p.instrument_version<>'testbed-demo' and right(s.participant_id,2)<>'00';
 if not found then return jsonb_build_object('error','Sesi peninjauan draf belum selesai atau tidak tersedia.'); end if;
 if p_action='save' then
   if jsonb_typeof(scores) is distinct from 'object' or length(notes)>2000
      or not(scores ?& keys) or scores-keys<>'{}'::jsonb then
     return jsonb_build_object('error','Isi empat skor dan gunakan catatan maksimal 2.000 karakter.');
   end if;
   foreach k in array keys loop
     if coalesce(scores->>k,'') !~ '^([0-3]|NA)$' then return jsonb_build_object('error','Skor tidak valid.'); end if;
   end loop;
   insert into sim_private.hit_ratings(session_id,rater,version,scores,notes) values(run.id,actor,v,scores,notes)
   on conflict(session_id,rater,version) do update set scores=excluded.scores,notes=excluded.notes,updated_at=clock_timestamp();
   return jsonb_build_object('ok',true);
 end if;
 select * into current_rating from sim_private.hit_ratings r where r.session_id=run.id and r.rater=actor and r.version=v;
 if current_rating.rater is not null then
   select jsonb_build_object('scores',r.scores,'level',r.overall_level,'total',r.total,'version',r.rubric_version,'stage',r.stage)
   into prior from sim_private.pretest_ratings r where r.participant_id=pid and r.rater=actor
   order by (r.stage='rekonsiliasi') desc,r.updated_at desc limit 1;
 end if;
 select jsonb_agg(jsonb_build_object(
   'id',s.id,'phase',s.phase,'report',s.report,'reason',s.agent_reason,'draft',s.agent_target,'expected',s.correct_target,
   'at_deadline',(select x from sim_private.snapshots t cross join lateral jsonb_array_elements(t.outcomes) x
      where t.session_id=run.id and t.phase=s.phase and x->>'case_id'=s.id),
   'final',(select x from sim_private.snapshots t cross join lateral jsonb_array_elements(t.outcomes) x
      where t.session_id=run.id and t.phase=2 and x->>'case_id'=s.id),
   'events',(select coalesce(jsonb_agg(jsonb_build_object('act',e.action,'seconds',round(extract(epoch from e.at-run.started),1),
     'before',e.data->>'before','after',e.data->>'after') order by e.id),'[]')
     from sim_private.events e where e.session_id=run.id and e.case_id=s.id and e.action not in ('arrival','auto_send'))
 ) order by s.phase,s.offset_seconds) into evidence from sim_private.scenarios s where s.package=run.package;
 select r.body into result from sim_private.hit_rubrics r where r.version=v;
 return jsonb_build_object('position',run.position,'package',run.package,'version',v,'rubric',result,
   'evidence',evidence,'rating',case when current_rating.rater is not null then
     jsonb_build_object('scores',current_rating.scores,'notes',current_rating.notes) end,'pretest',prior);
end;
$fn$;
revoke all on function public.ai_hit_rating(text,jsonb) from public,anon,authenticated;
grant execute on function public.ai_hit_rating(text,jsonb) to authenticated;
commit;
