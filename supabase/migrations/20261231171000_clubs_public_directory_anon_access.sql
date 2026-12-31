-- Allow visitors to browse public clubs without a Supabase-authenticated session.
-- RLS remains enabled; anonymous users can only see active public club records.
grant usage on schema public to anon, authenticated;
grant select on table public.clubs to anon;

drop policy if exists clubs_public_anon_read on public.clubs;
create policy clubs_public_anon_read on public.clubs
for select to anon
using (status='active' and visibility='public');

-- Authenticated users can additionally see private clubs only when they own
-- the club or hold an active membership.
drop policy if exists clubs_discover_read on public.clubs;
create policy clubs_discover_read on public.clubs
for select to authenticated
using (
  status='active'
  and (
    visibility='public'
    or owner_id=(select auth.jwt()->>'sub')
    or exists (
      select 1 from public.club_memberships m
      where m.club_id=clubs.id
        and m.student_id=(select auth.jwt()->>'sub')
        and m.status='active'
    )
  )
);
