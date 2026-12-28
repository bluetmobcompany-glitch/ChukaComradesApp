create table if not exists public.event_notifications (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  recipient_id text not null,
  announcement_id uuid not null,
  title text not null check (char_length(title) between 1 and 140),
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique (announcement_id, recipient_id)
);
create index if not exists event_notifications_recipient_created_idx
  on public.event_notifications (recipient_id, created_at desc);
alter table public.event_notifications enable row level security;
revoke all on public.event_notifications from anon, authenticated;
grant select on public.event_notifications to authenticated;
drop policy if exists "Ticket holders can read their event notifications" on public.event_notifications;
create policy "Ticket holders can read their event notifications"
  on public.event_notifications for select to authenticated
  using (recipient_id = (select auth.jwt()->>'sub'));
