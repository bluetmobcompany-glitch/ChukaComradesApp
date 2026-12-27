-- Public club logos; uploads are limited to each Firebase-authenticated user's own folder.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('club-logos','club-logos',true,2097152,array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public=true,file_size_limit=2097152,allowed_mime_types=array['image/png','image/jpeg','image/webp'];

create policy "Club owners upload own logos"
on storage.objects for insert to anon, authenticated
with check (
  bucket_id='club-logos'
  and (storage.foldername(name))[1]=(select auth.jwt()->>'sub')
  and (select auth.jwt()->>'iss')='https://securetoken.google.com/chuka-comrades-app'
  and (select auth.jwt()->>'aud')='chuka-comrades-app'
);
