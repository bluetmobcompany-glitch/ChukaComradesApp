alter table public.cpl_role_assignments
  alter column email drop not null,
  add column if not exists firebase_uid text;
alter table public.cpl_role_assignments
  add constraint cpl_role_assignments_firebase_uid_role_key unique(firebase_uid,role);

drop policy if exists cpl_role_assignments_self_read on public.cpl_role_assignments;
create policy cpl_role_assignments_self_read on public.cpl_role_assignments
for select to authenticated
using (
  (firebase_uid is not null and firebase_uid = (select auth.jwt()->>'sub')
    and (coalesce((select auth.jwt()->>'email_verified')::boolean,false)=true
      or nullif((select auth.jwt()->>'phone_number'),'') is not null))
  or
  (email is not null and lower(email)=lower((select auth.jwt()->>'email'))
    and coalesce((select auth.jwt()->>'email_verified')::boolean,false)=true)
);

create table if not exists public.cpl_leadership_invitations (
  id uuid primary key default gen_random_uuid(),
  role text not null check (role in ('treasurer','secretary')),
  invited_contact_type text not null check (invited_contact_type in ('email','phone')),
  invited_contact text not null,
  token_hash text not null unique,
  status text not null default 'pending' check (status in ('pending','accepted','revoked','expired')),
  invited_by_email text not null,
  accepted_by_email text,
  accepted_firebase_uid text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz,
  revoked_at timestamptz
);
create index if not exists cpl_leadership_invitations_owner_created_idx
  on public.cpl_leadership_invitations(invited_by_email,created_at desc);
create index if not exists cpl_leadership_invitations_status_expiry_idx
  on public.cpl_leadership_invitations(status,expires_at);
alter table public.cpl_leadership_invitations enable row level security;
revoke all on public.cpl_leadership_invitations from anon,authenticated;
grant select,insert,update,delete on public.cpl_leadership_invitations to service_role;

create or replace function public.accept_cpl_leadership_invitation(
  p_invitation_id uuid,
  p_email text,
  p_firebase_uid text
) returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
begin
  select role into v_role
  from public.cpl_leadership_invitations
  where id=p_invitation_id and status='pending' and expires_at>now()
  for update;
  if v_role is null then
    raise exception 'Invitation is invalid, expired, revoked, or already accepted.';
  end if;

  update public.cpl_leadership_invitations
  set status='accepted', accepted_by_email=p_email,
      accepted_firebase_uid=p_firebase_uid, accepted_at=now()
  where id=p_invitation_id;

  if p_email is null or length(trim(p_email))=0 then
    insert into public.cpl_role_assignments(email,role,firebase_uid,active)
    values(null,v_role,p_firebase_uid,true)
    on conflict(firebase_uid,role) do update set active=true;
  else
    insert into public.cpl_role_assignments(email,role,firebase_uid,active)
    values(lower(trim(p_email)),v_role,p_firebase_uid,true)
    on conflict(email,role) do update set firebase_uid=excluded.firebase_uid,active=true;
  end if;
  return v_role;
end;
$$;
revoke all on function public.accept_cpl_leadership_invitation(uuid,text,text) from public,anon,authenticated;
grant execute on function public.accept_cpl_leadership_invitation(uuid,text,text) to service_role;
