-- Automatic class representative activation from the student's existing profile selection.
-- The profile checkbox is the source of truth; no separate verification queue.
create or replace function public.sync_class_representative()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if coalesce(new.is_class_rep, false) then
    insert into public.class_representatives
      (student_id, faculty, course, year_of_study, semester, verified_by, verified_at)
    values
      (new.id, new.faculty, new.course, new.year_of_study, new.semester, 'profile_auto', now())
    on conflict (faculty, course, year_of_study, semester)
    do update set student_id = excluded.student_id, verified_by = 'profile_auto', verified_at = now();
  else
    delete from public.class_representatives
    where student_id = new.id
      and faculty = new.faculty and course = new.course
      and year_of_study = new.year_of_study and semester = new.semester
      and verified_by = 'profile_auto';
  end if;
  return new;
end;
$$;
revoke all on function public.sync_class_representative() from public, anon, authenticated;
drop trigger if exists sync_class_representative_profile on public.student_profiles;
create trigger sync_class_representative_profile
after insert or update of is_class_rep, faculty, course, year_of_study, semester
on public.student_profiles
for each row execute function public.sync_class_representative();

-- Backfill students who already selected the class representative option.
insert into public.class_representatives
  (student_id, faculty, course, year_of_study, semester, verified_by, verified_at)
select id, faculty, course, year_of_study, semester, 'profile_auto', now()
from public.student_profiles
where coalesce(is_class_rep, false)
on conflict (faculty, course, year_of_study, semester)
do update set student_id = excluded.student_id, verified_by = 'profile_auto', verified_at = now();

create table if not exists public.class_assignments (
  id uuid primary key default gen_random_uuid(),
  faculty text not null, course text not null,
  year_of_study smallint not null check (year_of_study between 1 and 6),
  semester smallint not null check (semester in (1,2)),
  unit_id uuid references public.class_units(id) on delete set null,
  title text not null check (char_length(title) between 2 and 180),
  description text not null default '',
  due_at timestamptz not null,
  attachment_url text not null default '',
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists class_assignments_scope_due_idx
on public.class_assignments(faculty,course,year_of_study,semester,due_at);

create table if not exists public.class_assignment_tracker (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.class_assignments(id) on delete cascade,
  student_id text not null references public.student_profiles(id) on delete cascade,
  status text not null default 'Not started'
    check (status in ('Not started','In progress','Submitted')),
  submission_note text not null default '',
  updated_at timestamptz not null default now(),
  unique (assignment_id, student_id)
);
create index if not exists class_assignment_tracker_student_idx
on public.class_assignment_tracker(student_id, assignment_id);

alter table public.class_assignments enable row level security;
alter table public.class_assignment_tracker enable row level security;
grant select,insert,update,delete on public.class_assignments,public.class_assignment_tracker to anon,authenticated;

drop policy if exists "Students can view assignments for their class" on public.class_assignments;
create policy "Students can view assignments for their class"
on public.class_assignments for select to public
using (exists (
  select 1 from public.student_profiles p
  where p.id=(select auth.jwt()->>'sub')
    and p.faculty=class_assignments.faculty and p.course=class_assignments.course
    and p.year_of_study=class_assignments.year_of_study and p.semester=class_assignments.semester
));
drop policy if exists "Class reps manage assignments" on public.class_assignments;
create policy "Class reps manage assignments"
on public.class_assignments for all to public
using (exists (
  select 1 from public.class_representatives r
  where r.student_id=(select auth.jwt()->>'sub')
    and r.faculty=class_assignments.faculty and r.course=class_assignments.course
    and r.year_of_study=class_assignments.year_of_study and r.semester=class_assignments.semester
))
with check (exists (
  select 1 from public.class_representatives r
  where r.student_id=(select auth.jwt()->>'sub')
    and r.faculty=class_assignments.faculty and r.course=class_assignments.course
    and r.year_of_study=class_assignments.year_of_study and r.semester=class_assignments.semester
    and created_by=(select auth.jwt()->>'sub')
));

drop policy if exists "Students can view own assignment tracker" on public.class_assignment_tracker;
create policy "Students can view own assignment tracker"
on public.class_assignment_tracker for select to public
using (student_id=(select auth.jwt()->>'sub'));
drop policy if exists "Students manage own assignment tracker" on public.class_assignment_tracker;
create policy "Students manage own assignment tracker"
on public.class_assignment_tracker for all to public
using (student_id=(select auth.jwt()->>'sub'))
with check (
  student_id=(select auth.jwt()->>'sub')
  and exists (
    select 1 from public.class_assignments a
    join public.student_profiles p on p.id=(select auth.jwt()->>'sub')
    where a.id=assignment_id and a.faculty=p.faculty and a.course=p.course
      and a.year_of_study=p.year_of_study and a.semester=p.semester
  )
);
