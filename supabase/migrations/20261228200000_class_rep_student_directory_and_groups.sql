-- Class representative student directory and saved group arrangements.
-- Directory access is mediated by a SECURITY DEFINER RPC so student_profiles
-- does not need a broad SELECT policy exposing private student records.
create or replace function public.get_class_rep_students(
  p_faculty text, p_course text, p_year_of_study smallint, p_semester smallint
)
returns table(id text, full_name text, registration_number text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not exists (
    select 1 from public.class_representatives r
    where r.student_id = (select auth.jwt()->>'sub')
      and r.faculty = p_faculty and r.course = p_course
      and r.year_of_study = p_year_of_study and r.semester = p_semester
  ) then
    raise exception 'Only the assigned class representative can view this directory.';
  end if;

  return query
    select p.id, p.full_name, p.registration_number
    from public.student_profiles p
    where p.faculty = p_faculty and p.course = p_course
      and p.year_of_study = p_year_of_study and p.semester = p_semester
    order by lower(p.full_name), p.registration_number;
end;
$$;
revoke all on function public.get_class_rep_students(text,text,smallint,smallint) from public, anon;
grant execute on function public.get_class_rep_students(text,text,smallint,smallint) to authenticated;

create table if not exists public.class_rep_group_sets (
  id uuid primary key default gen_random_uuid(),
  faculty text not null, course text not null,
  year_of_study smallint not null check (year_of_study between 1 and 6),
  semester smallint not null check (semester in (1,2)),
  name text not null check (char_length(name) between 2 and 100),
  activity_type text not null default 'General',
  groups jsonb not null default '[]'::jsonb check (jsonb_typeof(groups) = 'array'),
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists class_rep_group_sets_scope_idx
on public.class_rep_group_sets(faculty,course,year_of_study,semester,updated_at desc);

create or replace function public.validate_class_rep_group_set()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare member_id text; group_item jsonb; assigned_ids text[] := '{}';
begin
  if not exists (
    select 1 from public.class_representatives r
    where r.student_id = (select auth.jwt()->>'sub')
      and r.faculty = new.faculty and r.course = new.course
      and r.year_of_study = new.year_of_study and r.semester = new.semester
  ) then
    raise exception 'Only the assigned class representative can manage group arrangements.';
  end if;
  if new.created_by <> (select auth.jwt()->>'sub') then
    raise exception 'Group arrangement owner must be the signed-in class representative.';
  end if;
  for group_item in select value from jsonb_array_elements(new.groups)
  loop
    if jsonb_typeof(group_item->'student_ids') <> 'array' then
      raise exception 'Each group must contain a student_ids array.';
    end if;
    for member_id in select jsonb_array_elements_text(group_item->'student_ids')
    loop
      if member_id = any(assigned_ids) then
        raise exception 'A student can only belong to one group in an arrangement.';
      end if;
      assigned_ids := array_append(assigned_ids, member_id);
      if not exists (
        select 1 from public.student_profiles p
        where p.id = member_id and p.faculty = new.faculty and p.course = new.course
          and p.year_of_study = new.year_of_study and p.semester = new.semester
      ) then
        raise exception 'A group contains a student outside this class.';
      end if;
    end loop;
  end loop;
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.validate_class_rep_group_set() from public, anon, authenticated;
drop trigger if exists validate_class_rep_group_set_before_write on public.class_rep_group_sets;
create trigger validate_class_rep_group_set_before_write
before insert or update on public.class_rep_group_sets
for each row execute function public.validate_class_rep_group_set();

alter table public.class_rep_group_sets enable row level security;
grant select, insert, update, delete on public.class_rep_group_sets to authenticated;
drop policy if exists "Class reps manage their own class group arrangements" on public.class_rep_group_sets;
create policy "Class reps manage their own class group arrangements"
on public.class_rep_group_sets for all to authenticated
using (
  created_by = (select auth.jwt()->>'sub')
  and exists (
    select 1 from public.class_representatives r
    where r.student_id = (select auth.jwt()->>'sub')
      and r.faculty = class_rep_group_sets.faculty and r.course = class_rep_group_sets.course
      and r.year_of_study = class_rep_group_sets.year_of_study
      and r.semester = class_rep_group_sets.semester
  )
)
with check (
  created_by = (select auth.jwt()->>'sub')
  and exists (
    select 1 from public.class_representatives r
    where r.student_id = (select auth.jwt()->>'sub')
      and r.faculty = class_rep_group_sets.faculty and r.course = class_rep_group_sets.course
      and r.year_of_study = class_rep_group_sets.year_of_study
      and r.semester = class_rep_group_sets.semester
  )
);
