-- Chuka Soko business orders and built-in customer support
alter table public.soko_provider_profiles
  add column if not exists website_slug text,
  add column if not exists tagline text not null default '',
  add column if not exists business_hours jsonb not null default '{}'::jsonb,
  add column if not exists accepts_direct_payment boolean not null default true,
  add column if not exists accepts_paystack boolean not null default true;

update public.soko_provider_profiles
set website_slug = coalesce(website_slug, trim(both '-' from regexp_replace(lower(display_name), '[^a-z0-9]+', '-', 'g')) || '-' || left(replace(id::text,'-',''),6))
where website_slug is null;
create unique index if not exists soko_provider_website_slug_uidx on public.soko_provider_profiles(website_slug);

create table if not exists public.soko_orders (
 id uuid primary key default gen_random_uuid(),
 provider_id uuid not null references public.soko_provider_profiles(id) on delete cascade,
 owner_id text not null,
 customer_id text not null,
 customer_name text not null,
 customer_phone text,
 item_id uuid references public.soko_service_listings(id) on delete set null,
 item_title text not null,
 quantity integer not null default 1 check(quantity between 1 and 100),
 unit_price_kes numeric(12,2) check(unit_price_kes is null or unit_price_kes>=0),
 total_kes numeric(12,2) check(total_kes is null or total_kes>=0),
 customer_note text not null default '',
 fulfilment text not null default 'pickup' check(fulfilment in ('pickup','delivery','service')),
 payment_method text not null default 'direct' check(payment_method in ('direct','paystack')),
 payment_status text not null default 'unpaid' check(payment_status in ('unpaid','pending','paid','failed','pay_on_delivery')),
 status text not null default 'new' check(status in ('new','accepted','preparing','ready','completed','cancelled')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists soko_orders_owner_idx on public.soko_orders(owner_id,status,created_at desc);
create index if not exists soko_orders_customer_idx on public.soko_orders(customer_id,created_at desc);
alter table public.soko_orders enable row level security;
grant select,insert,update on public.soko_orders to authenticated;
grant all on public.soko_orders to service_role;
drop policy if exists soko_orders_participant_read on public.soko_orders;
create policy soko_orders_participant_read on public.soko_orders for select to authenticated
using(customer_id=(select auth.jwt()->>'sub') or owner_id=(select auth.jwt()->>'sub'));
drop policy if exists soko_orders_customer_create on public.soko_orders;
create policy soko_orders_customer_create on public.soko_orders for insert to authenticated
with check(customer_id=(select auth.jwt()->>'sub') and exists(
 select 1 from public.soko_provider_profiles p where p.id=provider_id and p.owner_id=owner_id and p.status='active'
));
drop policy if exists soko_orders_owner_update on public.soko_orders;
create policy soko_orders_owner_update on public.soko_orders for update to authenticated
using(owner_id=(select auth.jwt()->>'sub')) with check(owner_id=(select auth.jwt()->>'sub'));

create table if not exists public.soko_support_threads (
 id uuid primary key default gen_random_uuid(),
 provider_id uuid not null references public.soko_provider_profiles(id) on delete cascade,
 owner_id text not null,
 customer_id text not null,
 customer_name text not null,
 subject text not null default 'Customer enquiry',
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(provider_id,customer_id)
);
create table if not exists public.soko_support_messages (
 id uuid primary key default gen_random_uuid(),
 thread_id uuid not null references public.soko_support_threads(id) on delete cascade,
 sender_id text not null,
 body text not null check(char_length(body) between 1 and 4000),
 created_at timestamptz not null default now(),
 read_at timestamptz
);
create index if not exists soko_support_messages_thread_idx on public.soko_support_messages(thread_id,created_at);
alter table public.soko_support_threads enable row level security;
alter table public.soko_support_messages enable row level security;
grant select,insert,update on public.soko_support_threads to authenticated;
grant select,insert,update on public.soko_support_messages to authenticated;
grant all on public.soko_support_threads,public.soko_support_messages to service_role;
drop policy if exists soko_support_threads_participant on public.soko_support_threads;
create policy soko_support_threads_participant on public.soko_support_threads for all to authenticated
using(customer_id=(select auth.jwt()->>'sub') or owner_id=(select auth.jwt()->>'sub'))
with check(customer_id=(select auth.jwt()->>'sub') or owner_id=(select auth.jwt()->>'sub'));
drop policy if exists soko_support_messages_participant_read on public.soko_support_messages;
create policy soko_support_messages_participant_read on public.soko_support_messages for select to authenticated
using(exists(select 1 from public.soko_support_threads t where t.id=thread_id and (t.customer_id=(select auth.jwt()->>'sub') or t.owner_id=(select auth.jwt()->>'sub'))));
drop policy if exists soko_support_messages_participant_insert on public.soko_support_messages;
create policy soko_support_messages_participant_insert on public.soko_support_messages for insert to authenticated
with check(sender_id=(select auth.jwt()->>'sub') and exists(select 1 from public.soko_support_threads t where t.id=thread_id and (t.customer_id=sender_id or t.owner_id=sender_id)));
