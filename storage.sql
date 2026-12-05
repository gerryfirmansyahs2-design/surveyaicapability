begin;

create table public.ai_survey_participants (
  participant_id text primary key check (participant_id ~ '^S[12]-[0-9]{2}$'),
  nim text unique not null check (nim ~ '^[A-Z0-9]{5,24}$'),
  code_hash bytea unique not null
);

create table public.ai_survey_responses (
  participant_id text primary key references public.ai_survey_participants,
  instrument_version text not null default 'pilot-1',
  submitted_at timestamptz not null default now(),
  consent_given boolean not null check (consent_given),
  answers jsonb not null
);

alter table public.ai_survey_participants enable row level security;
alter table public.ai_survey_responses enable row level security;
revoke all on public.ai_survey_participants, public.ai_survey_responses from public, anon, authenticated;

create function public.submit_ai_survey(participant_code text, student_number text, answers jsonb, consent_given boolean)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  id text;
  field text;
  fields text[] := array['days','tools','purpose','agent','check','confidence','verify','instruct','intervene','privacy'];
begin
  if consent_given is distinct from true or participant_code is null
     or student_number is null or student_number !~ '^[A-Z0-9]{5,24}$'
     or participant_code !~ '^[a-f0-9]{32}$'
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

  select p.participant_id into id from public.ai_survey_participants p
    where p.code_hash = sha256(convert_to(participant_code, 'UTF8'))
      and p.nim = student_number;
  if not found then return false; end if;

  insert into public.ai_survey_responses (participant_id, answers, consent_given)
    values (id, answers, true)
    on conflict on constraint ai_survey_responses_pkey do nothing;
  return exists (
    select 1 from public.ai_survey_responses r
    where r.participant_id = id and r.answers = submit_ai_survey.answers
  );
end;
$$;

revoke all on function public.submit_ai_survey(text, text, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.submit_ai_survey(text, text, jsonb, boolean) to anon;

commit;
