drop policy if exists club_memberships_founder_insert on public.club_memberships;
create policy club_memberships_founder_insert on public.club_memberships for insert to authenticated
with check(student_id=(select auth.jwt()->>'sub') and status='active'
 and exists(select 1 from public.clubs c where c.id=club_memberships.club_id
 and c.owner_id=(select auth.jwt()->>'sub') and c.status='active'));
