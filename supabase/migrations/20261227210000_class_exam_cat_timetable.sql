-- Class representative-managed CAT and examination timetable.
create table if not exists public.class_assessment_timetable (
  id uuid primary key default gen_random_uuid(),
  faculty text not null,
  course text not null,
  year_of_study smallint not null check (year_of_study between 1 and 6),
  semester smallint not null check (semester in (1,2)),
  assessment_type text not null check (assessment_type in ('CAT','Exam')),
  unit_id uuid references public.class_units(id) on delete set null,
  title text not null default '',
  assessment_date date not null,
  starts_at time not null,
  ends_at time not null,
  venue text not null default '',
  instructions text not null default '',
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (char_length(title) <= 180),
  check (char_length(instructions) <= 3000)
);
create index if not exists class_assessment_timetable_scope_date_idx
on public.class_assessment_timetable(faculty,course,year_of_study,semester,assessment_date,starts_at);
alter table public.class_assessment_timetable enable row level security;
revoke all on table public.class_assessment_timetable from anon, authenticated;
grant select, insert, update, delete on table public.class_assessment_timetable to authenticated;
drop policy if exists "Students can view their class assessment timetable" on public.class_assessment_timetable;
create policy "Students can view their class assessment timetable"
on public.class_assessment_timetable for select to authenticated
using (exists (
  select 1 from public.student_profiles p
  where p.id = (select auth.jwt()->>'sub')
    and p.faculty = class_assessment_timetable.faculty
    and p.course = class_assessment_timetable.course
    and p.year_of_study = class_assessment_timetable.year_of_study
    and p.semester = class_assessment_timetable.semester
));
drop policy if exists "Class reps manage assessment timetable" on public.class_assessment_timetable;
create policy "Class reps manage assessment timetable"
on public.class_assessment_timetable for all to authenticated
using (exists (
  select 1 from public.class_representatives r
  where r.student_id = (select auth.jwt()->>'sub')
    and r.faculty = class_assessment_timetable.faculty
    and r.course = class_assessment_timetable.course
    and r.year_of_study = class_assessment_timetable.year_of_study
    and r.semester = class_assessment_timetable.semester
))
with check (
  created_by = (select auth.jwt()->>'sub')
  and exists (
    select 1 from public.class_representatives r
    where r.student_id = (select auth.jwt()->>'sub')
      and r.faculty = class_assessment_timetable.faculty
      and r.course = class_assessment_timetable.course
      and r.year_of_study = class_assessment_timetable.year_of_study
      and r.semester = class_assessment_timetable.semester
  )
);
