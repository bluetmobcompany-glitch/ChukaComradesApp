-- Student-to-support reporting for Chuka House Connect.
create table if not exists public.hostel_support_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id text not null,
  reporter_email text,
  hostel_id uuid references public.landlord_hostels(id) on delete set null,
  category text not null check (category in ('scam','safety','landlord','hostel_listing','payment','other')),
  title text not null check (length(btrim(title)) between 4 and 120),
  description text not null check (length(btrim(description)) between 8 and 3000),
  status text not null default 'open' check (status in ('open','in_progress','resolved','closed')),
  staff_response text,
  responded_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists hostel_support_reports_status_created_idx
  on public.hostel_support_reports(status, created_at desc);
create index if not exists hostel_support_reports_reporter_created_idx
  on public.hostel_support_reports(reporter_id, created_at desc);

alter table public.hostel_support_reports enable row level security;
revoke all on public.hostel_support_reports from anon, authenticated;
grant select, insert on public.hostel_support_reports to authenticated;

drop policy if exists "Students can submit their own hostel support reports" on public.hostel_support_reports;
create policy "Students can submit their own hostel support reports"
  on public.hostel_support_reports
  for insert to authenticated
  with check (
    reporter_id = (select auth.jwt()->>'sub')
    and (select auth.jwt()->>'iss') = 'https://securetoken.google.com/chuka-comrades-app'
    and (select auth.jwt()->>'aud') = 'chuka-comrades-app'
    and exists (
      select 1 from public.student_profiles sp
       where sp.id = (select auth.jwt()->>'sub')
    )
  );

drop policy if exists "Students can view their own hostel support reports" on public.hostel_support_reports;
create policy "Students can view their own hostel support reports"
  on public.hostel_support_reports
  for select to authenticated
  using (
    reporter_id = (select auth.jwt()->>'sub')
    and (select auth.jwt()->>'iss') = 'https://securetoken.google.com/chuka-comrades-app'
    and (select auth.jwt()->>'aud') = 'chuka-comrades-app'
  );
