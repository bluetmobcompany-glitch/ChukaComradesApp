-- Chuka Comrades student setup using Firebase Authentication + Supabase database.
-- Supabase Dashboard -> Authentication -> Third-Party Auth -> add Firebase
-- Firebase Project ID: chuka-comrades-app
-- Firebase ID token subject (sub) is the Firebase UID; store it as TEXT.

create table if not exists public.student_profiles (
  id text primary key,
  email text not null,
  full_name text not null,
  registration_number text not null unique,
  faculty text not null,
  course text not null,
  year_of_study smallint not null check (year_of_study between 1 and 6),
  semester smallint not null check (semester in (1, 2)),
  phone text,
  whatsapp text,
  is_class_rep boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- If the earlier UUID/Auth.users version was already created, remove its FK and
-- convert the existing primary-key values to text before using Firebase UIDs.
do $$
declare constraint_row record;
begin
  for constraint_row in
    select conname
    from pg_constraint
    where conrelid = 'public.student_profiles'::regclass
      and contype = 'f'
      and confrelid = 'auth.users'::regclass
  loop
    execute format('alter table public.student_profiles drop constraint %I', constraint_row.conname);
  end loop;
end $$;

alter table public.student_profiles
  alter column id type text using id::text;

alter table public.student_profiles enable row level security;
grant select, insert, update on public.student_profiles to anon, authenticated;

drop policy if exists "Students can view their own setup" on public.student_profiles;
create policy "Students can view their own setup"
on public.student_profiles for select to public
using ((select auth.jwt()->>'sub') = id);

drop policy if exists "Students can create their own setup" on public.student_profiles;
create policy "Students can create their own setup"
on public.student_profiles for insert to public
with check ((select auth.jwt()->>'sub') = id);

drop policy if exists "Students can update their own setup" on public.student_profiles;
create policy "Students can update their own setup"
on public.student_profiles for update to public
using ((select auth.jwt()->>'sub') = id)
with check ((select auth.jwt()->>'sub') = id);

-- The class-representative choice is captured once during initial setup.
create or replace function public.keep_class_rep_choice_immutable()
returns trigger
language plpgsql
as $$
begin
  if new.is_class_rep is distinct from old.is_class_rep then
    raise exception 'Class representative selection cannot be changed after setup.';
  end if;
  return new;
end;
$$;

drop trigger if exists student_profiles_class_rep_immutable on public.student_profiles;
create trigger student_profiles_class_rep_immutable
before update on public.student_profiles
for each row execute function public.keep_class_rep_choice_immutable();
