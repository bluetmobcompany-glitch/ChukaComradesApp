-- Allow signed-in students to save discovered external learning resources
-- as searchable Library links without uploading or copying the source file.

create table if not exists public.academic_library_saved_links (
  id uuid primary key default gen_random_uuid(),
  faculty text not null,
  course text not null,
  year_of_study smallint not null check (year_of_study between 1 and 8),
  semester smallint not null check (semester between 1 and 3),
  unit_code text not null,
  unit_name text not null,
  category text not null default 'Notes'
    check (category in ('Notes', 'Past papers', 'CATs', 'Practicals', 'Research', 'Other')),
  title text not null check (length(trim(title)) between 1 and 500),
  description text not null default '',
  academic_year text not null default '',
  source_url text not null check (source_url ~ '^https://'),
  source_name text not null default '',
  saved_by text not null default (auth.jwt() ->> 'sub'),
  created_at timestamptz not null default now()
);

create unique index if not exists academic_library_saved_links_scope_url_uidx
  on public.academic_library_saved_links
  (faculty, course, year_of_study, semester, unit_code, lower(source_url));

create index if not exists academic_library_saved_links_scope_created_idx
  on public.academic_library_saved_links
  (faculty, course, year_of_study, semester, unit_code, created_at desc);

alter table public.academic_library_saved_links enable row level security;

drop policy if exists academic_library_saved_links_read on public.academic_library_saved_links;
create policy academic_library_saved_links_read
  on public.academic_library_saved_links
  for select to anon, authenticated
  using (true);

drop policy if exists academic_library_saved_links_insert on public.academic_library_saved_links;
create policy academic_library_saved_links_insert
  on public.academic_library_saved_links
  for insert to authenticated
  with check (
    saved_by = (select auth.jwt() ->> 'sub')
    and exists (
      select 1 from public.class_units u
      where u.faculty = academic_library_saved_links.faculty
        and u.course = academic_library_saved_links.course
        and u.year_of_study = academic_library_saved_links.year_of_study
        and u.semester = academic_library_saved_links.semester
        and upper(u.unit_code) = upper(academic_library_saved_links.unit_code)
    )
  );

drop policy if exists academic_library_saved_links_delete_own on public.academic_library_saved_links;
create policy academic_library_saved_links_delete_own
  on public.academic_library_saved_links
  for delete to authenticated
  using (saved_by = (select auth.jwt() ->> 'sub'));

grant select on public.academic_library_saved_links to anon, authenticated;
grant insert, delete on public.academic_library_saved_links to authenticated;
