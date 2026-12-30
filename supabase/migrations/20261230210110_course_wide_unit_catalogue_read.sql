-- Let a student browse every year and semester in their own course catalogue.
-- Editing and deleting units remain restricted to the active class representative.

drop policy if exists class_units_course_catalogue_read on public.class_units;
create policy class_units_course_catalogue_read
  on public.class_units
  for select to authenticated
  using (
    exists (
      select 1
      from public.profiles p
      where p.id = (select auth.jwt() ->> 'sub')
        and p.class_faculty = class_units.faculty
        and p.class_course = class_units.course
    )
  );
