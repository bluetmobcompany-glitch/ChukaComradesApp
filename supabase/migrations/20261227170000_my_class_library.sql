-- Class-scoped My Class data and private academic resource library.
create table if not exists public.class_representatives (
  id uuid primary key default gen_random_uuid(),
  student_id text not null references public.student_profiles(id) on delete cascade,
  faculty text not null, course text not null,
  year_of_study smallint not null check (year_of_study between 1 and 6),
  semester smallint not null check (semester in (1,2)),
  verified_by text, verified_at timestamptz not null default now(),
  unique (faculty, course, year_of_study, semester)
);
create table if not exists public.class_units (
  id uuid primary key default gen_random_uuid(),
  faculty text not null, course text not null,
  year_of_study smallint not null check (year_of_study between 1 and 6),
  semester smallint not null check (semester in (1,2)),
  unit_code text not null, unit_name text not null, created_by text,
  created_at timestamptz not null default now(),
  unique (faculty, course, year_of_study, semester, unit_code)
);
create table if not exists public.class_timetable (
  id uuid primary key default gen_random_uuid(),
  faculty text not null, course text not null,
  year_of_study smallint not null check (year_of_study between 1 and 6),
  semester smallint not null check (semester in (1,2)),
  unit_id uuid references public.class_units(id) on delete set null,
  day_of_week smallint not null check (day_of_week between 1 and 7),
  starts_at time not null, ends_at time not null,
  venue text not null default '', lecturer text not null default '',
  class_type text not null default 'Lecture' check (class_type in ('Lecture','Tutorial','Practical','Seminar','Other')),
  created_at timestamptz not null default now(), check (ends_at > starts_at)
);
create table if not exists public.class_announcements (
  id uuid primary key default gen_random_uuid(),
  faculty text not null, course text not null,
  year_of_study smallint not null check (year_of_study between 1 and 6),
  semester smallint not null check (semester in (1,2)),
  title text not null check (char_length(title) between 3 and 140),
  body text not null check (char_length(body) between 1 and 5000),
  pinned boolean not null default false, author_id text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.class_library_resources (
  id uuid primary key default gen_random_uuid(),
  faculty text not null, course text not null,
  year_of_study smallint not null check (year_of_study between 1 and 6),
  semester smallint not null check (semester in (1,2)),
  unit_id uuid not null references public.class_units(id) on delete cascade,
  category text not null check (category in ('Notes','Past papers','CATs','Practicals','Assignments')),
  title text not null check (char_length(title) between 2 and 180),
  description text not null default '', academic_year text not null default '',
  file_name text not null, storage_path text not null unique, uploaded_by text not null,
  created_at timestamptz not null default now()
);
create index if not exists class_units_scope_idx on public.class_units(faculty,course,year_of_study,semester);
create index if not exists class_timetable_scope_idx on public.class_timetable(faculty,course,year_of_study,semester,day_of_week,starts_at);
create index if not exists class_announcements_scope_idx on public.class_announcements(faculty,course,year_of_study,semester,created_at desc);
create index if not exists class_library_scope_idx on public.class_library_resources(faculty,course,year_of_study,semester,unit_id,category);

alter table public.class_representatives enable row level security;
alter table public.class_units enable row level security;
alter table public.class_timetable enable row level security;
alter table public.class_announcements enable row level security;
alter table public.class_library_resources enable row level security;
grant select on public.class_representatives to anon, authenticated;
grant select,insert,update,delete on public.class_units,public.class_timetable,public.class_announcements,public.class_library_resources to anon,authenticated;

drop policy if exists "Students can view their class rep assignment" on public.class_representatives;
create policy "Students can view their class rep assignment" on public.class_representatives for select to public
using (student_id=(select auth.jwt()->>'sub'));
drop policy if exists "Students can view units for their class" on public.class_units;
create policy "Students can view units for their class" on public.class_units for select to public
using (exists(select 1 from public.student_profiles p where p.id=(select auth.jwt()->>'sub') and p.faculty=class_units.faculty and p.course=class_units.course and p.year_of_study=class_units.year_of_study and p.semester=class_units.semester));
drop policy if exists "Verified class reps manage units" on public.class_units;
create policy "Verified class reps manage units" on public.class_units for all to public
using (exists(select 1 from public.class_representatives r where r.student_id=(select auth.jwt()->>'sub') and r.faculty=class_units.faculty and r.course=class_units.course and r.year_of_study=class_units.year_of_study and r.semester=class_units.semester))
with check (exists(select 1 from public.class_representatives r where r.student_id=(select auth.jwt()->>'sub') and r.faculty=class_units.faculty and r.course=class_units.course and r.year_of_study=class_units.year_of_study and r.semester=class_units.semester));
drop policy if exists "Students can view their class timetable" on public.class_timetable;
create policy "Students can view their class timetable" on public.class_timetable for select to public
using (exists(select 1 from public.student_profiles p where p.id=(select auth.jwt()->>'sub') and p.faculty=class_timetable.faculty and p.course=class_timetable.course and p.year_of_study=class_timetable.year_of_study and p.semester=class_timetable.semester));
drop policy if exists "Verified class reps manage timetable" on public.class_timetable;
create policy "Verified class reps manage timetable" on public.class_timetable for all to public
using (exists(select 1 from public.class_representatives r where r.student_id=(select auth.jwt()->>'sub') and r.faculty=class_timetable.faculty and r.course=class_timetable.course and r.year_of_study=class_timetable.year_of_study and r.semester=class_timetable.semester))
with check (exists(select 1 from public.class_representatives r where r.student_id=(select auth.jwt()->>'sub') and r.faculty=class_timetable.faculty and r.course=class_timetable.course and r.year_of_study=class_timetable.year_of_study and r.semester=class_timetable.semester));
drop policy if exists "Students can view their class announcements" on public.class_announcements;
create policy "Students can view their class announcements" on public.class_announcements for select to public
using (exists(select 1 from public.student_profiles p where p.id=(select auth.jwt()->>'sub') and p.faculty=class_announcements.faculty and p.course=class_announcements.course and p.year_of_study=class_announcements.year_of_study and p.semester=class_announcements.semester));
drop policy if exists "Verified class reps manage announcements" on public.class_announcements;
create policy "Verified class reps manage announcements" on public.class_announcements for all to public
using (exists(select 1 from public.class_representatives r where r.student_id=(select auth.jwt()->>'sub') and r.faculty=class_announcements.faculty and r.course=class_announcements.course and r.year_of_study=class_announcements.year_of_study and r.semester=class_announcements.semester))
with check (exists(select 1 from public.class_representatives r where r.student_id=(select auth.jwt()->>'sub') and r.faculty=class_announcements.faculty and r.course=class_announcements.course and r.year_of_study=class_announcements.year_of_study and r.semester=class_announcements.semester and author_id=(select auth.jwt()->>'sub')));
drop policy if exists "Students can view resources for their class" on public.class_library_resources;
create policy "Students can view resources for their class" on public.class_library_resources for select to public
using (exists(select 1 from public.student_profiles p where p.id=(select auth.jwt()->>'sub') and p.faculty=class_library_resources.faculty and p.course=class_library_resources.course and p.year_of_study=class_library_resources.year_of_study and p.semester=class_library_resources.semester));
drop policy if exists "Verified class reps manage library resources" on public.class_library_resources;
create policy "Verified class reps manage library resources" on public.class_library_resources for all to public
using (exists(select 1 from public.class_representatives r where r.student_id=(select auth.jwt()->>'sub') and r.faculty=class_library_resources.faculty and r.course=class_library_resources.course and r.year_of_study=class_library_resources.year_of_study and r.semester=class_library_resources.semester))
with check (exists(select 1 from public.class_representatives r where r.student_id=(select auth.jwt()->>'sub') and r.faculty=class_library_resources.faculty and r.course=class_library_resources.course and r.year_of_study=class_library_resources.year_of_study and r.semester=class_library_resources.semester and uploaded_by=(select auth.jwt()->>'sub')));


-- Seed the current Year 3, Semester 1 Electrical and Electronics Engineering units.
insert into public.class_units (faculty,course,year_of_study,semester,unit_code,unit_name)
values
 ('Faculty of Engineering','Bachelor of Science in Electrical and Electronics Engineering',3,1,'EENG 342','Electrical Machines II'),
 ('Faculty of Engineering','Bachelor of Science in Electrical and Electronics Engineering',3,1,'EENG 343','Electrical Motors I'),
 ('Faculty of Engineering','Bachelor of Science in Electrical and Electronics Engineering',3,1,'EENG 352','Circuit and Network Analysis II'),
 ('Faculty of Engineering','Bachelor of Science in Electrical and Electronics Engineering',3,1,'EENG 361','Power Systems I'),
 ('Faculty of Engineering','Bachelor of Science in Electrical and Electronics Engineering',3,1,'EENG 393','Analogue Electronics I'),
 ('Faculty of Engineering','Bachelor of Science in Electrical and Electronics Engineering',3,1,'EENG 394','Digital Electronics'),
 ('Faculty of Engineering','Bachelor of Science in Electrical and Electronics Engineering',3,1,'MATH 304','Complex Analysis I'),
 ('Faculty of Engineering','Bachelor of Science in Electrical and Electronics Engineering',3,1,'MATH 322','Ordinary Differential Equations')
on conflict (faculty,course,year_of_study,semester,unit_code) do update set unit_name=excluded.unit_name;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('class-library','class-library',false,20971520,array['application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','image/jpeg','image/png'])
on conflict(id) do update set public=false,file_size_limit=20971520,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists "Verified class reps upload class library files" on storage.objects;
create policy "Verified class reps upload class library files" on storage.objects for insert to public
with check (bucket_id='class-library' and (storage.foldername(name))[1]=(select auth.jwt()->>'sub') and exists(select 1 from public.class_library_resources x join public.class_representatives r on r.student_id=(select auth.jwt()->>'sub') and r.faculty=x.faculty and r.course=x.course and r.year_of_study=x.year_of_study and r.semester=x.semester where x.storage_path=name and x.uploaded_by=(select auth.jwt()->>'sub')));
drop policy if exists "Students can download their class library files" on storage.objects;
create policy "Students can download their class library files" on storage.objects for select to public
using (bucket_id='class-library' and exists(select 1 from public.class_library_resources x join public.student_profiles p on p.id=(select auth.jwt()->>'sub') and p.faculty=x.faculty and p.course=x.course and p.year_of_study=x.year_of_study and p.semester=x.semester where x.storage_path=name));
drop policy if exists "Verified class reps delete class library files" on storage.objects;
create policy "Verified class reps delete class library files" on storage.objects for delete to public
using (bucket_id='class-library' and exists(select 1 from public.class_library_resources x join public.class_representatives r on r.student_id=(select auth.jwt()->>'sub') and r.faculty=x.faculty and r.course=x.course and r.year_of_study=x.year_of_study and r.semester=x.semester where x.storage_path=name and x.uploaded_by=(select auth.jwt()->>'sub')));
