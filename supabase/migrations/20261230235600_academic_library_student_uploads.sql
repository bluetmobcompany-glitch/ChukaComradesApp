-- Let every signed-in student contribute files to an existing permanent course unit.
-- Unit catalogue ownership remains with class representatives; students cannot create units.

alter table public.academic_library_resources
  drop constraint if exists academic_library_resources_category_check;

alter table public.academic_library_resources
  add constraint academic_library_resources_category_check
  check (category in ('Notes','Past papers','CATs','Practicals','Marking schemes','Revision materials','Examinations'));

drop policy if exists "Class representatives publish library resources" on public.academic_library_resources;
drop policy if exists academic_library_rep_insert on public.academic_library_resources;
drop policy if exists "Uploaders can update their own library resources" on public.academic_library_resources;
drop policy if exists "Uploaders can delete their own library resources" on public.academic_library_resources;
drop policy if exists academic_library_owner_delete on public.academic_library_resources;

create policy academic_library_student_insert
  on public.academic_library_resources
  for insert to authenticated
  with check (
    uploaded_by = (select auth.jwt() ->> 'sub')
    and exists (
      select 1
      from public.class_units u
      where u.faculty = academic_library_resources.faculty
        and u.course = academic_library_resources.course
        and u.year_of_study = academic_library_resources.year_of_study
        and u.semester = academic_library_resources.semester
        and upper(u.unit_code) = upper(academic_library_resources.unit_code)
    )
  );

create policy academic_library_owner_delete
  on public.academic_library_resources
  for delete to authenticated
  using (uploaded_by = (select auth.jwt() ->> 'sub'));

-- Uploads are restricted to the student's own storage folder and require
-- a matching metadata row linked to a real unit in the permanent catalogue.
drop policy if exists "Class representatives upload university library files" on storage.objects;
drop policy if exists class_library_upload_verified_rep on storage.objects;
drop policy if exists "Uploaders can delete university library files" on storage.objects;
drop policy if exists class_library_delete_own_rep_files on storage.objects;

create policy academic_library_student_upload_files
  on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'class-library'
    and (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub')
    and exists (
      select 1
      from public.academic_library_resources r
      where r.storage_path = storage.objects.name
        and r.uploaded_by = (select auth.jwt() ->> 'sub')
    )
  );

create policy academic_library_student_delete_files
  on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'class-library'
    and (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub')
    and exists (
      select 1
      from public.academic_library_resources r
      where r.storage_path = storage.objects.name
        and r.uploaded_by = (select auth.jwt() ->> 'sub')
    )
  );

notify pgrst, 'reload schema';
