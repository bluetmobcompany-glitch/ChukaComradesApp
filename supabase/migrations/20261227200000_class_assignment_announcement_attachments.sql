alter table public.class_announcements
  add column if not exists attachment_path text not null default '',
  add column if not exists attachment_name text not null default '';
alter table public.class_assignments
  add column if not exists attachment_path text not null default '',
  add column if not exists attachment_name text not null default '';

-- Students may read an attachment only when its parent announcement/assignment
-- belongs to their own faculty, course, year and semester.
drop policy if exists "Students can read class assignment and announcement attachments" on storage.objects;
create policy "Students can read class assignment and announcement attachments"
on storage.objects for select to public
using (
  bucket_id='class-library'
  and (select auth.jwt()->>'sub') is not null
  and (
    exists (
      select 1 from public.class_assignments a
      join public.student_profiles p on p.id=(select auth.jwt()->>'sub')
        and p.faculty=a.faculty and p.course=a.course
        and p.year_of_study=a.year_of_study and p.semester=a.semester
      where a.attachment_path=storage.objects.name and a.attachment_path<>''
    )
    or exists (
      select 1 from public.class_announcements n
      join public.student_profiles p on p.id=(select auth.jwt()->>'sub')
        and p.faculty=n.faculty and p.course=n.course
        and p.year_of_study=n.year_of_study and p.semester=n.semester
      where n.attachment_path=storage.objects.name and n.attachment_path<>''
    )
  )
);

-- A class representative can upload only to an attachment row they authored
-- for the class scope in which they are currently a representative.
drop policy if exists "Class reps upload assignment and announcement attachments" on storage.objects;
create policy "Class reps upload assignment and announcement attachments"
on storage.objects for insert to public
with check (
  bucket_id='class-library'
  and (storage.foldername(name))[1]=(select auth.jwt()->>'sub')
  and (
    exists (
      select 1 from public.class_assignments a
      join public.class_representatives r on r.student_id=(select auth.jwt()->>'sub')
        and r.faculty=a.faculty and r.course=a.course
        and r.year_of_study=a.year_of_study and r.semester=a.semester
      where a.attachment_path=storage.objects.name and a.created_by=(select auth.jwt()->>'sub')
    )
    or exists (
      select 1 from public.class_announcements n
      join public.class_representatives r on r.student_id=(select auth.jwt()->>'sub')
        and r.faculty=n.faculty and r.course=n.course
        and r.year_of_study=n.year_of_study and r.semester=n.semester
      where n.attachment_path=storage.objects.name and n.author_id=(select auth.jwt()->>'sub')
    )
  )
);

-- Allow the authoring class representative to remove an old attachment.
drop policy if exists "Class reps delete assignment and announcement attachments" on storage.objects;
create policy "Class reps delete assignment and announcement attachments"
on storage.objects for delete to public
using (
  bucket_id='class-library'
  and (
    exists (
      select 1 from public.class_assignments a
      join public.class_representatives r on r.student_id=(select auth.jwt()->>'sub')
        and r.faculty=a.faculty and r.course=a.course
        and r.year_of_study=a.year_of_study and r.semester=a.semester
      where a.attachment_path=storage.objects.name and a.created_by=(select auth.jwt()->>'sub')
    )
    or exists (
      select 1 from public.class_announcements n
      join public.class_representatives r on r.student_id=(select auth.jwt()->>'sub')
        and r.faculty=n.faculty and r.course=n.course
        and r.year_of_study=n.year_of_study and r.semester=n.semester
      where n.attachment_path=storage.objects.name and n.author_id=(select auth.jwt()->>'sub')
    )
  )
);