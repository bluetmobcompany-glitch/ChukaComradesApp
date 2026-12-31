-- Keep the app's canonical public.profiles records in sync with the
-- student_profiles compatibility table used by hostel and academic RPCs.

alter table public.profiles
  add column if not exists registration_number text,
  add column if not exists class_faculty text,
  add column if not exists class_course text,
  add column if not exists class_year smallint,
  add column if not exists class_semester smallint,
  add column if not exists class_rep_requested boolean not null default false,
  add column if not exists class_rep_verified boolean not null default false;

create unique index if not exists profiles_registration_number_unique
  on public.profiles (upper(btrim(registration_number)))
  where registration_number is not null and btrim(registration_number) <> '';

update public.profiles p
set registration_number = s.registration_number,
    class_faculty = s.faculty,
    class_course = s.course,
    class_year = s.year_of_study,
    class_semester = s.semester,
    class_rep_requested = s.is_class_rep,
    class_rep_verified = exists (
      select 1 from public.class_representatives r
      where r.student_id = s.id
        and r.faculty = s.faculty
        and r.course = s.course
        and r.year_of_study = s.year_of_study
        and r.semester = s.semester
    ),
    display_name = coalesce(nullif(btrim(p.display_name), ''), s.full_name),
    email = coalesce(nullif(btrim(p.email), ''), s.email),
    phone = coalesce(p.phone, s.phone),
    whatsapp = coalesce(p.whatsapp, s.whatsapp),
    updated_at = now()
from public.student_profiles s
where s.id = p.id;

create or replace function public.sync_student_profile_from_profile()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $function$
declare
  v_full_name text;
begin
  if new.registration_number is null or btrim(new.registration_number) = ''
     or new.class_faculty is null or btrim(new.class_faculty) = ''
     or new.class_course is null or btrim(new.class_course) = ''
     or new.class_year is null or new.class_year not between 1 and 6
     or new.class_semester is null or new.class_semester not in (1, 2) then
    return new;
  end if;

  v_full_name := coalesce(
    nullif(btrim(new.display_name), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Student'
  );

  insert into public.student_profiles (
    id, email, full_name, registration_number, faculty, course,
    year_of_study, semester, phone, whatsapp, is_class_rep
  ) values (
    new.id, coalesce(new.email, ''), v_full_name,
    upper(btrim(new.registration_number)), btrim(new.class_faculty),
    btrim(new.class_course), new.class_year, new.class_semester,
    new.phone, new.whatsapp, coalesce(new.class_rep_requested, false)
  )
  on conflict (id) do update set
    email = excluded.email,
    full_name = excluded.full_name,
    registration_number = excluded.registration_number,
    faculty = excluded.faculty,
    course = excluded.course,
    year_of_study = excluded.year_of_study,
    semester = excluded.semester,
    phone = excluded.phone,
    whatsapp = excluded.whatsapp,
    is_class_rep = public.student_profiles.is_class_rep,
    updated_at = now();

  update public.profiles p
  set class_rep_verified = exists (
    select 1 from public.class_representatives r
    where r.student_id = new.id
      and r.faculty = new.class_faculty
      and r.course = new.class_course
      and r.year_of_study = new.class_year
      and r.semester = new.class_semester
  )
  where p.id = new.id;

  return new;
end;
$function$;

drop trigger if exists profiles_sync_student_profile on public.profiles;
create trigger profiles_sync_student_profile
after insert or update of email, display_name, registration_number, class_faculty,
  class_course, class_year, class_semester, class_rep_requested, phone, whatsapp
on public.profiles
for each row execute function public.sync_student_profile_from_profile();

grant select, insert, update on public.profiles to anon, authenticated;
grant select, insert, update on public.student_profiles to anon, authenticated;

notify pgrst, 'reload schema';
