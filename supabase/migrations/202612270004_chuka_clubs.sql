-- Chuka Clubs: discovery, membership, governance and monthly platform billing.
-- Firebase UID is stored as text and authorized from the verified Firebase JWT sub claim.

create table if not exists public.clubs (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null,
  name text not null check (char_length(name) between 3 and 100),
  acronym text not null default '' check (char_length(acronym) <= 20),
  slug text not null unique,
  description text not null check (char_length(description) between 20 and 2500),
  purpose text not null default '' check (char_length(purpose) <= 1500),
  category text not null check (category in ('Academic','Technology','Sports','Religious','Cultural','Social','Environment','Entrepreneurship','Arts & Media','Other')),
  campus_location text not null default 'Chuka University',
  contact_email text,
  contact_whatsapp text,
  logo_url text,
  joining_method text not null default 'instant' check (joining_method in ('instant','approval')),
  membership_fee_type text not null default 'free' check (membership_fee_type in ('free','paid')),
  membership_fee_kes numeric(10,2) not null default 0 check (membership_fee_kes >= 0),
  status text not null default 'pending_payment' check (status in ('pending_payment','active','suspended')),
  verification_status text not null default 'pending' check (verification_status in ('pending','verified','rejected')),
  registration_fee_paid_at timestamptz,
  subscription_expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint clubs_paid_fee_check check (
    (membership_fee_type = 'free' and membership_fee_kes = 0)
    or (membership_fee_type = 'paid' and membership_fee_kes > 0)
  )
);
create index if not exists clubs_public_discovery_idx on public.clubs(status, category, created_at desc);
create index if not exists clubs_owner_idx on public.clubs(owner_id);

create table if not exists public.club_memberships (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs(id) on delete cascade,
  student_id text not null,
  status text not null default 'active' check (status in ('pending','active','expired','suspended','removed','left')),
  joined_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(club_id, student_id)
);
create index if not exists club_memberships_student_idx on public.club_memberships(student_id, status);
create index if not exists club_memberships_club_idx on public.club_memberships(club_id, status);

