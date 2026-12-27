-- Chuka Soko business storefronts and service discovery
-- Storefronts and service listings publish immediately; admin suspension is service-role controlled.

create table if not exists public.soko_provider_profiles (
 id uuid primary key default gen_random_uuid(), owner_id text not null,
 provider_type text not null check(provider_type in ('business','individual')),
 display_name text not null check(char_length(display_name) between 2 and 120),
 description text not null default '' check(char_length(description)<=2000),
 category text not null default 'Other' check(char_length(category) between 2 and 80),
 location text not null default 'Chuka' check(char_length(location) between 1 and 120),
 whatsapp text not null check(whatsapp ~ '^254[17][0-9]{8}$'),
 phone text check(phone is null or phone ~ '^254[17][0-9]{8}$'),
 logo_url text, latitude double precision, longitude double precision,
 status text not null default 'active' check(status in ('active','suspended')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(owner_id)
);
create index if not exists soko_provider_profiles_status_created_idx on public.soko_provider_profiles(status,created_at desc);
create index if not exists soko_provider_profiles_owner_idx on public.soko_provider_profiles(owner_id);
alter table public.soko_provider_profiles enable row level security;
revoke all on public.soko_provider_profiles from anon,authenticated;
grant select,insert,update,delete on public.soko_provider_profiles to authenticated;
grant all on public.soko_provider_profiles to service_role;
drop policy if exists soko_provider_profiles_public_read on public.soko_provider_profiles;
create policy soko_provider_profiles_public_read on public.soko_provider_profiles for select to authenticated using(status='active' or owner_id=(select auth.jwt()->>'sub'));
drop policy if exists soko_provider_profiles_owner_insert on public.soko_provider_profiles;
create policy soko_provider_profiles_owner_insert on public.soko_provider_profiles for insert to authenticated with check(owner_id=(select auth.jwt()->>'sub') and status='active');
drop policy if exists soko_provider_profiles_owner_update on public.soko_provider_profiles;
create policy soko_provider_profiles_owner_update on public.soko_provider_profiles for update to authenticated using(owner_id=(select auth.jwt()->>'sub') and status='active') with check(owner_id=(select auth.jwt()->>'sub') and status='active');
drop policy if exists soko_provider_profiles_owner_delete on public.soko_provider_profiles;
create policy soko_provider_profiles_owner_delete on public.soko_provider_profiles for delete to authenticated using(owner_id=(select auth.jwt()->>'sub'));

create table if not exists public.soko_service_listings (
 id uuid primary key default gen_random_uuid(), provider_id uuid not null references public.soko_provider_profiles(id) on delete cascade,
 owner_id text not null, title text not null check(char_length(title) between 3 and 120),
 description text not null default '' check(char_length(description)<=3000),
 category text not null check(char_length(category) between 2 and 80),
 price_type text not null default 'quote' check(price_type in ('fixed','range','quote')),
 price_kes numeric(12,2) check(price_kes is null or price_kes>0),
 min_price_kes numeric(12,2) check(min_price_kes is null or min_price_kes>0),
 max_price_kes numeric(12,2) check(max_price_kes is null or max_price_kes>=min_price_kes),
 location text not null default 'Chuka' check(char_length(location) between 1 and 120),
 image_url text, keywords text[] not null default '{}',
 latitude double precision, longitude double precision,
 status text not null default 'active' check(status in ('active','paused','suspended')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 constraint soko_service_price_shape check (
  (price_type='quote' and price_kes is null and min_price_kes is null and max_price_kes is null)
  or (price_type='fixed' and price_kes is not null and min_price_kes is null and max_price_kes is null)
  or (price_type='range' and price_kes is null and min_price_kes is not null and max_price_kes is not null)
 )
);
create index if not exists soko_service_listings_provider_idx on public.soko_service_listings(provider_id,created_at desc);
create index if not exists soko_service_listings_owner_idx on public.soko_service_listings(owner_id,created_at desc);
create index if not exists soko_service_listings_status_created_idx on public.soko_service_listings(status,created_at desc);
alter table public.soko_service_listings enable row level security;
revoke all on public.soko_service_listings from anon,authenticated;
grant select,insert,update,delete on public.soko_service_listings to authenticated;
grant all on public.soko_service_listings to service_role;
drop policy if exists soko_service_listings_public_read on public.soko_service_listings;
create policy soko_service_listings_public_read on public.soko_service_listings for select to authenticated using (
 (status='active' and exists(select 1 from public.soko_provider_profiles p where p.id=provider_id and p.status='active'))
 or owner_id=(select auth.jwt()->>'sub')
);
drop policy if exists soko_service_listings_owner_insert on public.soko_service_listings;
create policy soko_service_listings_owner_insert on public.soko_service_listings for insert to authenticated with check(
 owner_id=(select auth.jwt()->>'sub') and exists(select 1 from public.soko_provider_profiles p where p.id=provider_id and p.owner_id=(select auth.jwt()->>'sub') and p.status='active')
);
drop policy if exists soko_service_listings_owner_update on public.soko_service_listings;
create policy soko_service_listings_owner_update on public.soko_service_listings for update to authenticated using(owner_id=(select auth.jwt()->>'sub') and status in ('active','paused')) with check(owner_id=(select auth.jwt()->>'sub') and status in ('active','paused'));
drop policy if exists soko_service_listings_owner_delete on public.soko_service_listings;
create policy soko_service_listings_owner_delete on public.soko_service_listings for delete to authenticated using(owner_id=(select auth.jwt()->>'sub'));

create table if not exists public.soko_provider_reports(
 id uuid primary key default gen_random_uuid(),
 provider_id uuid not null references public.soko_provider_profiles(id) on delete cascade,
 reporter_id text not null,
 reason text not null check(char_length(reason) between 5 and 1000),
 status text not null default 'open' check(status in ('open','reviewing','resolved','dismissed')),
 created_at timestamptz not null default now(),
 reviewed_at timestamptz
);
create index if not exists soko_provider_reports_status_created_idx on public.soko_provider_reports(status,created_at desc);
alter table public.soko_provider_reports enable row level security;
revoke all on public.soko_provider_reports from anon,authenticated;
grant insert on public.soko_provider_reports to authenticated;
grant all on public.soko_provider_reports to service_role;
drop policy if exists soko_provider_reports_authenticated_insert on public.soko_provider_reports;
create policy soko_provider_reports_authenticated_insert on public.soko_provider_reports for insert to authenticated with check(reporter_id=(select auth.jwt()->>'sub'));

-- Existing Soko image bucket is reused; its owner-folder upload policy remains in force.
