-- CPL League Settings: profile, seasons, teams and Chairman ownership transfers.
create table if not exists public.cpl_league_profile (
  id uuid primary key default gen_random_uuid(),
  league_name text not null default 'Chuka Premier League',
  short_name text not null default 'CPL',
  description text not null default '',
  home_venue text not null default 'Chuka University',
  county text not null default 'Tharaka-Nithi',
  contact_email text,
  contact_phone text,
  logo_url text,
  updated_by_email text,
  updated_at timestamptz not null default now()
);
insert into public.cpl_league_profile (league_name,short_name)
select 'Chuka Premier League','CPL'
where not exists(select 1 from public.cpl_league_profile);

create table if not exists public.cpl_seasons (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  starts_on date,
  ends_on date,
  registration_opens_on date,
  registration_closes_on date,
  status text not null default 'draft' check(status in ('draft','upcoming','active','completed')),
  is_current boolean not null default false,
  created_by_email text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check(starts_on is null or ends_on is null or ends_on>=starts_on),
  check(registration_opens_on is null or registration_closes_on is null or registration_closes_on>=registration_opens_on)
);
create unique index if not exists cpl_one_current_season_idx on public.cpl_seasons(is_current) where is_current=true;

create table if not exists public.cpl_competition_teams (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.cpl_seasons(id) on delete restrict,
  name text not null,
  acronym text,
  division text not null check(division in ('A','B')),
  home_ground text,
  contact_name text,
  contact_phone text,
  status text not null default 'pending' check(status in ('pending','active','suspended','withdrawn')),
  created_by_email text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(season_id,name)
);
create index if not exists cpl_teams_season_division_idx on public.cpl_competition_teams(season_id,division,status);

create table if not exists public.cpl_chairman_transfers (
  id uuid primary key default gen_random_uuid(),
  invited_email text not null,
  token_hash text not null unique,
  status text not null default 'pending' check(status in ('pending','accepted','revoked','expired')),
  created_by_email text not null,
  accepted_by_email text,
  accepted_firebase_uid text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now()+interval '7 days'),
  accepted_at timestamptz,
  revoked_at timestamptz
);
alter table public.cpl_league_profile enable row level security;
alter table public.cpl_seasons enable row level security;
alter table public.cpl_competition_teams enable row level security;
alter table public.cpl_chairman_transfers enable row level security;
revoke all on public.cpl_league_profile,public.cpl_seasons,public.cpl_competition_teams,public.cpl_chairman_transfers from anon,authenticated;
grant select,insert,update,delete on public.cpl_league_profile,public.cpl_seasons,public.cpl_competition_teams to service_role;
grant select,insert,update,delete on public.cpl_chairman_transfers to service_role;

create or replace function public.accept_cpl_chairman_transfer(p_transfer_id uuid,p_email text,p_firebase_uid text)
returns boolean language plpgsql security definer set search_path=''
as $$
declare v_email text;
begin
  select invited_email into v_email from public.cpl_chairman_transfers
  where id=p_transfer_id and status='pending' and expires_at>now()
  for update;
  if v_email is null or lower(v_email)<>lower(trim(p_email)) then
    raise exception 'Transfer invitation is invalid, expired, revoked, or belongs to another account.';
  end if;
  update public.cpl_role_assignments set active=false where role='chairman' and active=true;
  insert into public.cpl_role_assignments(email,role,firebase_uid,active)
  values(lower(trim(p_email)),'chairman',p_firebase_uid,true)
  on conflict(email,role) do update set firebase_uid=excluded.firebase_uid,active=true;
  update public.cpl_chairman_transfers set status='accepted',accepted_by_email=lower(trim(p_email)),
    accepted_firebase_uid=p_firebase_uid,accepted_at=now() where id=p_transfer_id;
  return true;
end;
$$;
revoke all on function public.accept_cpl_chairman_transfer(uuid,text,text) from public,anon,authenticated;
grant execute on function public.accept_cpl_chairman_transfer(uuid,text,text) to service_role;
