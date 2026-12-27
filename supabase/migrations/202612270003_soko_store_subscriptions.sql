-- Chuka Soko self-service store subscriptions
-- Seven-day free trial followed by manually paid KSh 200 / 30-day access.
alter table public.soko_provider_profiles
  add column if not exists trial_ends_at timestamptz,
  add column if not exists subscription_expires_at timestamptz;

update public.soko_provider_profiles
set trial_ends_at = coalesce(trial_ends_at, now() + interval '7 days')
where trial_ends_at is null;
alter table public.soko_provider_profiles
  alter column trial_ends_at set default (now() + interval '7 days');

create table if not exists public.soko_store_subscription_payments (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.soko_provider_profiles(id) on delete cascade,
  owner_id text not null,
  reference text not null unique,
  amount_subunits integer not null default 20000 check (amount_subunits = 20000),
  currency text not null default 'KES' check (currency = 'KES'),
  status text not null default 'pending' check (status in ('pending','paid','failed')),
  authorization_url text,
  access_code text,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists soko_store_subscription_payments_owner_idx
  on public.soko_store_subscription_payments(owner_id, created_at desc);
alter table public.soko_store_subscription_payments enable row level security;
revoke all on public.soko_store_subscription_payments from anon, authenticated;
grant select on public.soko_store_subscription_payments to authenticated;
grant all on public.soko_store_subscription_payments to service_role;
drop policy if exists soko_store_subscription_payments_owner_read on public.soko_store_subscription_payments;
create policy soko_store_subscription_payments_owner_read
  on public.soko_store_subscription_payments for select to authenticated
  using (owner_id = (select auth.jwt()->>'sub'));

create or replace function public.guard_soko_provider_billing_fields()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user not in ('service_role', 'postgres', 'supabase_admin') then
    if tg_op = 'INSERT' then
      new.trial_ends_at := now() + interval '7 days';
      new.subscription_expires_at := null;
    else
      new.trial_ends_at := old.trial_ends_at;
      new.subscription_expires_at := old.subscription_expires_at;
    end if;
  elsif tg_op = 'INSERT' then
    new.trial_ends_at := coalesce(new.trial_ends_at, now() + interval '7 days');
  end if;
  return new;
end;
$$;
drop trigger if exists soko_provider_billing_guard on public.soko_provider_profiles;
create trigger soko_provider_billing_guard
before insert or update on public.soko_provider_profiles
for each row execute function public.guard_soko_provider_billing_fields();

create or replace function public.complete_soko_store_subscription_payment(p_reference text)
returns jsonb language plpgsql set search_path = public as $$
declare
  v_payment public.soko_store_subscription_payments%rowtype;
  v_expiry timestamptz;
begin
  select * into v_payment from public.soko_store_subscription_payments
  where reference = p_reference for update;
  if not found then raise exception 'Store subscription payment not found'; end if;
  if v_payment.status = 'paid' then
    select subscription_expires_at into v_expiry from public.soko_provider_profiles where id = v_payment.provider_id;
    return jsonb_build_object('success', true, 'already_completed', true, 'subscription_expires_at', v_expiry);
  end if;
  if v_payment.status <> 'pending' then raise exception 'Store subscription payment is not pending'; end if;
  update public.soko_provider_profiles
  set subscription_expires_at = greatest(coalesce(subscription_expires_at, trial_ends_at, now()), now()) + interval '30 days',
      updated_at = now()
  where id = v_payment.provider_id and owner_id = v_payment.owner_id
  returning subscription_expires_at into v_expiry;
  if not found then raise exception 'Store owner or provider record mismatch'; end if;
  update public.soko_store_subscription_payments
  set status = 'paid', paid_at = coalesce(paid_at, now()) where id = v_payment.id;
  return jsonb_build_object('success', true, 'subscription_expires_at', v_expiry);
end;
$$;
revoke all on function public.complete_soko_store_subscription_payment(text) from public, anon, authenticated;
grant execute on function public.complete_soko_store_subscription_payment(text) to service_role;

drop policy if exists soko_provider_profiles_public_read on public.soko_provider_profiles;
create policy soko_provider_profiles_public_read on public.soko_provider_profiles
for select to authenticated using (
  (status = 'active' and (trial_ends_at > now() or subscription_expires_at > now()))
  or owner_id = (select auth.jwt()->>'sub')
);
drop policy if exists soko_service_listings_public_read on public.soko_service_listings;
create policy soko_service_listings_public_read on public.soko_service_listings
for select to authenticated using (
  (status = 'active' and exists (
    select 1 from public.soko_provider_profiles p
    where p.id = provider_id and p.status = 'active'
      and (p.trial_ends_at > now() or p.subscription_expires_at > now())
  )) or owner_id = (select auth.jwt()->>'sub')
);
drop policy if exists soko_service_listings_owner_insert on public.soko_service_listings;
create policy soko_service_listings_owner_insert on public.soko_service_listings
for insert to authenticated with check (
  owner_id = (select auth.jwt()->>'sub') and exists (
    select 1 from public.soko_provider_profiles p
    where p.id = provider_id and p.owner_id = (select auth.jwt()->>'sub')
      and p.status = 'active' and (p.trial_ends_at > now() or p.subscription_expires_at > now())
  )
);
drop policy if exists soko_service_listings_owner_update on public.soko_service_listings;
create policy soko_service_listings_owner_update on public.soko_service_listings
for update to authenticated using (owner_id = (select auth.jwt()->>'sub') and status in ('active','paused'))
with check (
  owner_id = (select auth.jwt()->>'sub') and status in ('active','paused') and exists (
    select 1 from public.soko_provider_profiles p
    where p.id = provider_id and p.owner_id = (select auth.jwt()->>'sub')
      and p.status = 'active' and (p.trial_ends_at > now() or p.subscription_expires_at > now())
  )
);