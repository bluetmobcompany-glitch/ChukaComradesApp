-- Follow-up hardening for free public/private club access.
drop policy if exists clubs_public_and_private_read on public.clubs;
create policy clubs_discover_read on public.clubs for select to authenticated using(status='active');

drop policy if exists club_applications_self_insert on public.club_membership_applications;
create policy club_applications_self_insert_free on public.club_membership_applications for insert to authenticated
with check(student_id=(select auth.jwt()->>'sub') and status='pending'
 and exists(select 1 from public.clubs c where c.id=club_id and c.status='active'
 and c.visibility='private' and c.joining_method='approval'));

drop policy if exists club_applications_leader_read on public.club_membership_applications;
create policy club_applications_leader_read_free on public.club_membership_applications for select to authenticated
using(exists(select 1 from public.club_leadership l where l.club_id=club_membership_applications.club_id
 and l.student_id=(select auth.jwt()->>'sub') and l.can_manage_members and l.ends_at is null));

drop policy if exists club_applications_leader_update on public.club_membership_applications;
create policy club_applications_leader_update_free on public.club_membership_applications for update to authenticated
using(exists(select 1 from public.club_leadership l where l.club_id=club_membership_applications.club_id
 and l.student_id=(select auth.jwt()->>'sub') and l.can_manage_members and l.ends_at is null))
with check(exists(select 1 from public.club_leadership l where l.club_id=club_membership_applications.club_id
 and l.student_id=(select auth.jwt()->>'sub') and l.can_manage_members and l.ends_at is null));

drop policy if exists club_leadership_owner_insert on public.club_leadership;
create policy club_leadership_owner_insert_free on public.club_leadership for insert to authenticated
with check(exists(select 1 from public.clubs c where c.id=club_id and c.owner_id=(select auth.jwt()->>'sub') and c.status='active'));
drop policy if exists club_leadership_owner_update on public.club_leadership;
create policy club_leadership_owner_update_free on public.club_leadership for update to authenticated
using(exists(select 1 from public.clubs c where c.id=club_id and c.owner_id=(select auth.jwt()->>'sub') and c.status='active'))
with check(exists(select 1 from public.clubs c where c.id=club_id and c.owner_id=(select auth.jwt()->>'sub') and c.status='active'));

drop policy if exists club_announcements_insert on public.club_announcements;
create policy club_announcements_insert_free on public.club_announcements for insert to authenticated
with check(author_id=(select auth.jwt()->>'sub') and exists(select 1 from public.club_leadership l
 where l.club_id=club_announcements.club_id and l.student_id=(select auth.jwt()->>'sub')
 and l.can_publish and l.ends_at is null));
drop policy if exists club_events_insert on public.club_events;
create policy club_events_insert_free on public.club_events for insert to authenticated
with check(created_by=(select auth.jwt()->>'sub') and exists(select 1 from public.club_leadership l
 where l.club_id=club_events.club_id and l.student_id=(select auth.jwt()->>'sub')
 and l.can_manage_events and l.ends_at is null));

-- Public clubs are instantly joinable; private clubs always use the approval workflow.
update public.clubs set joining_method=case when visibility='public' then 'instant' else 'approval' end;
