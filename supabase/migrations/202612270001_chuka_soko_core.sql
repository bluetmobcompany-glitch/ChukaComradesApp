-- Chuka Soko core marketplace schema
-- Firebase user IDs are stored as text; authorization uses the verified JWT sub claim.

create table if not exists public.profiles (
  id text primary key, email text, display_name text, photo_url text,
  phone text, whatsapp text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_phone_format check (phone is null or phone ~ '^254[17][0-9]{8}$'),
  constraint profiles_whatsapp_format check (whatsapp is null or whatsapp ~ '^254[17][0-9]{8}$')
);
alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select, insert, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
drop policy if exists soko_profiles_owner_select on public.profiles;
create policy soko_profiles_owner_select on public.profiles for select to authenticated
  using (id = (select auth.jwt() ->> 'sub'));
drop policy if exists soko_profiles_owner_insert on public.profiles;
create policy soko_profiles_owner_insert on public.profiles for insert to authenticated
  with check (id = (select auth.jwt() ->> 'sub'));
drop policy if exists soko_profiles_owner_update on public.profiles;
create policy soko_profiles_owner_update on public.profiles for update to authenticated
  using (id = (select auth.jwt() ->> 'sub'))
  with check (id = (select auth.jwt() ->> 'sub'));

create table if not exists public.soko_listings (
  id uuid primary key default gen_random_uuid(),
  seller_id text not null, seller_name text not null,
  seller_whatsapp text not null, seller_phone text,
  title text not null check (char_length(title) between 3 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  category text not null check (category in ('Electronics','Fashion','Books & Notes','Food & Groceries','Beauty & Personal Care','Home & Living','Services','Sports & Gaming','Other')),
  item_condition text not null check (item_condition in ('New','Like New','Good','Fair','Service')),
  price_kes numeric(12,2) check (price_kes is null or price_kes > 0),
  location text not null default 'Chuka' check (char_length(location) between 1 and 100),
  image_url text,
  status text not null default 'active' check (status in ('active','paused','sold')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists soko_listings_status_created_idx on public.soko_listings(status, created_at desc);
create index if not exists soko_listings_seller_created_idx on public.soko_listings(seller_id, created_at desc);
create index if not exists soko_listings_category_status_idx on public.soko_listings(category, status);
alter table public.soko_listings enable row level security;
revoke all on public.soko_listings from anon, authenticated;
grant select, update, delete on public.soko_listings to authenticated;
grant select, insert, update, delete on public.soko_listings to service_role;
drop policy if exists soko_listings_visible_select on public.soko_listings;
create policy soko_listings_visible_select on public.soko_listings for select to authenticated
  using (status = 'active' or seller_id = (select auth.jwt() ->> 'sub'));
drop policy if exists soko_listings_owner_update on public.soko_listings;
create policy soko_listings_owner_update on public.soko_listings for update to authenticated
  using (seller_id = (select auth.jwt() ->> 'sub'))
  with check (seller_id = (select auth.jwt() ->> 'sub'));
drop policy if exists soko_listings_owner_delete on public.soko_listings;
create policy soko_listings_owner_delete on public.soko_listings for delete to authenticated
  using (seller_id = (select auth.jwt() ->> 'sub'));

create or replace function public.block_soko_listing_price_change()
returns trigger language plpgsql security invoker set search_path = public as $$
begin
  if new.price_kes is distinct from old.price_kes then
    raise exception 'Listing price cannot be changed after payment. Delete the listing and create a new one.';
  end if;
  return new;
end;
$$;
drop trigger if exists soko_listing_price_immutable on public.soko_listings;
create trigger soko_listing_price_immutable before update of price_kes on public.soko_listings
for each row execute function public.block_soko_listing_price_change();
revoke all on function public.block_soko_listing_price_change() from public, anon, authenticated;

create table if not exists public.soko_requests (
  id uuid primary key default gen_random_uuid(),
  buyer_id text not null, buyer_name text not null,
  buyer_phone text not null check (buyer_phone ~ '^254[17][0-9]{8}$'),
  buyer_whatsapp text not null check (buyer_whatsapp ~ '^254[17][0-9]{8}$'),
  title text not null check (char_length(title) between 3 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  category text not null check (category in ('Electronics','Fashion','Books & Notes','Food & Groceries','Beauty & Personal Care','Home & Living','Services','Sports & Gaming','Other')),
  location text not null default 'Chuka' check (char_length(location) between 1 and 100),
  status text not null default 'open' check (status in ('open','fulfilled','closed')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days')
);
create index if not exists soko_requests_status_created_idx on public.soko_requests(status, created_at desc);
create index if not exists soko_requests_buyer_created_idx on public.soko_requests(buyer_id, created_at desc);
create index if not exists soko_requests_expiry_idx on public.soko_requests(expires_at) where status = 'open';
alter table public.soko_requests enable row level security;
revoke all on public.soko_requests from anon, authenticated;
grant select, update on public.soko_requests to authenticated;
grant select, insert, update, delete on public.soko_requests to service_role;
drop policy if exists soko_requests_visible_select on public.soko_requests;
create policy soko_requests_visible_select on public.soko_requests for select to authenticated
  using ((status = 'open' and expires_at > now()) or buyer_id = (select auth.jwt() ->> 'sub'));
drop policy if exists soko_requests_owner_update on public.soko_requests;
create policy soko_requests_owner_update on public.soko_requests for update to authenticated
  using (buyer_id = (select auth.jwt() ->> 'sub'))
  with check (buyer_id = (select auth.jwt() ->> 'sub'));

create table if not exists public.soko_payments (
  id uuid primary key default gen_random_uuid(), user_id text not null,
  reference text not null unique, amount_subunits bigint not null check (amount_subunits > 0),
  currency text not null default 'KES' check (currency = 'KES'),
  listing_price_kes numeric(12,2) not null check (listing_price_kes > 0),
  fee_kes numeric(12,2) not null check (fee_kes > 0), listing_payload jsonb not null,
  status text not null default 'pending' check (status in ('pending','paid','failed','abandoned')),
  authorization_url text, access_code text, paystack_transaction_id bigint,
  listing_id uuid references public.soko_listings(id) on delete set null,
  failure_reason text, created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(), paid_at timestamptz
);
create index if not exists soko_payments_user_created_idx on public.soko_payments(user_id, created_at desc);
create index if not exists soko_payments_status_created_idx on public.soko_payments(status, created_at);
alter table public.soko_payments enable row level security;
revoke all on public.soko_payments from anon, authenticated;
grant select on public.soko_payments to authenticated;
grant all on public.soko_payments to service_role;
drop policy if exists soko_payments_owner_read on public.soko_payments;
create policy soko_payments_owner_read on public.soko_payments for select to authenticated
  using (user_id = (select auth.jwt() ->> 'sub'));

create table if not exists public.soko_request_usage (
  buyer_phone text primary key check (buyer_phone ~ '^254[17][0-9]{8}$'),
  free_requests_used integer not null default 0 check (free_requests_used between 0 and 5),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table public.soko_request_usage enable row level security;
revoke all on public.soko_request_usage from anon, authenticated;
grant all on public.soko_request_usage to service_role;

create table if not exists public.soko_request_payments (
  id uuid primary key default gen_random_uuid(), user_id text not null,
  buyer_phone text not null check (buyer_phone ~ '^254[17][0-9]{8}$'),
  reference text not null unique, amount_subunits bigint not null default 2000 check (amount_subunits = 2000),
  currency text not null default 'KES' check (currency = 'KES'), request_payload jsonb not null,
  status text not null default 'pending' check (status in ('pending','paid','failed','abandoned')),
  authorization_url text, access_code text, paystack_transaction_id bigint,
  request_id uuid references public.soko_requests(id) on delete set null,
  failure_reason text, created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(), paid_at timestamptz
);
create index if not exists soko_request_payments_user_created_idx on public.soko_request_payments(user_id, created_at desc);
create index if not exists soko_request_payments_status_created_idx on public.soko_request_payments(status, created_at);
alter table public.soko_request_payments enable row level security;
revoke all on public.soko_request_payments from anon, authenticated;
grant select on public.soko_request_payments to authenticated;
grant all on public.soko_request_payments to service_role;
drop policy if exists soko_request_payments_owner_read on public.soko_request_payments;
create policy soko_request_payments_owner_read on public.soko_request_payments for select to authenticated
  using (user_id = (select auth.jwt() ->> 'sub'));

create or replace function public.complete_soko_listing_payment(p_reference text)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare payment_row public.soko_payments%rowtype; created_listing_id uuid;
begin
  select * into payment_row from public.soko_payments where reference = p_reference for update;
  if not found then raise exception 'Payment reference not found'; end if;
  if payment_row.status = 'paid' and payment_row.listing_id is not null then
    return jsonb_build_object('success',true,'already_completed',true,'listing_id',payment_row.listing_id);
  end if;
  if payment_row.status <> 'pending' then raise exception 'Payment is not pending'; end if;
  insert into public.soko_listings(seller_id,seller_name,seller_whatsapp,seller_phone,title,description,category,item_condition,price_kes,location,image_url,status)
  values(payment_row.user_id,payment_row.listing_payload->>'seller_name',payment_row.listing_payload->>'seller_whatsapp',
    nullif(payment_row.listing_payload->>'seller_phone',''),payment_row.listing_payload->>'title',
    coalesce(payment_row.listing_payload->>'description',''),payment_row.listing_payload->>'category',
    payment_row.listing_payload->>'item_condition',(payment_row.listing_payload->>'price_kes')::numeric,
    payment_row.listing_payload->>'location',nullif(payment_row.listing_payload->>'image_url',''),'active')
  returning id into created_listing_id;
  update public.soko_payments set status='paid',listing_id=created_listing_id,paid_at=now(),updated_at=now() where id=payment_row.id;
  return jsonb_build_object('success',true,'already_completed',false,'listing_id',created_listing_id);
end;
$$;
revoke all on function public.complete_soko_listing_payment(text) from public, anon, authenticated;
grant execute on function public.complete_soko_listing_payment(text) to service_role;

create or replace function public.submit_soko_request(p_user_id text,p_buyer_phone text,p_reference text,p_payload jsonb)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare used_count integer; created_request public.soko_requests%rowtype;
begin
  if p_user_id is null or length(p_user_id)=0 or p_buyer_phone !~ '^254[17][0-9]{8}$' then raise exception 'Invalid buyer identity'; end if;
  insert into public.soko_request_usage(buyer_phone,free_requests_used) values(p_buyer_phone,0) on conflict(buyer_phone) do nothing;
  select free_requests_used into used_count from public.soko_request_usage where buyer_phone=p_buyer_phone for update;
  if used_count < 5 then
    update public.soko_request_usage set free_requests_used=free_requests_used+1,updated_at=now() where buyer_phone=p_buyer_phone;
    insert into public.soko_requests(buyer_id,buyer_name,buyer_phone,buyer_whatsapp,title,description,category,location)
    values(p_user_id,left(coalesce(p_payload->>'buyer_name','Chuka Comrade'),100),p_buyer_phone,p_payload->>'buyer_whatsapp',
      left(p_payload->>'title',120),left(coalesce(p_payload->>'description',''),2000),p_payload->>'category',
      left(coalesce(p_payload->>'location','Chuka'),100)) returning * into created_request;
    return jsonb_build_object('success',true,'requires_payment',false,'request',to_jsonb(created_request),
      'free_requests_used',used_count+1,'free_requests_remaining',4-used_count);
  end if;
  insert into public.soko_request_payments(user_id,buyer_phone,reference,amount_subunits,currency,request_payload,status)
  values(p_user_id,p_buyer_phone,p_reference,2000,'KES',p_payload,'pending');
  return jsonb_build_object('success',true,'requires_payment',true,'reference',p_reference,'amount_kes',20,
    'free_requests_used',used_count,'free_requests_remaining',0);
end;
$$;

create or replace function public.complete_soko_request_payment(p_reference text)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare payment_row public.soko_request_payments%rowtype; created_request_id uuid;
begin
  select * into payment_row from public.soko_request_payments where reference=p_reference for update;
  if not found then raise exception 'Request payment reference not found'; end if;
  if payment_row.status='paid' and payment_row.request_id is not null then
    return jsonb_build_object('success',true,'already_completed',true,'request_id',payment_row.request_id);
  end if;
  if payment_row.status <> 'pending' then raise exception 'Request payment is not pending'; end if;
  insert into public.soko_requests(buyer_id,buyer_name,buyer_phone,buyer_whatsapp,title,description,category,location)
  values(payment_row.user_id,left(coalesce(payment_row.request_payload->>'buyer_name','Chuka Comrade'),100),
    payment_row.buyer_phone,payment_row.request_payload->>'buyer_whatsapp',left(payment_row.request_payload->>'title',120),
    left(coalesce(payment_row.request_payload->>'description',''),2000),payment_row.request_payload->>'category',
    left(coalesce(payment_row.request_payload->>'location','Chuka'),100)) returning id into created_request_id;
  update public.soko_request_payments set status='paid',request_id=created_request_id,paid_at=now(),updated_at=now() where id=payment_row.id;
  return jsonb_build_object('success',true,'already_completed',false,'request_id',created_request_id);
end;
$$;
revoke all on function public.submit_soko_request(text,text,text,jsonb) from public, anon, authenticated;
revoke all on function public.complete_soko_request_payment(text) from public, anon, authenticated;
grant execute on function public.submit_soko_request(text,text,text,jsonb) to service_role;
grant execute on function public.complete_soko_request_payment(text) to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('soko-listing-images','soko-listing-images',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=true,file_size_limit=5242880,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists soko_listing_images_owner_insert on storage.objects;
create policy soko_listing_images_owner_insert on storage.objects for insert to authenticated
  with check (bucket_id='soko-listing-images' and (storage.foldername(name))[1]=(select auth.jwt()->>'sub'));
drop policy if exists soko_listing_images_owner_delete on storage.objects;
create policy soko_listing_images_owner_delete on storage.objects for delete to authenticated
  using (bucket_id='soko-listing-images' and (storage.foldername(name))[1]=(select auth.jwt()->>'sub'));

-- Cover the payment-to-publication foreign keys.
create index if not exists soko_payments_listing_id_idx on public.soko_payments(listing_id);
create index if not exists soko_request_payments_request_id_idx on public.soko_request_payments(request_id);
