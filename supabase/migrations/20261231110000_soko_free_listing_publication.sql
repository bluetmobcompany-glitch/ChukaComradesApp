-- Chuka Soko product listings are free to publish; paid request and storefront rules remain separate.
grant insert on public.soko_listings to authenticated;
drop policy if exists soko_listings_owner_insert on public.soko_listings;
create policy soko_listings_owner_insert on public.soko_listings
for insert to authenticated
with check (
  seller_id = (select auth.jwt() ->> 'sub')
  and status = 'active'
);