create table if not exists public.club_membership_applications (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs(id) on delete cascade,
  student_id text not null,
  message text not null default '' check (char_length(message) <= 1000),
  status text not null default 'pending' check (status in ('pending','approved','rejected','withdrawn')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by text,
  unique(club_id, student_id)
);
create index if not exists club_applications_club_idx on public.club_membership_applications(club_id, status, created_at desc);

create table if not exists public.club_leadership (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs(id) on delete cascade,
  student_id text not null,
  role_title text not null check (char_length(role_title) between 2 and 60),
  can_manage_members boolean not null default false,
  can_publish boolean not null default false,
  can_manage_events boolean not null default false,
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  unique(club_id, student_id, role_title, starts_at)
);
create index if not exists club_leadership_active_idx on public.club_leadership(club_id, student_id) where ends_at is null;

create table if not exists public.club_announcements (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs(id) on delete cascade,
  author_id text not null,
  title text not null check (char_length(title) between 3 and 120),
  body text not null check (char_length(body) between 1 and 5000),
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists club_announcements_feed_idx on public.club_announcements(club_id, created_at desc);

create table if not exists public.club_events (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs(id) on delete cascade,
  created_by text not null,
  title text not null check (char_length(title) between 3 and 120),
  description text not null default '' check (char_length(description) <= 3000),
  venue text not null default '',
  starts_at timestamptz not null,
  ends_at timestamptz,
  status text not null default 'published' check (status in ('draft','published','cancelled','completed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists club_events_upcoming_idx on public.club_events(club_id, starts_at) where status = 'published';

create table if not exists public.club_payments (
  id uuid primary key default gen_random_uuid(),
  club_id uuid references public.clubs(id) on delete set null,
  owner_id text not null,
  payment_type text not null check (payment_type in ('registration','renewal')),
  reference text not null unique,
  amount_subunits integer not null check (amount_subunits in (160000,150000)),
  currency text not null default 'KES' check (currency = 'KES'),
  status text not null default 'pending' check (status in ('pending','paid','failed')),
  authorization_url text,
  access_code text,
  paystack_transaction_id bigint,
  club_payload jsonb,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists club_payments_owner_idx on public.club_payments(owner_id, created_at desc);

alter table public.clubs enable row level security;
alter table public.club_memberships enable row level security;
alter table public.club_membership_applications enable row level security;
alter table public.club_leadership enable row level security;
alter table public.club_announcements enable row level security;
alter table public.club_events enable row level security;
alter table public.club_payments enable row level security;

revoke all on public.clubs, public.club_memberships, public.club_membership_applications,
  public.club_leadership, public.club_announcements, public.club_events, public.club_payments
from anon, authenticated;
grant select, insert, update on public.clubs to authenticated;
grant select, insert, update on public.club_memberships to authenticated;
grant select, insert, update on public.club_membership_applications to authenticated;
grant select, insert, update on public.club_leadership to authenticated;
grant select, insert, update on public.club_announcements to authenticated;
grant select, insert, update on public.club_events to authenticated;
grant select on public.club_payments to authenticated;
grant all on public.clubs, public.club_memberships, public.club_membership_applications,
  public.club_leadership, public.club_announcements, public.club_events, public.club_payments
to service_role;

create policy clubs_public_read on public.clubs for select to authenticated
using (status = 'active' or owner_id = (select auth.jwt()->>'sub'));
create policy clubs_owner_insert on public.clubs for insert to authenticated
with check (owner_id = (select auth.jwt()->>'sub') and status = 'pending_payment');
create policy clubs_owner_update_active on public.clubs for update to authenticated
using (owner_id = (select auth.jwt()->>'sub') and status = 'active' and subscription_expires_at > now())
with check (owner_id = (select auth.jwt()->>'sub') and status = 'active' and subscription_expires_at > now());

create policy club_memberships_member_read on public.club_memberships for select to authenticated
using (student_id = (select auth.jwt()->>'sub'));
create policy club_memberships_leader_read on public.club_memberships for select to authenticated
using (exists (select 1 from public.club_leadership l join public.clubs c on c.id=l.club_id
  where l.club_id=club_memberships.club_id and l.student_id=(select auth.jwt()->>'sub')
  and l.ends_at is null and c.status='active' and c.subscription_expires_at > now()));
create policy club_memberships_self_insert on public.club_memberships for insert to authenticated
with check (student_id = (select auth.jwt()->>'sub') and status='active'
  and exists (select 1 from public.clubs c where c.id=club_id and c.status='active'
    and c.subscription_expires_at > now() and c.joining_method='instant' and c.membership_fee_type='free'));
create policy club_memberships_leader_update on public.club_memberships for update to authenticated
using (exists (select 1 from public.club_leadership l join public.clubs c on c.id=l.club_id
  where l.club_id=club_memberships.club_id and l.student_id=(select auth.jwt()->>'sub')
  and l.can_manage_members and l.ends_at is null and c.status='active' and c.subscription_expires_at > now()))
with check (exists (select 1 from public.club_leadership l join public.clubs c on c.id=l.club_id
  where l.club_id=club_memberships.club_id and l.student_id=(select auth.jwt()->>'sub')
  and l.can_manage_members and l.ends_at is null and c.status='active' and c.subscription_expires_at > now()));

create policy club_applications_self_read on public.club_membership_applications for select to authenticated
using (student_id=(select auth.jwt()->>'sub'));
create policy club_applications_leader_read on public.club_membership_applications for select to authenticated
using (exists (select 1 from public.club_leadership l join public.clubs c on c.id=l.club_id
  where l.club_id=club_membership_applications.club_id and l.student_id=(select auth.jwt()->>'sub')
  and l.can_manage_members and l.ends_at is null and c.status='active' and c.subscription_expires_at > now()));
create policy club_applications_self_insert on public.club_membership_applications for insert to authenticated
with check (student_id=(select auth.jwt()->>'sub') and status='pending'
  and exists (select 1 from public.clubs c where c.id=club_id and c.status='active'
    and c.subscription_expires_at > now() and c.joining_method='approval'));
create policy club_applications_leader_update on public.club_membership_applications for update to authenticated
using (exists (select 1 from public.club_leadership l join public.clubs c on c.id=l.club_id
  where l.club_id=club_membership_applications.club_id and l.student_id=(select auth.jwt()->>'sub')
  and l.can_manage_members and l.ends_at is null and c.status='active' and c.subscription_expires_at > now()))
with check (exists (select 1 from public.club_leadership l join public.clubs c on c.id=l.club_id
  where l.club_id=club_membership_applications.club_id and l.student_id=(select auth.jwt()->>'sub')
  and l.can_manage_members and l.ends_at is null and c.status='active' and c.subscription_expires_at > now()));

create policy club_leadership_public_read on public.club_leadership for select to authenticated
using (ends_at is null);
create policy club_leadership_owner_insert on public.club_leadership for insert to authenticated
with check (exists (select 1 from public.clubs c where c.id=club_id and c.owner_id=(select auth.jwt()->>'sub')
  and c.status='active' and c.subscription_expires_at > now()));
create policy club_leadership_owner_update on public.club_leadership for update to authenticated
using (exists (select 1 from public.clubs c where c.id=club_id and c.owner_id=(select auth.jwt()->>'sub')
  and c.status='active' and c.subscription_expires_at > now()))
with check (exists (select 1 from public.clubs c where c.id=club_id and c.owner_id=(select auth.jwt()->>'sub')
  and c.status='active' and c.subscription_expires_at > now()));

create policy club_announcements_read on public.club_announcements for select to authenticated
using (exists (select 1 from public.clubs c where c.id=club_id and c.status='active'));
create policy club_announcements_insert on public.club_announcements for insert to authenticated
with check (author_id=(select auth.jwt()->>'sub') and exists (
  select 1 from public.club_leadership l join public.clubs c on c.id=l.club_id
  where l.club_id=club_announcements.club_id and l.student_id=(select auth.jwt()->>'sub') and l.can_publish
  and l.ends_at is null and c.status='active' and c.subscription_expires_at > now()));
create policy club_announcements_update on public.club_announcements for update to authenticated
using (exists (select 1 from public.club_leadership l join public.clubs c on c.id=l.club_id
  where l.club_id=club_announcements.club_id and l.student_id=(select auth.jwt()->>'sub')
  and l.can_publish and l.ends_at is null and c.status='active' and c.subscription_expires_at > now()))
with check (exists (select 1 from public.club_leadership l join public.clubs c on c.id=club_id
  where l.club_id=club_announcements.club_id and l.student_id=(select auth.jwt()->>'sub')
  and l.can_publish and l.ends_at is null and c.status='active' and c.subscription_expires_at > now()));

create policy club_events_read on public.club_events for select to authenticated
using (exists (select 1 from public.clubs c where c.id=club_id and c.status='active'));
create policy club_events_insert on public.club_events for insert to authenticated
with check (created_by=(select auth.jwt()->>'sub') and exists (
  select 1 from public.club_leadership l join public.clubs c on c.id=l.club_id
  where l.club_id=club_events.club_id and l.student_id=(select auth.jwt()->>'sub') and l.can_manage_events
  and l.ends_at is null and c.status='active' and c.subscription_expires_at > now()));
create policy club_events_update on public.club_events for update to authenticated
using (exists (select 1 from public.club_leadership l join public.clubs c on c.id=l.club_id
  where l.club_id=club_events.club_id and l.student_id=(select auth.jwt()->>'sub')
  and l.can_manage_events and l.ends_at is null and c.status='active' and c.subscription_expires_at > now()))
with check (exists (select 1 from public.club_leadership l join public.clubs c on c.id=club_id
  where l.club_id=club_events.club_id and l.student_id=(select auth.jwt()->>'sub')
  and l.can_manage_events and l.ends_at is null and c.status='active' and c.subscription_expires_at > now()));


create schema if not exists private;
create or replace function private.review_club_membership_application(p_application_id uuid,p_approved boolean)
returns jsonb language plpgsql security definer set search_path = '' as $
declare
  a public.club_membership_applications%rowtype;
  actor text := auth.jwt()->>'sub';
begin
  select * into a from public.club_membership_applications where id=p_application_id for update;
  if not found then raise exception 'Membership application not found'; end if;
  if not exists (
    select 1 from public.club_leadership l join public.clubs c on c.id=l.club_id
    where l.club_id=a.club_id and l.student_id=actor and l.can_manage_members
      and l.ends_at is null and c.status='active' and c.subscription_expires_at > now()
  ) then raise exception 'You do not have active permission to review this application'; end if;
  if a.status<>'pending' then raise exception 'This application has already been reviewed'; end if;
  update public.club_membership_applications set status=case when p_approved then 'approved' else 'rejected' end,
    reviewed_at=now(),reviewed_by=actor where id=a.id;
  if p_approved then
    insert into public.club_memberships(club_id,student_id,status)
    values(a.club_id,a.student_id,'active')
    on conflict(club_id,student_id) do update set status='active',updated_at=now();
  end if;
  return jsonb_build_object('success',true,'status',case when p_approved then 'approved' else 'rejected' end);
end;
$;
revoke all on function private.review_club_membership_application(uuid,boolean) from public,anon;
grant usage on schema private to authenticated;
grant execute on function private.review_club_membership_application(uuid,boolean) to authenticated;

create policy club_payments_owner_read on public.club_payments for select to authenticated
using (owner_id=(select auth.jwt()->>'sub'));

create or replace function public.complete_club_platform_payment(p_reference text)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare
  p public.club_payments%rowtype;
  c public.clubs%rowtype;
  expiry timestamptz;
begin
  select * into p from public.club_payments where reference=p_reference for update;
  if not found then raise exception 'Club payment not found'; end if;
  if p.status='paid' then
    select subscription_expires_at into expiry from public.clubs where id=p.club_id;
    return jsonb_build_object('success',true,'already_completed',true,'subscription_expires_at',expiry);
  end if;
  if p.status<>'pending' then raise exception 'Club payment is not pending'; end if;
  if p.payment_type='registration' then
    select * into c from public.clubs where id=p.club_id for update;
    if not found then raise exception 'Club registration record not found'; end if;
    update public.clubs set status='active', verification_status='verified',
      registration_fee_paid_at=now(), subscription_expires_at=now()+interval '30 days', updated_at=now()
    where id=p.club_id returning * into c;
  else
    update public.clubs set subscription_expires_at=greatest(coalesce(subscription_expires_at,now()),now())+interval '30 days',
      updated_at=now() where id=p.club_id and owner_id=p.owner_id returning subscription_expires_at into expiry;
    if not found then raise exception 'Club owner mismatch'; end if;
  end if;

  if p.payment_type='registration' then
    insert into public.club_leadership(club_id,student_id,role_title,can_manage_members,can_publish,can_manage_events)
    values (p.club_id,p.owner_id,'Founder / Chairperson',true,true,true)
    on conflict (club_id,student_id,role_title,starts_at) do nothing;
    insert into public.club_memberships(club_id,student_id,status)
    values (p.club_id,p.owner_id,'active')
    on conflict (club_id,student_id) do nothing;
  end if;
  update public.club_payments set status='paid',paid_at=coalesce(paid_at,now()) where id=p.id;
  if p.payment_type='registration' then expiry:=c.subscription_expires_at; end if;
  return jsonb_build_object('success',true,'club_id',p.club_id,'subscription_expires_at',expiry);
end;
$$;
revoke all on function public.complete_club_platform_payment(text) from public, anon, authenticated;
grant execute on function public.complete_club_platform_payment(text) to service_role;
