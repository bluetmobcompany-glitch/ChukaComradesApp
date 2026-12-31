-- Break the clubs -> club_memberships -> club_leadership -> clubs RLS cycle.
-- The membership predicate runs in a narrowly scoped private-schema helper.
create schema if not exists app_private;
revoke all on schema app_private from public;
grant usage on schema app_private to authenticated;

create or replace function app_private.is_active_club_member(p_club_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.club_memberships m
    where m.club_id = p_club_id
      and m.student_id = (select auth.jwt() ->> 'sub')
      and m.status = 'active'
  );
$$;

revoke all on function app_private.is_active_club_member(uuid) from public, anon;
grant execute on function app_private.is_active_club_member(uuid) to authenticated;

drop policy if exists clubs_discover_read on public.clubs;
create policy clubs_discover_read
on public.clubs
for select
to authenticated
using (
  status = 'active'
  and (
    visibility = 'public'
    or owner_id = (select auth.jwt() ->> 'sub')
    or app_private.is_active_club_member(id)
  )
);
