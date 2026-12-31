-- Private direct-message media must never use the public post-media bucket.
alter table public.chuka_vibe_messages
  add column if not exists media_path text not null default '';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chuka-vibe-private', 'chuka-vibe-private', false, 104857600,
  array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime'])
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists chuka_vibe_private_media_read_participants on storage.objects;
create policy chuka_vibe_private_media_read_participants on storage.objects
  for select to authenticated
  using (
    bucket_id = 'chuka-vibe-private'
    and exists (
      select 1 from public.chuka_vibe_conversations c
      where c.id::text = (storage.foldername(name))[1]
        and (select auth.jwt() ->> 'sub') in (c.user_a_id, c.user_b_id)
    )
  );

drop policy if exists chuka_vibe_private_media_insert_sender on storage.objects;
create policy chuka_vibe_private_media_insert_sender on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'chuka-vibe-private'
    and (storage.foldername(name))[2] = (select auth.jwt() ->> 'sub')
    and exists (
      select 1 from public.chuka_vibe_conversations c
      where c.id::text = (storage.foldername(name))[1]
        and (select auth.jwt() ->> 'sub') in (c.user_a_id, c.user_b_id)
    )
  );

drop policy if exists chuka_vibe_private_media_delete_sender on storage.objects;
create policy chuka_vibe_private_media_delete_sender on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'chuka-vibe-private'
    and (storage.foldername(name))[2] = (select auth.jwt() ->> 'sub')
  );
