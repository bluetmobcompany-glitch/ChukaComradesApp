-- Public profile images with Firebase ID-token ownership checks.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('cpl-profile-images','cpl-profile-images',true,2097152,array['image/png','image/jpeg','image/webp'])
on conflict (id) do update
set public=true,file_size_limit=2097152,allowed_mime_types=array['image/png','image/jpeg','image/webp'];

create policy "CPL users upload own profile images"
on storage.objects for insert to anon, authenticated
with check (
  bucket_id='cpl-profile-images'
  and (storage.foldername(name))[1]=(select auth.jwt()->>'sub')
  and (select auth.jwt()->>'iss')='https://securetoken.google.com/chuka-comrades-app'
  and (select auth.jwt()->>'aud')='chuka-comrades-app'
);

create policy "CPL users update own profile images"
on storage.objects for update to anon, authenticated
using (
  bucket_id='cpl-profile-images'
  and (storage.foldername(name))[1]=(select auth.jwt()->>'sub')
  and (select auth.jwt()->>'iss')='https://securetoken.google.com/chuka-comrades-app'
  and (select auth.jwt()->>'aud')='chuka-comrades-app'
)
with check (
  bucket_id='cpl-profile-images'
  and (storage.foldername(name))[1]=(select auth.jwt()->>'sub')
  and (select auth.jwt()->>'iss')='https://securetoken.google.com/chuka-comrades-app'
  and (select auth.jwt()->>'aud')='chuka-comrades-app'
);

create policy "CPL users read own profile images for replacement"
on storage.objects for select to anon, authenticated
using (
  bucket_id='cpl-profile-images'
  and (storage.foldername(name))[1]=(select auth.jwt()->>'sub')
  and (select auth.jwt()->>'iss')='https://securetoken.google.com/chuka-comrades-app'
  and (select auth.jwt()->>'aud')='chuka-comrades-app'
);
