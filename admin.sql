begin;
create table sim_private.admin_access (email text primary key);
insert into sim_private.admin_access values ('gerryfirmansyahs2@gmail.com');
create table sim_private.admin_audit (
  id bigint generated always as identity primary key,
  at timestamptz not null default clock_timestamp(),
  actor uuid not null,
  action text not null,
  participant_id text not null
);
revoke all on sim_private.admin_access, sim_private.admin_audit from public, anon, authenticated;

create function public.ai_admin(p_action text, p_data jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $fn$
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
    new_code := replace(gen_random_uuid()::text,'-','');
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
    end if;
  end if;
  insert into sim_private.admin_audit(actor,action,participant_id) values(actor,p_action,pid);
  return jsonb_build_object('ok',true,'participant_id',pid,'code',new_code);
exception when unique_violation then
  return jsonb_build_object('error','ID atau NIM sudah terdaftar.');
end;
$fn$;
revoke all on function public.ai_admin(text,jsonb) from public, anon, authenticated;
grant execute on function public.ai_admin(text,jsonb) to authenticated;
commit;
