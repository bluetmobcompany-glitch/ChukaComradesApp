-- Keep private-club material private and reserve formal announcements for leaders.
drop policy if exists club_posts_insert on public.club_posts;
create policy club_posts_insert on public.club_posts for insert to authenticated with check (
 author_id=(select auth.jwt()->>'sub')
 and exists(select 1 from public.club_memberships m where m.club_id=club_posts.club_id
  and m.student_id=(select auth.jwt()->>'sub') and m.status='active')
 and (post_type<>'announcement' or exists(select 1 from public.club_leadership l
  where l.club_id=club_posts.club_id and l.student_id=(select auth.jwt()->>'sub')
  and l.ends_at is null and l.can_publish))
);

drop policy if exists club_announcements_read on public.club_announcements;
create policy club_announcements_read_members on public.club_announcements for select to authenticated using (
 exists(select 1 from public.clubs c where c.id=club_id and c.status='active'
  and (c.visibility='public' or exists(select 1 from public.club_memberships m
   where m.club_id=c.id and m.student_id=(select auth.jwt()->>'sub') and m.status='active'))));
drop policy if exists club_announcements_update on public.club_announcements;
create policy club_announcements_update_free on public.club_announcements for update to authenticated
using(exists(select 1 from public.club_leadership l where l.club_id=club_announcements.club_id
 and l.student_id=(select auth.jwt()->>'sub') and l.can_publish and l.ends_at is null))
with check(exists(select 1 from public.club_leadership l where l.club_id=club_announcements.club_id
 and l.student_id=(select auth.jwt()->>'sub') and l.can_publish and l.ends_at is null));

drop policy if exists club_events_read on public.club_events;
create policy club_events_read_members on public.club_events for select to authenticated using (
 exists(select 1 from public.clubs c where c.id=club_id and c.status='active'
  and (c.visibility='public' or exists(select 1 from public.club_memberships m
   where m.club_id=c.id and m.student_id=(select auth.jwt()->>'sub') and m.status='active'))));
drop policy if exists club_events_update on public.club_events;
create policy club_events_update_free on public.club_events for update to authenticated
using(exists(select 1 from public.club_leadership l where l.club_id=club_events.club_id
 and l.student_id=(select auth.jwt()->>'sub') and l.can_manage_events and l.ends_at is null))
with check(exists(select 1 from public.club_leadership l where l.club_id=club_events.club_id
 and l.student_id=(select auth.jwt()->>'sub') and l.can_manage_events and l.ends_at is null));

drop policy if exists club_event_rsvps_read on public.club_event_rsvps;
create policy club_event_rsvps_read_members on public.club_event_rsvps for select to authenticated using (
 exists(select 1 from public.club_events e join public.clubs c on c.id=e.club_id
 where e.id=event_id and c.status='active'
 and (c.visibility='public' or exists(select 1 from public.club_memberships m
  where m.club_id=c.id and m.student_id=(select auth.jwt()->>'sub') and m.status='active'))));
