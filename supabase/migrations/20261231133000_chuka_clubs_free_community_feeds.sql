-- Chuka Clubs & Societies: free creation, public/private visibility and member discussion feeds.
-- Upgrade the already deployed legacy Clubs schema without dropping existing club data.
alter table public.clubs add column if not exists owner_id text;
update public.clubs set owner_id=owner_user_id where owner_id is null;
alter table public.clubs alter column owner_id set not null;
alter table public.clubs add column if not exists acronym text not null default '';
alter table public.clubs add column if not exists purpose text not null default '';
update public.clubs set purpose=objectives where purpose='' and objectives is not null;
alter table public.clubs add column if not exists campus_location text not null default 'Chuka University';
alter table public.clubs add column if not exists contact_whatsapp text;
update public.clubs set contact_whatsapp=contact_phone where contact_whatsapp is null;
alter table public.clubs add column if not exists joining_method text not null default 'instant';
alter table public.clubs add column if not exists membership_fee_type text not null default 'free';
alter table public.clubs add column if not exists status text not null default 'active';
alter table public.clubs add column if not exists verification_status text not null default 'pending';
alter table public.clubs add column if not exists registration_fee_paid_at timestamptz;
alter table public.clubs add column if not exists subscription_expires_at timestamptz;
alter table public.clubs add column if not exists visibility text not null default 'public';
alter table public.clubs add column if not exists cover_url text;
alter table public.clubs add column if not exists updated_at timestamptz not null default now();
update public.clubs set membership_fee_kes=0, membership_fee_type='free',
  visibility=case when is_public then 'public' else 'private' end,
  joining_method=case when is_public then 'instant' else 'approval' end,
  status='active', subscription_expires_at=null;

alter table public.club_leadership add column if not exists student_id text;
alter table public.club_leadership add column if not exists role_title text;
alter table public.club_leadership add column if not exists can_manage_members boolean not null default false;
alter table public.club_leadership add column if not exists can_publish boolean not null default false;
alter table public.club_leadership add column if not exists can_manage_events boolean not null default false;
alter table public.club_leadership add column if not exists starts_at timestamptz not null default now();
alter table public.club_leadership add column if not exists ends_at timestamptz;
update public.club_leadership set student_id=user_id,role_title=position_title,
  can_manage_members=coalesce((permissions->>'manage_members')::boolean,false),
  can_publish=coalesce((permissions->>'publish')::boolean,false),
  can_manage_events=coalesce((permissions->>'manage_events')::boolean,false),
  ends_at=case when active then null else now() end
where student_id is null or role_title is null;
create unique index if not exists club_leadership_student_role_start_uidx
on public.club_leadership(club_id,student_id,role_title,starts_at);

create table if not exists public.club_memberships (
 id uuid primary key default gen_random_uuid(), club_id uuid not null references public.clubs(id) on delete cascade,
 student_id text not null, status text not null default 'active' check(status in ('pending','active','expired','suspended','removed','left')),
 joined_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(club_id,student_id));
create index if not exists club_memberships_student_idx on public.club_memberships(student_id,status);
create index if not exists club_memberships_club_idx on public.club_memberships(club_id,status);
create table if not exists public.club_membership_applications (
 id uuid primary key default gen_random_uuid(), club_id uuid not null references public.clubs(id) on delete cascade,
 student_id text not null, message text not null default '', status text not null default 'pending'
 check(status in ('pending','approved','rejected','withdrawn')), created_at timestamptz not null default now(),
 reviewed_at timestamptz, reviewed_by text, unique(club_id,student_id));
