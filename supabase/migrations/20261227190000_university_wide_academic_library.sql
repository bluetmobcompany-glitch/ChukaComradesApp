create table if not exists public.academic_library_resources (
 id uuid primary key default gen_random_uuid(), faculty text not null, course text not null,
 year_of_study smallint not null check (year_of_study between 1 and 6),
 semester smallint not null check (semester in (1,2)), unit_code text not null, unit_name text not null,
 category text not null check (category in ('Notes','Past papers','CATs','Practicals')),
 title text not null check (char_length(title) between 2 and 180), description text not null default '',
 academic_year text not null default '', file_name text not null, storage_path text not null unique,
 uploaded_by text not null, created_at timestamptz not null default now()
);
create index if not exists academic_library_course_idx on public.academic_library_resources(faculty,course,year_of_study,semester);
create index if not exists academic_library_unit_idx on public.academic_library_resources(unit_code,category,created_at desc);
create index if not exists academic_library_created_idx on public.academic_library_resources(created_at desc);
alter table public.academic_library_resources enable row level security;
grant select,insert,update,delete on public.academic_library_resources to anon,authenticated;
drop policy if exists "Students can search the university academic library" on public.academic_library_resources;
create policy "Students can search the university academic library" on public.academic_library_resources for select to public using ((select auth.jwt()->>'sub') is not null);
drop policy if exists "Class representatives publish library resources" on public.academic_library_resources;
create policy "Class representatives publish library resources" on public.academic_library_resources for insert to public with check (
 uploaded_by=(select auth.jwt()->>'sub') and exists (select 1 from public.class_representatives r
 where r.student_id=(select auth.jwt()->>'sub') and r.faculty=academic_library_resources.faculty
 and r.course=academic_library_resources.course and r.year_of_study=academic_library_resources.year_of_study
 and r.semester=academic_library_resources.semester));
drop policy if exists "Uploaders can update their own library resources" on public.academic_library_resources;
create policy "Uploaders can update their own library resources" on public.academic_library_resources for update to public
using (uploaded_by=(select auth.jwt()->>'sub') and exists (select 1 from public.class_representatives r
 where r.student_id=(select auth.jwt()->>'sub') and r.faculty=academic_library_resources.faculty
 and r.course=academic_library_resources.course and r.year_of_study=academic_library_resources.year_of_study
 and r.semester=academic_library_resources.semester))
with check (uploaded_by=(select auth.jwt()->>'sub') and exists (select 1 from public.class_representatives r
 where r.student_id=(select auth.jwt()->>'sub') and r.faculty=academic_library_resources.faculty
 and r.course=academic_library_resources.course and r.year_of_study=academic_library_resources.year_of_study
 and r.semester=academic_library_resources.semester));
drop policy if exists "Uploaders can delete their own library resources" on public.academic_library_resources;
create policy "Uploaders can delete their own library resources" on public.academic_library_resources for delete to public
using (uploaded_by=(select auth.jwt()->>'sub') and exists (select 1 from public.class_representatives r
 where r.student_id=(select auth.jwt()->>'sub') and r.faculty=academic_library_resources.faculty
 and r.course=academic_library_resources.course and r.year_of_study=academic_library_resources.year_of_study
 and r.semester=academic_library_resources.semester));
insert into public.academic_library_resources
 (id,faculty,course,year_of_study,semester,unit_code,unit_name,category,title,description,academic_year,file_name,storage_path,uploaded_by,created_at)
select r.id,r.faculty,r.course,r.year_of_study,r.semester,u.unit_code,u.unit_name,r.category,r.title,r.description,r.academic_year,r.file_name,r.storage_path,r.uploaded_by,r.created_at
from public.class_library_resources r join public.class_units u on u.id=r.unit_id
where r.category in ('Notes','Past papers','CATs','Practicals') on conflict(id) do nothing;
drop policy if exists "Students can read university library files" on storage.objects;
create policy "Students can read university library files" on storage.objects for select to public
using (bucket_id='class-library' and (select auth.jwt()->>'sub') is not null and exists (select 1 from public.academic_library_resources r where r.storage_path=storage.objects.name));
drop policy if exists "Class representatives upload university library files" on storage.objects;
create policy "Class representatives upload university library files" on storage.objects for insert to public
with check (bucket_id='class-library' and (storage.foldername(name))[1]=(select auth.jwt()->>'sub') and exists (
 select 1 from public.academic_library_resources x join public.class_representatives r on r.student_id=(select auth.jwt()->>'sub')
 and r.faculty=x.faculty and r.course=x.course and r.year_of_study=x.year_of_study and r.semester=x.semester
 where x.storage_path=name and x.uploaded_by=(select auth.jwt()->>'sub')));
drop policy if exists "Uploaders can delete university library files" on storage.objects;
create policy "Uploaders can delete university library files" on storage.objects for delete to public
using (bucket_id='class-library' and exists (
 select 1 from public.academic_library_resources x join public.class_representatives r on r.student_id=(select auth.jwt()->>'sub')
 and r.faculty=x.faculty and r.course=x.course and r.year_of_study=x.year_of_study and r.semester=x.semester
 where x.storage_path=name and x.uploaded_by=(select auth.jwt()->>'sub')));
