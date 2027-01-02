-- Route Chuka Dates safety reports to the existing Accommodation Manager staff workspace.
alter table public.chuka_date_reports
  add column if not exists reviewer_notes text,
  add column if not exists reviewed_by text,
  add column if not exists reviewed_at timestamptz;

create table if not exists public.chuka_date_moderation_activity (
  id uuid primary key default gen_random_uuid(),
  report_id uuid references public.chuka_date_reports(id) on delete set null,
  staff_email text not null,
  action text not null,
  reported_user_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.chuka_date_moderation_activity enable row level security;
revoke all on public.chuka_date_moderation_activity from anon, authenticated;
