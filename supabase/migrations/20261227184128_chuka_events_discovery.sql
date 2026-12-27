-- Chuka Events public discovery foundation.
-- Organiser publishing, payments and ticket inventory are added in later sections.

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  owner_id text,
  organizer_type text not null check (organizer_type in ('student','club','business','external')),
  organizer_name text not null check (char_length(organizer_name) between 2 and 120),
  title text not null check (char_length(title) between 3 and 140),
  slug text not null unique,
  description text not null default '' check (char_length(description) <= 6000),
  category text not null check (category in (
    'Music, parties & entertainment','Sports & gaming','Academic & career','Business & entrepreneurship',
    'Church & religious','Clubs & social meetups','Food, offers & promotions','Conferences & workshops',
    'Community & charity'
  )),
  location_scope text not null check (location_scope in ('campus','town','both')),
  venue text not null check (char_length(venue) between 2 and 180),
  starts_at timestamptz not null,
  ends_at timestamptz,
  poster_url text,
  ticket_price_kes numeric(10,2) not null default 0 check (ticket_price_kes >= 0),
  is_free boolean not null default true,
  views_count integer not null default 0 check (views_count >= 0),
  status text not null default 'draft' check (status in ('draft','published','cancelled','completed','suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint events_free_price_check check (
    (is_free and ticket_price_kes = 0) or (not is_free and ticket_price_kes > 0)
  ),
  constraint events_end_after_start check (ends_at is null or ends_at > starts_at)
);

create index if not exists events_public_feed_idx
  on public.events(status, starts_at asc) where status = 'published';
create index if not exists events_category_feed_idx
  on public.events(category, starts_at asc) where status = 'published';
create index if not exists events_location_feed_idx
  on public.events(location_scope, starts_at asc) where status = 'published';
create index if not exists events_trending_idx
  on public.events(views_count desc, starts_at asc) where status = 'published';

alter table public.events enable row level security;
revoke all on public.events from anon, authenticated;
grant select on public.events to anon, authenticated;
grant all on public.events to service_role;

create policy events_public_read on public.events
  for select to anon, authenticated
  using (status = 'published' and starts_at > now());
