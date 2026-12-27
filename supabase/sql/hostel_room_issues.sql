-- Chuka House Connect: student room issue reporting and landlord maintenance workflow.
-- Apply through Supabase migrations; all records are accessed through ownership-checking RPCs.

create table if not exists public.hostel_room_issues (
  id uuid primary key,
  resident_link_id uuid not null references public.hostel_resident_links(id) on delete cascade,
  student_id text not null references public.student_profiles(id) on delete cascade,
  landlord_id text not null,
  hostel_id uuid not null references public.landlord_hostels(id) on delete cascade,
  room_id uuid not null references public.hostel_rooms(id) on delete cascade,
  category text not null check (category in ('plumbing','electricity','security','furniture','cleanliness','pest_control','other')),
  title text not null check (char_length(title) between 4 and 120),
  description text not null check (char_length(description) between 8 and 2000),
  photo_paths text[] not null default '{}',
  status text not null default 'open' check (status in ('open','in_progress','resolved','closed')),
  landlord_response text,
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists hostel_room_issues_student_room_idx on public.hostel_room_issues(student_id,room_id,created_at desc);
create index if not exists hostel_room_issues_landlord_status_idx on public.hostel_room_issues(landlord_id,status,created_at desc);
alter table public.hostel_room_issues enable row level security;
revoke all on public.hostel_room_issues from anon,authenticated;

create or replace function public.student_list_room_issues(p_room_id uuid)
returns table(issue_id uuid,room_id uuid,category text,title text,description text,photo_paths text[],status text,landlord_response text,created_at timestamptz,updated_at timestamptz)
language plpgsql stable security definer set search_path=pg_catalog,public
as $$
declare caller text:=auth.jwt()->>'sub';
begin
 if auth.jwt()->>'iss'<>'https://securetoken.google.com/chuka-comrades-app' or auth.jwt()->>'aud'<>'chuka-comrades-app'
 or not exists(select 1 from public.student_profiles where id=caller) then raise exception 'Student sign-in required'; end if;
 if not exists(select 1 from public.hostel_resident_links where student_id=caller and room_id=p_room_id and status='active') then raise exception 'An active room link is required'; end if;
 return query select i.id,i.room_id,i.category,i.title,i.description,i.photo_paths,i.status,i.landlord_response,i.created_at,i.updated_at
 from public.hostel_room_issues i where i.student_id=caller and i.room_id=p_room_id order by i.created_at desc;
end $$;

create or replace function public.student_create_room_issue(p_issue_id uuid,p_room_id uuid,p_category text,p_title text,p_description text,p_photo_paths text[] default '{}')
returns uuid language plpgsql security definer set search_path=pg_catalog,public
as $$
declare caller text:=auth.jwt()->>'sub'; resident public.hostel_resident_links%rowtype; v_id uuid:=coalesce(p_issue_id,gen_random_uuid());
begin
 if auth.jwt()->>'iss'<>'https://securetoken.google.com/chuka-comrades-app' or auth.jwt()->>'aud'<>'chuka-comrades-app'
 or not exists(select 1 from public.student_profiles where id=caller) then raise exception 'Student sign-in required'; end if;
 select * into resident from public.hostel_resident_links where student_id=caller and room_id=p_room_id and status='active' order by created_at desc limit 1;
 if not found then raise exception 'An active room link is required'; end if;
 if p_category not in ('plumbing','electricity','security','furniture','cleanliness','pest_control','other')
 or char_length(trim(coalesce(p_title,''))) not between 4 and 120 or char_length(trim(coalesce(p_description,''))) not between 8 and 2000
 or coalesce(array_length(p_photo_paths,1),0)>3 then raise exception 'Check the issue category, title, description and maximum of three photos'; end if;
 if exists(select 1 from unnest(coalesce(p_photo_paths,'{}')) as path where path !~ ('^'||caller||'/'||p_room_id::text||'/'||v_id::text||'/')) then raise exception 'An issue photo path is invalid'; end if;
 insert into public.hostel_room_issues(id,resident_link_id,student_id,landlord_id,hostel_id,room_id,category,title,description,photo_paths)
 values(v_id,resident.id,caller,resident.landlord_id,resident.hostel_id,resident.room_id,p_category,trim(p_title),trim(p_description),coalesce(p_photo_paths,'{}'));
 return v_id;
end $$;

create or replace function public.landlord_list_room_issues()
returns table(issue_id uuid,student_id text,student_name text,registration_number text,hostel_id uuid,hostel_name text,room_id uuid,room_number text,category text,title text,description text,photo_paths text[],status text,landlord_response text,created_at timestamptz,updated_at timestamptz)
language plpgsql stable security definer set search_path=pg_catalog,public
as $$
declare caller text:=auth.jwt()->>'sub';
begin
 if auth.jwt()->>'iss'<>'https://securetoken.google.com/chuka-comrades-app' or auth.jwt()->>'aud'<>'chuka-comrades-app'
 or not exists(select 1 from public.landlord_profiles where id=caller and status='approved') then raise exception 'Approved landlord sign-in required'; end if;
 return query select i.id,i.student_id,s.full_name,s.registration_number,i.hostel_id,h.name,i.room_id,r.room_number,i.category,i.title,i.description,i.photo_paths,i.status,i.landlord_response,i.created_at,i.updated_at
 from public.hostel_room_issues i join public.student_profiles s on s.id=i.student_id join public.landlord_hostels h on h.id=i.hostel_id join public.hostel_rooms r on r.id=i.room_id
 where i.landlord_id=caller and h.landlord_id=caller
 order by case i.status when 'open' then 0 when 'in_progress' then 1 else 2 end,i.created_at desc;
end $$;

create or replace function public.landlord_update_room_issue(p_issue_id uuid,p_status text,p_response text default null)
returns void language plpgsql security definer set search_path=pg_catalog,public
as $$
declare caller text:=auth.jwt()->>'sub';
begin
 if auth.jwt()->>'iss'<>'https://securetoken.google.com/chuka-comrades-app' or auth.jwt()->>'aud'<>'chuka-comrades-app'
 or not exists(select 1 from public.landlord_profiles where id=caller and status='approved') then raise exception 'Approved landlord sign-in required'; end if;
 if p_status not in ('open','in_progress','resolved','closed') or char_length(coalesce(p_response,''))>2000 then raise exception 'Select a valid status and response'; end if;
 update public.hostel_room_issues i set status=p_status,landlord_response=nullif(trim(coalesce(p_response,'')),''),responded_at=case when nullif(trim(coalesce(p_response,'')),'') is not null then now() else i.responded_at end,updated_at=now()
 where i.id=p_issue_id and i.landlord_id=caller and exists(select 1 from public.landlord_hostels h where h.id=i.hostel_id and h.landlord_id=caller);
 if not found then raise exception 'Issue not found or it does not belong to your hostel'; end if;
end $$;

revoke all on function public.student_list_room_issues(uuid) from public,anon;
revoke all on function public.student_create_room_issue(uuid,uuid,text,text,text,text[]) from public,anon;
revoke all on function public.landlord_list_room_issues() from public,anon;
revoke all on function public.landlord_update_room_issue(uuid,text,text) from public,anon;
grant execute on function public.student_list_room_issues(uuid) to anon, authenticated;
grant execute on function public.student_create_room_issue(uuid,uuid,text,text,text,text[]) to anon, authenticated;
grant execute on function public.landlord_list_room_issues() to anon, authenticated;
grant execute on function public.landlord_update_room_issue(uuid,text,text) to anon, authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('hostel-room-issues','hostel-room-issues',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=false,file_size_limit=5242880,allowed_mime_types=array['image/jpeg','image/png','image/webp'];

drop policy if exists "Room issue photos student upload" on storage.objects;
create policy "Room issue photos student upload" on storage.objects for insert to authenticated
with check(bucket_id='hostel-room-issues' and (storage.foldername(name))[1]=(select auth.jwt()->>'sub')
and exists(select 1 from public.hostel_resident_links l where l.student_id=(storage.foldername(name))[1] and l.room_id::text=(storage.foldername(name))[2] and l.status='active'));

drop policy if exists "Room issue photos resident and landlord read" on storage.objects;
create policy "Room issue photos resident and landlord read" on storage.objects for select to authenticated
using(bucket_id='hostel-room-issues' and (
 (storage.foldername(name))[1]=(select auth.jwt()->>'sub')
 or exists(select 1 from public.hostel_resident_links l join public.landlord_hostels h on h.id=l.hostel_id
 where l.student_id=(storage.foldername(name))[1] and l.room_id::text=(storage.foldername(name))[2] and h.landlord_id=(select auth.jwt()->>'sub') and l.status='active')
));

drop policy if exists "Room issue photos student cleanup" on storage.objects;
create policy "Room issue photos student cleanup" on storage.objects for delete to authenticated
using(bucket_id='hostel-room-issues' and (storage.foldername(name))[1]=(select auth.jwt()->>'sub')
and exists(select 1 from public.hostel_resident_links l where l.student_id=(storage.foldername(name))[1] and l.room_id::text=(storage.foldername(name))[2] and l.status='active'));
