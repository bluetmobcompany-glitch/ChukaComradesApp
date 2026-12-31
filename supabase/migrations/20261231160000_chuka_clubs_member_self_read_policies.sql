create policy club_memberships_member_self_read on public.club_memberships for select to authenticated
using(student_id=(select auth.jwt()->>'sub'));
create policy club_applications_self_read on public.club_membership_applications for select to authenticated
using(student_id=(select auth.jwt()->>'sub'));
drop policy if exists club_leadership_public_read on public.club_leadership;
create policy club_leadership_members_read on public.club_leadership for select to authenticated
using(ends_at is null and exists(select 1 from public.clubs c where c.id=club_leadership.club_id
 and (c.visibility='public' or exists(select 1 from public.club_memberships m
  where m.club_id=c.id and m.student_id=(select auth.jwt()->>'sub') and m.status='active'))));
