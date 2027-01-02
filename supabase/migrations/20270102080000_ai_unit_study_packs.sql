create table if not exists public.academic_unit_study_packs (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null unique references public.class_units(id) on delete cascade,
  faculty text not null,
  course text not null,
  year_of_study smallint not null check (year_of_study between 1 and 6),
  semester smallint not null check (semester between 1 and 2),
  unit_code text not null,
  unit_name text not null,
  status text not null default 'queued' check (status in ('queued','generating','ready','failed')),
  content jsonb not null default '{}'::jsonb,
  model text not null default '',
  generation_attempts integer not null default 0 check (generation_attempts >= 0),
  last_error text not null default '',
  last_attempt_at timestamptz,
  generated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists academic_unit_study_packs_status_idx
  on public.academic_unit_study_packs(status, updated_at);

alter table public.academic_unit_study_packs enable row level security;
revoke all on public.academic_unit_study_packs from anon, authenticated;
grant select on public.academic_unit_study_packs to authenticated;
grant all on public.academic_unit_study_packs to service_role;

drop policy if exists academic_unit_study_packs_student_read on public.academic_unit_study_packs;
create policy academic_unit_study_packs_student_read
  on public.academic_unit_study_packs for select to authenticated
  using ((select auth.jwt()->>'sub') is not null);

create or replace function public.enqueue_academic_unit_study_pack()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.academic_unit_study_packs (
      unit_id, faculty, course, year_of_study, semester, unit_code, unit_name, status
    ) values (
      new.id, new.faculty, new.course, new.year_of_study, new.semester, new.unit_code, new.unit_name, 'queued'
    )
    on conflict (unit_id) do nothing;
  elsif new.unit_code is distinct from old.unit_code
     or new.unit_name is distinct from old.unit_name then
    insert into public.academic_unit_study_packs (
      unit_id, faculty, course, year_of_study, semester, unit_code, unit_name, status,
      content, model, generation_attempts, last_error, last_attempt_at, generated_at, updated_at
    ) values (
      new.id, new.faculty, new.course, new.year_of_study, new.semester, new.unit_code, new.unit_name, 'queued',
      '{}'::jsonb, '', 0, '', null, null, now()
    )
    on conflict (unit_id) do update set
      faculty = excluded.faculty,
      course = excluded.course,
      year_of_study = excluded.year_of_study,
      semester = excluded.semester,
      unit_code = excluded.unit_code,
      unit_name = excluded.unit_name,
      status = 'queued',
      content = '{}'::jsonb,
      model = '',
      generation_attempts = 0,
      last_error = '',
      last_attempt_at = null,
      generated_at = null,
      updated_at = now();
  end if;
  return new;
end;
$$;

revoke all on function public.enqueue_academic_unit_study_pack() from public, anon, authenticated;
drop trigger if exists enqueue_academic_unit_study_pack on public.class_units;
create trigger enqueue_academic_unit_study_pack
  after insert or update of unit_code, unit_name on public.class_units
  for each row execute function public.enqueue_academic_unit_study_pack();

insert into public.academic_unit_study_packs (
  unit_id, faculty, course, year_of_study, semester, unit_code, unit_name, status
)
select id, faculty, course, year_of_study, semester, unit_code, unit_name, 'queued'
from public.class_units
on conflict (unit_id) do nothing;
