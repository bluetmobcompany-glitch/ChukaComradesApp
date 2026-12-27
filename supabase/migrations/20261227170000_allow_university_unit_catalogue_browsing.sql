-- The class_units table contains only academic catalogue fields, not private student data.
-- Let signed-in students browse units across courses in the university-wide library.
drop policy if exists "Students can view units for their class" on public.class_units;
create policy "Signed-in students can browse all academic units"
on public.class_units for select
to authenticated
using ((select auth.jwt() ->> 'sub') is not null);
