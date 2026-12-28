-- CPL logo uploads, transfer windows and season-specific coach assignments.
alter table public.cpl_seasons
  add column if not exists transfer_window_opens_on date,
  add column if not exists transfer_window_closes_on date;

alter table public.cpl_competition_teams
  add column if not exists coach_email text;

alter table public.cpl_leadership_invitations
  add column if not exists team_id uuid references public.cpl_competition_teams(id) on delete cascade;

alter table public.cpl_role_assignments
  add column if not exists team_id uuid references public.cpl_competition_teams(id) on delete set null;

alter table public.cpl_leadership_invitations
  drop constraint if exists cpl_leadership_invitations_role_check;
alter table public.cpl_leadership_invitations
  add constraint cpl_leadership_invitations_role_check
  check (role in ('treasurer','secretary','coach'));

alter table public.cpl_league_profile
  add column if not exists logo_path text;

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('cpl-assets','cpl-assets',true,2097152,array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public=true,file_size_limit=2097152,allowed_mime_types=array['image/png','image/jpeg','image/webp'];

drop function if exists public.accept_cpl_leadership_invitation(uuid,text,text);
create or replace function public.accept_cpl_leadership_invitation(
  p_invitation_id uuid,p_email text,p_firebase_uid text,p_team_id uuid default null
)
returns text language plpgsql security definer set search_path=''
as $$
declare
  v_role text;
  v_invited_email text;
  v_team_email text;
  v_existing_team uuid;
begin
  select role, lower(invited_contact), team_id
    into v_role, v_invited_email, p_team_id
  from public.cpl_leadership_invitations
  where id=p_invitation_id and status='pending' and expires_at>now()
    and invited_contact_type='email' and lower(invited_contact)=lower(trim(p_email))
  for update;

  if v_role is null then
    raise exception 'Invitation is invalid, expired, revoked, or belongs to another account.';
  end if;

  if v_role='coach' then
    if p_team_id is null then raise exception 'This coach invitation is not linked to a team.'; end if;
    select lower(coach_email) into v_team_email
      from public.cpl_competition_teams where id=p_team_id for update;
    if v_team_email is null or v_team_email<>lower(trim(p_email)) then
      raise exception 'This email no longer matches the coach email assigned to this team.';
    end if;
    select team_id into v_existing_team
      from public.cpl_role_assignments
      where lower(email)=lower(trim(p_email)) and role='coach' and active=true
      limit 1;
    if v_existing_team is not null and v_existing_team<>p_team_id then
      raise exception 'This coach is already assigned to another team. Remove that assignment first.';
    end if;
  elsif p_team_id is not null then
    raise exception 'Only coach invitations can be linked to a team.';
  end if;

  update public.cpl_leadership_invitations
  set status='accepted', accepted_by_email=lower(trim(p_email)),
      accepted_firebase_uid=p_firebase_uid, accepted_at=now()
  where id=p_invitation_id;

  insert into public.cpl_role_assignments(email,role,firebase_uid,active,team_id)
  values(lower(trim(p_email)),v_role,p_firebase_uid,true,p_team_id)
  on conflict(email,role) do update
    set firebase_uid=excluded.firebase_uid,active=true,team_id=excluded.team_id;
  return v_role;
end;
$$;
revoke all on function public.accept_cpl_leadership_invitation(uuid,text,text,uuid) from public,anon,authenticated;
grant execute on function public.accept_cpl_leadership_invitation(uuid,text,text,uuid) to service_role;
