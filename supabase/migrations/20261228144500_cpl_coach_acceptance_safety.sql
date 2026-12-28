create or replace function public.accept_cpl_leadership_invitation(p_invitation_id uuid,p_email text,p_firebase_uid text,p_team_id uuid default null)
returns text language plpgsql security definer set search_path='' as $$
declare v_role text; v_invitation_team_id uuid; v_team_email text; v_existing_team uuid;
begin
  select role,team_id into v_role,v_invitation_team_id
  from public.cpl_leadership_invitations
  where id=p_invitation_id and status='pending' and expires_at>now()
    and invited_contact_type='email' and lower(invited_contact)=lower(trim(p_email))
  for update;
  if v_role is null then raise exception 'Invitation is invalid, expired, revoked, or belongs to another account.'; end if;
  if v_role='coach' then
    if v_invitation_team_id is null then raise exception 'This coach invitation is not linked to a team.'; end if;
    select lower(coach_email) into v_team_email from public.cpl_competition_teams where id=v_invitation_team_id for update;
    if v_team_email is null or v_team_email<>lower(trim(p_email)) then raise exception 'This email no longer matches the coach email assigned to this team.'; end if;
    select team_id into v_existing_team from public.cpl_role_assignments where lower(email)=lower(trim(p_email)) and role='coach' and active=true limit 1;
    if v_existing_team is not null and v_existing_team<>v_invitation_team_id then raise exception 'This coach is already assigned to another team. Remove that assignment first.'; end if;
  elsif v_invitation_team_id is not null then raise exception 'Only coach invitations can be linked to a team.'; end if;
  update public.cpl_leadership_invitations set status='accepted',accepted_by_email=lower(trim(p_email)),accepted_firebase_uid=p_firebase_uid,accepted_at=now() where id=p_invitation_id;
  insert into public.cpl_role_assignments(email,role,firebase_uid,active,team_id) values(lower(trim(p_email)),v_role,p_firebase_uid,true,v_invitation_team_id)
  on conflict(email,role) do update set firebase_uid=excluded.firebase_uid,active=true,team_id=excluded.team_id;
  return v_role;
end; $$;
revoke all on function public.accept_cpl_leadership_invitation(uuid,text,text,uuid) from public,anon,authenticated;
grant execute on function public.accept_cpl_leadership_invitation(uuid,text,text,uuid) to service_role;