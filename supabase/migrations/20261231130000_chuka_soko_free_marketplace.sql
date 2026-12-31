-- Chuka Soko is a free community marketplace: no listing, request, storefront or service fees.
-- Remove legacy expiry-based visibility gates for active providers and their services.
drop policy if exists soko_provider_profiles_public_read on public.soko_provider_profiles;
create policy soko_provider_profiles_public_read on public.soko_provider_profiles
for select to authenticated using (status = 'active' or owner_id = (select auth.jwt()->>'sub'));

drop policy if exists soko_service_listings_public_read on public.soko_service_listings;
create policy soko_service_listings_public_read on public.soko_service_listings
for select to authenticated using (
  (status = 'active' and exists (
    select 1 from public.soko_provider_profiles p
    where p.id = provider_id and p.status = 'active'
  )) or owner_id = (select auth.jwt()->>'sub')
);

drop policy if exists soko_service_listings_owner_insert on public.soko_service_listings;
create policy soko_service_listings_owner_insert on public.soko_service_listings
for insert to authenticated with check (
  owner_id = (select auth.jwt()->>'sub') and exists (
    select 1 from public.soko_provider_profiles p
    where p.id = provider_id and p.owner_id = (select auth.jwt()->>'sub') and p.status = 'active'
  )
);

drop policy if exists soko_service_listings_owner_update on public.soko_service_listings;
create policy soko_service_listings_owner_update on public.soko_service_listings
for update to authenticated
using (owner_id = (select auth.jwt()->>'sub') and status in ('active','paused'))
with check (
  owner_id = (select auth.jwt()->>'sub') and status in ('active','paused') and exists (
    select 1 from public.soko_provider_profiles p
    where p.id = provider_id and p.owner_id = (select auth.jwt()->>'sub') and p.status = 'active'
  )
);

-- Buyer requests can be posted directly by their authenticated owner with no paid quota.
grant insert on public.soko_requests to authenticated;
drop policy if exists soko_requests_owner_insert on public.soko_requests;
create policy soko_requests_owner_insert on public.soko_requests
for insert to authenticated with check (
  buyer_id = (select auth.jwt()->>'sub')
  and buyer_phone ~ '^254[17][0-9]{8}$'
  and buyer_whatsapp ~ '^254[17][0-9]{8}$'
);

-- Product prices are seller-controlled and may be changed by the seller at any time.
drop trigger if exists soko_listing_price_immutable on public.soko_listings;
drop function if exists public.block_soko_listing_price_change();
alter table public.soko_listings drop constraint if exists soko_listings_price_kes_check;
alter table public.soko_listings add constraint soko_listings_price_kes_nonnegative_check
  check (price_kes is null or price_kes >= 0);
