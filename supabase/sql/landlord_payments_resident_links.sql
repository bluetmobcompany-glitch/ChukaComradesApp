-- Chuka House Connect: landlord payment instructions, room listing fees and resident links.
create table if not exists public.landlord_payment_details (
 landlord_id text primary key references public.landlord_profiles(id) on delete cascade,
 mpesa_send_money_phone text, mpesa_till_number text, mpesa_paybill_number text,
 mpesa_account_number text, mpesa_account_name text, bank_name text,
 bank_account_name text, bank_account_number text,
 enabled_methods text[] not null default '{}',
 mpesa_method text not null default 'send_money' check(mpesa_method in ('send_money','till','paybill')),
 updated_at timestamptz not null default now(),
 constraint landlord_payment_method_values check(enabled_methods <@ array['mpesa','bank']::text[])
);
alter table public.landlord_payment_details enable row level security;
create policy "Landlords manage own payment details" on public.landlord_payment_details
for all to anon,authenticated
using(landlord_id=auth.jwt()->>'sub' and auth.jwt()->>'iss'='https://securetoken.google.com/chuka-comrades-app' and auth.jwt()->>'aud'='chuka-comrades-app')
with check(landlord_id=auth.jwt()->>'sub' and auth.jwt()->>'iss'='https://securetoken.google.com/chuka-comrades-app' and auth.jwt()->>'aud'='chuka-comrades-app');

