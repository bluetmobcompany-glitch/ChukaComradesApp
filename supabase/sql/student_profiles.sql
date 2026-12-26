-- Chuka Comrades student setup profile table.
-- Run in the Supabase SQL Editor for project spjnrsmhqxedixgfmlkm.
create table if not exists public.student_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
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

alter table public.student_profiles enable row level security;
grant select, insert, update on public.student_profiles to authenticated;

drop policy if exists "Students can view their own setup" on public.student_profiles;
create policy "Students can view their own setup"
on public.student_profiles for select to authenticated
using ((select auth.uid()) = id);

drop policy if exists "Students can create their own setup" on public.student_profiles;
create policy "Students can create their own setup"
on public.student_profiles for insert to authenticated
with check ((select auth.uid()) = id);

drop policy if exists "Students can update their own setup" on public.student_profiles;
create policy "Students can update their own setup"
on public.student_profiles for update to authenticated
using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);

-- A student's class-representative choice is captured at initial setup and cannot
-- be changed later through a normal profile update.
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
