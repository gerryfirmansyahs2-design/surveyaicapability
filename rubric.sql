begin;
create table sim_private.pretest_rubrics (
  version text primary key, body jsonb not null
);
create table sim_private.pretest_ratings (
  participant_id text not null references public.ai_survey_responses,
  rater uuid not null,
  rubric_version text not null references sim_private.pretest_rubrics,
  stage text not null check(stage in ('independen','rekonsiliasi')),
  scores jsonb not null,
  notes jsonb not null,
  overall_level int check(overall_level between 0 and 3),
  total int check(total between 0 and 12),
  updated_at timestamptz not null default clock_timestamp(),
  primary key(participant_id,rater,rubric_version,stage)
);
alter table sim_private.pretest_rubrics enable row level security;
alter table sim_private.pretest_ratings enable row level security;
revoke all on sim_private.pretest_rubrics,sim_private.pretest_ratings from public,anon,authenticated;

create function public.ai_pretest_rating(p_action text,p_data jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
  actor uuid := auth.uid();
  pid text := p_data->>'participant_id';
  phase text := coalesce(p_data->>'stage','independen');
  v text := 'pilot-v0.1';
  keys text[] := array['verify','instruct','intervene','privacy'];
  k text; val text;
  s jsonb := p_data->'scores'; notes jsonb := coalesce(p_data->'notes','{}');
  result jsonb; overall int := 3; sum_score int := 0; missing boolean := false;
begin
  if actor is null or not exists (
    select 1 from auth.users u join sim_private.admin_access a on lower(u.email)=a.email
    where u.id=actor and u.email_confirmed_at is not null
  ) then raise insufficient_privilege using message='Akun ini tidak memiliki akses penilaian.'; end if;
  if p_action='list' then
    select coalesce(jsonb_agg(jsonb_build_object('id',r.participant_id,'scored',q.participant_id is not null)
      order by r.participant_id),'[]') into result
    from public.ai_survey_responses r
    left join sim_private.pretest_ratings q on q.participant_id=r.participant_id and q.rater=actor
      and q.rubric_version=v and q.stage='independen'
    where r.instrument_version<>'testbed-demo' and right(r.participant_id,2)<>'00';
    return jsonb_build_object('participants',result);
  end if;
  if p_action not in ('load','save') or phase not in ('independen','rekonsiliasi')
     or not exists(select 1 from public.ai_survey_responses r where r.participant_id=pid
       and r.instrument_version<>'testbed-demo' and right(r.participant_id,2)<>'00') then
    return jsonb_build_object('error','Pretest atau tahap penilaian tidak tersedia.');
  end if;
  if p_action='load' then
    select jsonb_build_object('version',v,'rubric',b.body,'answers',
      jsonb_build_object('verify',r.answers->>'verify','instruct',r.answers->>'instruct',
        'intervene',r.answers->>'intervene','privacy',r.answers->>'privacy'),
      'rating',case when q.rater is not null then jsonb_build_object(
        'scores',q.scores,'notes',q.notes,'level',q.overall_level,'total',q.total,'updated_at',q.updated_at) end)
    into result from public.ai_survey_responses r cross join sim_private.pretest_rubrics b
    left join sim_private.pretest_ratings q on q.participant_id=pid and q.rater=actor
      and q.rubric_version=v and q.stage=phase
    where r.participant_id=pid and b.version=v;
    return coalesce(result,jsonb_build_object('error','Versi rubrik belum tersedia.'));
  end if;
  if jsonb_typeof(s) is distinct from 'object' or jsonb_typeof(notes) is distinct from 'object'
     or octet_length(notes::text)>12000 or not (s ?& keys) or s-keys<>'{}'::jsonb or notes-keys<>'{}'::jsonb then
    return jsonb_build_object('error','Lengkapi empat skor dengan format yang valid.');
  end if;
  foreach k in array keys loop
    val := s->>k;
    if coalesce(val,'') !~ '^([0-3]|NA)$' or length(coalesce(notes->>k,''))>500 then
      return jsonb_build_object('error','Skor atau catatan tidak valid.');
    end if;
    if val='NA' then missing:=true;
    else overall:=least(overall,val::int); sum_score:=sum_score+val::int;
    end if;
  end loop;
  if missing then overall:=null; sum_score:=null; end if;
  insert into sim_private.pretest_ratings(participant_id,rater,rubric_version,stage,scores,notes,overall_level,total)
  values(pid,actor,v,phase,s,notes,overall,sum_score)
  on conflict(participant_id,rater,rubric_version,stage) do update
  set scores=excluded.scores,notes=excluded.notes,overall_level=excluded.overall_level,
    total=excluded.total,updated_at=clock_timestamp();
  return jsonb_build_object('ok',true,'level',overall,'total',sum_score);
end;
$fn$;
revoke all on function public.ai_pretest_rating(text,jsonb) from public,anon,authenticated;
grant execute on function public.ai_pretest_rating(text,jsonb) to authenticated;
commit;