create index if not exists club_applications_club_idx on public.club_membership_applications(club_id,status,created_at desc);
create table if not exists public.club_announcements (
 id uuid primary key default gen_random_uuid(), club_id uuid not null references public.clubs(id) on delete cascade,
 author_id text not null, title text not null, body text not null, pinned boolean not null default false,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table if not exists public.club_events (
 id uuid primary key default gen_random_uuid(), club_id uuid not null references public.clubs(id) on delete cascade,
 created_by text not null, title text not null, description text not null default '', venue text not null default '',
 starts_at timestamptz not null, ends_at timestamptz, status text not null default 'published'
 check(status in ('draft','published','cancelled','completed')), created_at timestamptz not null default now(),
 updated_at timestamptz not null default now());
create table if not exists public.club_payments (
 id uuid primary key default gen_random_uuid(), club_id uuid references public.clubs(id) on delete set null,
 owner_id text not null, payment_type text not null check(payment_type in ('registration','renewal')),
 reference text not null unique, amount_subunits integer not null, currency text not null default 'KES',
 status text not null default 'pending', authorization_url text, access_code text, paystack_transaction_id bigint,
 club_payload jsonb, paid_at timestamptz, created_at timestamptz not null default now());

alter table public.clubs
  add column if not exists visibility text not null default 'public'
    check (visibility in ('public','private')),
  add column if not exists cover_url text;

-- All clubs are free. Keep legacy payment records for audit, but remove paid access gates.
alter table public.clubs drop constraint if exists clubs_paid_fee_check;
alter table public.clubs drop constraint if exists clubs_membership_fee_check;
alter table public.clubs add constraint clubs_free_membership_check check(membership_fee_kes=0 and membership_fee_type='free');
alter table public.clubs alter column membership_fee_type set default 'free';
alter table public.clubs alter column membership_fee_kes set default 0;
update public.clubs set membership_fee_type='free', membership_fee_kes=0,
  status='active', subscription_expires_at=null
where status='active';

drop policy if exists clubs_owner_insert on public.clubs;
create policy clubs_owner_insert on public.clubs for insert to authenticated
with check (owner_id=(select auth.jwt()->>'sub') and status='active'
  and membership_fee_type='free' and membership_fee_kes=0);
drop policy if exists clubs_owner_update_active on public.clubs;
create policy clubs_owner_update_free on public.clubs for update to authenticated
using (owner_id=(select auth.jwt()->>'sub') and status='active')
with check (owner_id=(select auth.jwt()->>'sub') and status='active'
  and membership_fee_type='free' and membership_fee_kes=0);

-- Founder receives a membership and full leadership permissions automatically.
create or replace function public.club_create_founder_membership()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.club_memberships(club_id,student_id,status)
  values(new.id,new.owner_id,'active') on conflict(club_id,student_id) do nothing;
  insert into public.club_leadership(club_id,user_id,position_title,permissions,active,appointed_by,student_id,role_title,can_manage_members,can_publish,can_manage_events)
  values(new.id,new.owner_id,'Founder / Chairperson','{"manage_members":true,"publish":true,"manage_events":true}'::jsonb,true,new.owner_id,new.owner_id,'Founder / Chairperson',true,true,true)
  on conflict(club_id,student_id,role_title,starts_at) do nothing;
  return new;
end;
$$;
revoke all on function public.club_create_founder_membership() from public, anon, authenticated;
drop trigger if exists clubs_create_founder_membership on public.clubs;
create trigger clubs_create_founder_membership after insert on public.clubs
for each row execute function public.club_create_founder_membership();

-- Existing public clubs remain discoverable; private club details/feed are member-only.
drop policy if exists clubs_public_read on public.clubs;
drop policy if exists clubs_owner_read on public.clubs;
drop policy if exists clubs_owner_insert on public.clubs;
drop policy if exists clubs_owner_update on public.clubs;
drop policy if exists clubs_owner_delete on public.clubs;
create policy clubs_public_and_private_read on public.clubs for select to authenticated
using (status='active' and (visibility='public' or owner_id=(select auth.jwt()->>'sub')
  or exists(select 1 from public.club_memberships m where m.club_id=clubs.id
    and m.student_id=(select auth.jwt()->>'sub') and m.status='active')));

drop policy if exists club_memberships_self_insert on public.club_memberships;
create policy club_memberships_self_insert_free on public.club_memberships for insert to authenticated
with check (student_id=(select auth.jwt()->>'sub') and status='active'
  and exists(select 1 from public.clubs c where c.id=club_id and c.status='active'
    and c.membership_fee_type='free' and c.membership_fee_kes=0 and c.joining_method='instant'
    and (c.visibility='public' or c.owner_id=(select auth.jwt()->>'sub'))));

create table if not exists public.club_posts (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs(id) on delete cascade,
  author_id text not null,
  post_type text not null default 'post' check(post_type in ('post','question','poll','announcement')),
  body text not null check(char_length(body) between 1 and 5000),
  media_url text,
  media_type text check(media_type in ('image','video')),
  poll_options jsonb not null default '[]'::jsonb,
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists club_posts_feed_idx on public.club_posts(club_id,created_at desc);
create table if not exists public.club_post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.club_posts(id) on delete cascade,
  club_id uuid not null references public.clubs(id) on delete cascade,
  author_id text not null,
  body text not null check(char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists club_post_comments_feed_idx on public.club_post_comments(post_id,created_at);
create table if not exists public.club_post_reactions (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.club_posts(id) on delete cascade,
  club_id uuid not null references public.clubs(id) on delete cascade,
  student_id text not null,
  reaction text not null default 'like' check(reaction in ('like','love','support','insightful')),
  created_at timestamptz not null default now(),
  unique(post_id,student_id)
);
create table if not exists public.club_event_rsvps (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.club_events(id) on delete cascade,
  student_id text not null,
  status text not null default 'going' check(status in ('going','interested','cancelled')),
  created_at timestamptz not null default now(),
  unique(event_id,student_id)
);

alter table public.club_posts enable row level security;
alter table public.club_post_comments enable row level security;
alter table public.club_post_reactions enable row level security;
alter table public.club_event_rsvps enable row level security;
grant select,insert,update,delete on public.club_posts,public.club_post_comments,public.club_post_reactions,public.club_event_rsvps to authenticated;

create policy club_posts_read on public.club_posts for select to authenticated using (
 exists(select 1 from public.clubs c where c.id=club_id and c.status='active'
  and (c.visibility='public' or exists(select 1 from public.club_memberships m
   where m.club_id=c.id and m.student_id=(select auth.jwt()->>'sub') and m.status='active')
   or c.owner_id=(select auth.jwt()->>'sub'))));
create policy club_posts_insert on public.club_posts for insert to authenticated with check (
 author_id=(select auth.jwt()->>'sub') and exists(select 1 from public.club_memberships m
 where m.club_id=club_posts.club_id and m.student_id=(select auth.jwt()->>'sub') and m.status='active'));
create policy club_posts_update on public.club_posts for update to authenticated using (
 author_id=(select auth.jwt()->>'sub') or exists(select 1 from public.club_leadership l
 where l.club_id=club_posts.club_id and l.student_id=(select auth.jwt()->>'sub')
 and l.ends_at is null and l.can_publish));
create policy club_posts_delete on public.club_posts for delete to authenticated using (
 author_id=(select auth.jwt()->>'sub') or exists(select 1 from public.club_leadership l
 where l.club_id=club_posts.club_id and l.student_id=(select auth.jwt()->>'sub')
 and l.ends_at is null and l.can_publish));

create policy club_comments_read on public.club_post_comments for select to authenticated using (
 exists(select 1 from public.club_posts p where p.id=post_id));
create policy club_comments_insert on public.club_post_comments for insert to authenticated with check (
 author_id=(select auth.jwt()->>'sub') and exists(select 1 from public.club_memberships m
 where m.club_id=club_post_comments.club_id and m.student_id=(select auth.jwt()->>'sub') and m.status='active'));
create policy club_comments_delete on public.club_post_comments for delete to authenticated using (
 author_id=(select auth.jwt()->>'sub') or exists(select 1 from public.club_leadership l
 where l.club_id=club_post_comments.club_id and l.student_id=(select auth.jwt()->>'sub')
 and l.ends_at is null and l.can_publish));

create policy club_reactions_read on public.club_post_reactions for select to authenticated using (
 exists(select 1 from public.club_posts p where p.id=post_id));
create policy club_reactions_insert on public.club_post_reactions for insert to authenticated with check (
 student_id=(select auth.jwt()->>'sub') and exists(select 1 from public.club_memberships m
 where m.club_id=club_post_reactions.club_id and m.student_id=(select auth.jwt()->>'sub') and m.status='active'));
create policy club_reactions_delete on public.club_post_reactions for delete to authenticated using (
 student_id=(select auth.jwt()->>'sub'));

create policy club_event_rsvps_read on public.club_event_rsvps for select to authenticated using (
 exists(select 1 from public.club_events e where e.id=event_id));
create policy club_event_rsvps_self_insert on public.club_event_rsvps for insert to authenticated with check (
 student_id=(select auth.jwt()->>'sub') and exists(select 1 from public.club_memberships m
 join public.club_events e on e.club_id=m.club_id where e.id=event_id
 and m.student_id=(select auth.jwt()->>'sub') and m.status='active'));
create policy club_event_rsvps_self_update on public.club_event_rsvps for update to authenticated using (
 student_id=(select auth.jwt()->>'sub')) with check(student_id=(select auth.jwt()->>'sub'));

-- Remove expiry checks from club member and leader permissions; clubs are not subscriptions.
drop policy if exists club_memberships_leader_read on public.club_memberships;
create policy club_memberships_leader_read_free on public.club_memberships for select to authenticated using (
 exists(select 1 from public.club_leadership l where l.club_id=club_memberships.club_id
 and l.student_id=(select auth.jwt()->>'sub') and l.ends_at is null));
drop policy if exists club_memberships_leader_update on public.club_memberships;
create policy club_memberships_leader_update_free on public.club_memberships for update to authenticated
using(exists(select 1 from public.club_leadership l where l.club_id=club_memberships.club_id
 and l.student_id=(select auth.jwt()->>'sub') and l.ends_at is null and l.can_manage_members))
with check(exists(select 1 from public.club_leadership l where l.club_id=club_memberships.club_id
 and l.student_id=(select auth.jwt()->>'sub') and l.ends_at is null and l.can_manage_members));
