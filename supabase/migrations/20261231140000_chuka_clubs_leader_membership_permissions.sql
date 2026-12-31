drop policy if exists club_memberships_leader_insert_free on public.club_memberships;
create policy club_memberships_leader_insert_free on public.club_memberships for insert to authenticated
with check(exists(select 1 from public.club_leadership l where l.club_id=club_memberships.club_id
 and l.student_id=(select auth.jwt()->>'sub') and l.ends_at is null and l.can_manage_members));
