drop policy if exists "Class reps delete assignment and announcement attachments" on storage.objects;
create policy "Class reps delete assignment and announcement attachments"
on storage.objects for delete to public
using (
  bucket_id='class-library'
  and (storage.foldername(name))[1]=(select auth.jwt()->>'sub')
  and (
    (
      (storage.foldername(name))[2]='class-assignments'
      and exists (
        select 1 from public.class_assignments a
        join public.class_representatives r on r.student_id=(select auth.jwt()->>'sub')
          and r.faculty=a.faculty and r.course=a.course
          and r.year_of_study=a.year_of_study and r.semester=a.semester
        where a.id=(storage.foldername(name))[3]::uuid
          and a.created_by=(select auth.jwt()->>'sub')
      )
    )
    or
    (
      (storage.foldername(name))[2]='class-announcements'
      and exists (
        select 1 from public.class_announcements n
        join public.class_representatives r on r.student_id=(select auth.jwt()->>'sub')
          and r.faculty=n.faculty and r.course=n.course
          and r.year_of_study=n.year_of_study and r.semester=n.semester
        where n.id=(storage.foldername(name))[3]::uuid
          and n.author_id=(select auth.jwt()->>'sub')
      )
    )
  )
);