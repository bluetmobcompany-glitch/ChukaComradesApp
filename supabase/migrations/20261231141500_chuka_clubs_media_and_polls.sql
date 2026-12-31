-- Private media storage and member-only voting for club polls.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('club-post-media','club-post-media',false,52428800,array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime'])
on conflict(id) do update set public=false,file_size_limit=52428800,
allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists club_post_media_upload on storage.objects;
create policy club_post_media_upload on storage.objects for insert to authenticated
with check(bucket_id='club-post-media' and (storage.foldername(name))[1]=(select auth.jwt()->>'sub')
 and exists(select 1 from public.club_memberships m where m.club_id=((storage.foldername(name))[2])::uuid
 and m.student_id=(select auth.jwt()->>'sub') and m.status='active'));
drop policy if exists club_post_media_read on storage.objects;
create policy club_post_media_read on storage.objects for select to authenticated
using(bucket_id='club-post-media' and exists(select 1 from public.clubs c
 where c.id=((storage.foldername(name))[2])::uuid and c.status='active'
 and (c.visibility='public' or exists(select 1 from public.club_memberships m
 where m.club_id=c.id and m.student_id=(select auth.jwt()->>'sub') and m.status='active'))));
drop policy if exists club_post_media_delete on storage.objects;
create policy club_post_media_delete on storage.objects for delete to authenticated
using(bucket_id='club-post-media' and (storage.foldername(name))[1]=(select auth.jwt()->>'sub'));

create table if not exists public.club_post_poll_votes (
 id uuid primary key default gen_random_uuid(),
 post_id uuid not null references public.club_posts(id) on delete cascade,
 club_id uuid not null references public.clubs(id) on delete cascade,
 student_id text not null,
 option_index integer not null check(option_index>=0),
 created_at timestamptz not null default now(),
 unique(post_id,student_id)
);
alter table public.club_post_poll_votes enable row level security;
grant select,insert,update,delete on public.club_post_poll_votes to authenticated;
create policy club_poll_votes_read on public.club_post_poll_votes for select to authenticated
using(exists(select 1 from public.club_posts p where p.id=post_id));
create policy club_poll_votes_insert on public.club_post_poll_votes for insert to authenticated
with check(student_id=(select auth.jwt()->>'sub') and exists(select 1 from public.club_memberships m
 where m.club_id=club_post_poll_votes.club_id and m.student_id=(select auth.jwt()->>'sub') and m.status='active'));
create policy club_poll_votes_update on public.club_post_poll_votes for update to authenticated
using(student_id=(select auth.jwt()->>'sub')) with check(student_id=(select auth.jwt()->>'sub'));
