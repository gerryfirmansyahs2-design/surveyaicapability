begin;
create table sim_private.pretest_ai_suggestions (
  participant_id text references public.ai_survey_responses,
  version text references sim_private.pretest_rubrics,
  body jsonb not null,
  source text not null,
  primary key(participant_id,version)
);
alter table sim_private.pretest_ai_suggestions enable row level security;
revoke all on sim_private.pretest_ai_suggestions from public,anon,authenticated;
create function public.ai_pretest_suggestion(p_participant text,p_version text)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare result jsonb;
begin
  if auth.uid() is null or not exists (
    select 1 from auth.users u join sim_private.admin_access a on lower(u.email)=a.email
    where u.id=auth.uid() and u.email_confirmed_at is not null
  ) then raise insufficient_privilege using message='Akun ini tidak memiliki akses penilaian.'; end if;
  select jsonb_build_object('source',s.source,'items',s.body) into result
    from sim_private.pretest_ai_suggestions s
    where s.participant_id=p_participant and s.version=p_version;
  return coalesce(result,'{}'::jsonb);
end;
$fn$;
revoke all on function public.ai_pretest_suggestion(text,text) from public,anon,authenticated;
grant execute on function public.ai_pretest_suggestion(text,text) to authenticated;
commit;