alter table public.hostel_rooms add column if not exists listing_status text not null default 'published';
alter table public.hostel_rooms add column if not exists listing_charge_id uuid;
create table if not exists public.room_listing_charges (
 id uuid primary key default gen_random_uuid(),
 landlord_id text not null references public.landlord_profiles(id) on delete cascade,
 room_id uuid not null unique references public.hostel_rooms(id) on delete cascade,
 amount_kes integer not null default 200 check(amount_kes>=0),
 status text not null default 'pending' check(status in ('free','pending','paid','failed','refunded')),
 paystack_reference text unique, paid_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table public.room_listing_charges enable row level security;
create policy "Landlords view own room listing charges" on public.room_listing_charges
for select to anon,authenticated using(landlord_id=auth.jwt()->>'sub' and auth.jwt()->>'iss'='https://securetoken.google.com/chuka-comrades-app' and auth.jwt()->>'aud'='chuka-comrades-app');

create or replace function private.assign_room_listing_charge()
returns trigger language plpgsql security definer set search_path=pg_catalog,public,private as $$
declare v_landlord_id text; v_count integer; v_charge_id uuid; v_status text; v_amount integer;
begin
 select h.landlord_id into v_landlord_id from public.hostel_room_types rt join public.landlord_hostels h on h.id=rt.hostel_id where rt.id=new.room_type_id;
 if v_landlord_id is null then raise exception 'Room type owner could not be determined'; end if;
 perform pg_advisory_xact_lock(hashtextextended(v_landlord_id,0));
 select count(*) into v_count from public.room_listing_charges where landlord_id=v_landlord_id;
 if v_count=0 then v_status:='free';v_amount:=0;else v_status:='pending';v_amount:=200;end if;
 insert into public.room_listing_charges(landlord_id,room_id,amount_kes,status) values(v_landlord_id,new.id,v_amount,v_status) returning id into v_charge_id;
 update public.hostel_rooms set listing_status=case when v_status='free' then 'published' else 'pending_payment' end,listing_charge_id=v_charge_id where id=new.id;
 return new;
end $$;
drop trigger if exists trg_assign_room_listing_charge on public.hostel_rooms;
create trigger trg_assign_room_listing_charge after insert on public.hostel_rooms for each row execute function private.assign_room_listing_charge();

insert into public.room_listing_charges(landlord_id,room_id,amount_kes,status,created_at,paid_at)
select h.landlord_id,r.id,0,case when row_number() over(partition by h.landlord_id order by r.created_at,r.id)=1 then 'free' else 'paid' end,r.created_at,r.created_at
from public.hostel_rooms r join public.hostel_room_types rt on rt.id=r.room_type_id join public.landlord_hostels h on h.id=rt.hostel_id
where not exists(select 1 from public.room_listing_charges c where c.room_id=r.id) on conflict(room_id) do nothing;
update public.hostel_rooms r set listing_status='published',listing_charge_id=c.id from public.room_listing_charges c where c.room_id=r.id and r.listing_charge_id is null;

drop policy if exists "Public can view rooms in published hostels" on public.hostel_rooms;
create policy "Public can view rooms in published hostels" on public.hostel_rooms for select to anon,authenticated
using(listing_status='published' and exists(select 1 from public.hostel_room_types rt join public.landlord_hostels h on h.id=rt.hostel_id where rt.id=hostel_rooms.room_type_id and h.status='approved' and private.landlord_is_approved(h.landlord_id)));

create table if not exists public.hostel_resident_links (
 id uuid primary key default gen_random_uuid(),
 landlord_id text not null references public.landlord_profiles(id) on delete cascade,
 hostel_id uuid not null references public.landlord_hostels(id) on delete cascade,
 room_id uuid not null references public.hostel_rooms(id) on delete cascade,
 student_id text not null references public.student_profiles(id) on delete cascade,
 status text not null default 'pending' check(status in ('pending','active','rejected','cancelled')),
 initiated_by text not null check(initiated_by in ('landlord','student')),
 landlord_note text, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index if not exists hostel_resident_links_one_pending_or_active on public.hostel_resident_links(student_id) where status in ('pending','active');
alter table public.hostel_resident_links enable row level security;
create policy "Students view own resident link requests" on public.hostel_resident_links for select to anon,authenticated
using(student_id=auth.jwt()->>'sub' and auth.jwt()->>'iss'='https://securetoken.google.com/chuka-comrades-app' and auth.jwt()->>'aud'='chuka-comrades-app');
create policy "Landlords view resident links for own hostels" on public.hostel_resident_links for select to anon,authenticated
using(landlord_id=auth.jwt()->>'sub' and auth.jwt()->>'iss'='https://securetoken.google.com/chuka-comrades-app' and auth.jwt()->>'aud'='chuka-comrades-app');

create or replace function private.prevent_resident_link_reassignment()
returns trigger language plpgsql set search_path=pg_catalog,public as $$
begin
 if new.id is distinct from old.id or new.landlord_id is distinct from old.landlord_id or new.hostel_id is distinct from old.hostel_id
 or new.room_id is distinct from old.room_id or new.student_id is distinct from old.student_id or new.initiated_by is distinct from old.initiated_by
 or new.created_at is distinct from old.created_at then raise exception 'Resident link identity fields cannot be changed'; end if;
 return new;
end $$;
drop trigger if exists trg_prevent_resident_link_reassignment on public.hostel_resident_links;
create trigger trg_prevent_resident_link_reassignment before update on public.hostel_resident_links for each row execute function private.prevent_resident_link_reassignment();

create policy "Students respond to landlord link invitations" on public.hostel_resident_links for update to anon,authenticated
using(student_id=auth.jwt()->>'sub' and initiated_by='landlord' and status='pending' and auth.jwt()->>'iss'='https://securetoken.google.com/chuka-comrades-app' and auth.jwt()->>'aud'='chuka-comrades-app')
with check(student_id=auth.jwt()->>'sub' and status in ('active','rejected') and auth.jwt()->>'iss'='https://securetoken.google.com/chuka-comrades-app' and auth.jwt()->>'aud'='chuka-comrades-app');
create policy "Landlords review student link requests" on public.hostel_resident_links for update to anon,authenticated
using(landlord_id=auth.jwt()->>'sub' and initiated_by='student' and status='pending' and auth.jwt()->>'iss'='https://securetoken.google.com/chuka-comrades-app' and auth.jwt()->>'aud'='chuka-comrades-app')
with check(landlord_id=auth.jwt()->>'sub' and status in ('active','rejected') and auth.jwt()->>'iss'='https://securetoken.google.com/chuka-comrades-app' and auth.jwt()->>'aud'='chuka-comrades-app');

create or replace function public.landlord_invite_student(p_registration_number text,p_room_id uuid)
returns uuid language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_landlord text;v_student text;v_hostel uuid;v_link uuid;
begin
 v_landlord:=auth.jwt()->>'sub';
 if auth.jwt()->>'iss'<>'https://securetoken.google.com/chuka-comrades-app' or auth.jwt()->>'aud'<>'chuka-comrades-app' or not private.landlord_is_approved(v_landlord) then raise exception 'Approved landlord authentication required';end if;
 select h.id into v_hostel from public.hostel_rooms r join public.hostel_room_types rt on rt.id=r.room_type_id join public.landlord_hostels h on h.id=rt.hostel_id where r.id=p_room_id and h.landlord_id=v_landlord;
 if v_hostel is null then raise exception 'Room not found under your hostels';end if;
 select id into v_student from public.student_profiles where upper(registration_number)=upper(trim(p_registration_number));
 if v_student is null then raise exception 'No student was found with that registration number';end if;
 insert into public.hostel_resident_links(landlord_id,hostel_id,room_id,student_id,status,initiated_by) values(v_landlord,v_hostel,p_room_id,v_student,'pending','landlord') returning id into v_link;
 return v_link;
exception when unique_violation then raise exception 'This student already has a pending or active room link';
end $$;
revoke all on function public.landlord_invite_student(text,uuid) from public;grant execute on function public.landlord_invite_student(text,uuid) to anon,authenticated;

create or replace function public.student_request_room_link(p_room_id uuid)
returns uuid language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_student text;v_landlord text;v_hostel uuid;v_link uuid;
begin
 v_student:=auth.jwt()->>'sub';
 if auth.jwt()->>'iss'<>'https://securetoken.google.com/chuka-comrades-app' or auth.jwt()->>'aud'<>'chuka-comrades-app' then raise exception 'Student authentication required';end if;
 if not exists(select 1 from public.student_profiles where id=v_student) then raise exception 'Complete your student profile first';end if;
 select h.id,h.landlord_id into v_hostel,v_landlord from public.hostel_rooms r join public.hostel_room_types rt on rt.id=r.room_type_id join public.landlord_hostels h on h.id=rt.hostel_id where r.id=p_room_id and r.listing_status='published' and h.status='approved' and private.landlord_is_approved(h.landlord_id);
 if v_hostel is null then raise exception 'Room is not available for linking';end if;
 insert into public.hostel_resident_links(landlord_id,hostel_id,room_id,student_id,status,initiated_by) values(v_landlord,v_hostel,p_room_id,v_student,'pending','student') returning id into v_link;
 return v_link;
exception when unique_violation then raise exception 'You already have a pending or active room link';
end $$;
revoke all on function public.student_request_room_link(uuid) from public;grant execute on function public.student_request_room_link(uuid) to anon,authenticated;

create or replace function public.landlord_list_resident_links()
returns table(id uuid,student_name text,registration_number text,hostel_name text,room_number text,initiated_by text,status text,created_at timestamptz)
language sql stable security definer set search_path=pg_catalog,public as $$
 select l.id,s.full_name,s.registration_number,h.name,r.room_number,l.initiated_by,l.status,l.created_at
 from public.hostel_resident_links l join public.student_profiles s on s.id=l.student_id join public.landlord_hostels h on h.id=l.hostel_id join public.hostel_rooms r on r.id=l.room_id
 where l.landlord_id=auth.jwt()->>'sub' and auth.jwt()->>'iss'='https://securetoken.google.com/chuka-comrades-app' and auth.jwt()->>'aud'='chuka-comrades-app' and private.landlord_is_approved(auth.jwt()->>'sub') order by l.created_at desc
$$;
revoke all on function public.landlord_list_resident_links() from public;grant execute on function public.landlord_list_resident_links() to anon,authenticated;

create or replace function public.student_get_room_payment_details(p_room_id uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public as $$
declare v_landlord text;v_details jsonb;
begin
 if auth.jwt()->>'iss'<>'https://securetoken.google.com/chuka-comrades-app' or auth.jwt()->>'aud'<>'chuka-comrades-app' or not exists(select 1 from public.student_profiles where id=auth.jwt()->>'sub') then raise exception 'Student sign-in required';end if;
 select landlord_id into v_landlord from public.hostel_resident_links where student_id=auth.jwt()->>'sub' and room_id=p_room_id and status='active' limit 1;
 if v_landlord is null then raise exception 'You must be an active resident of this room to view payment details';end if;
 select jsonb_build_object('mpesa_send_money_phone',d.mpesa_send_money_phone,'mpesa_till_number',d.mpesa_till_number,'mpesa_paybill_number',d.mpesa_paybill_number,'mpesa_account_number',d.mpesa_account_number,'mpesa_account_name',d.mpesa_account_name,'bank_name',d.bank_name,'bank_account_name',d.bank_account_name,'bank_account_number',d.bank_account_number,'enabled_methods',d.enabled_methods) into v_details from public.landlord_payment_details d where d.landlord_id=v_landlord;
 return coalesce(v_details,'{}'::jsonb);
end $$;
revoke all on function public.student_get_room_payment_details(uuid) from public;grant execute on function public.student_get_room_payment_details(uuid) to anon,authenticated;
