-- Synchronize hostel room availability with confirmed bookings and active resident links.
alter table public.hostel_rooms
  add column if not exists availability_manual_override text not null default 'available';
alter table public.hostel_rooms drop constraint if exists hostel_rooms_availability_manual_override_check;
alter table public.hostel_rooms add constraint hostel_rooms_availability_manual_override_check
  check (availability_manual_override in ('available','occupied','reserved','maintenance'));

update public.hostel_rooms r
set availability_manual_override = case
  when r.availability in ('occupied','reserved') and (
    exists(select 1 from public.hostel_resident_links l where l.room_id=r.id and l.status='active')
    or exists(select 1 from public.hostel_student_requests q where q.room_id=r.id and q.status='booked')
    or exists(select 1 from public.hostel_student_requests q where q.room_id=r.id and q.status='reserved' and q.reservation_expires_at>now())
  ) then 'available'
  else r.availability
end;

create or replace function private.sync_hostel_room_availability(p_room_id uuid)
returns void language plpgsql security definer set search_path=''
as $function$
declare v_override text; v_next text;
begin
  if p_room_id is null then return; end if;
  select r.availability_manual_override into v_override from public.hostel_rooms r where r.id=p_room_id for update;
  if not found then return; end if;
  if exists(select 1 from public.hostel_resident_links l where l.room_id=p_room_id and l.status='active')
     or exists(select 1 from public.hostel_student_requests q where q.room_id=p_room_id and q.status='booked') then
    v_next:='occupied';
  elsif exists(select 1 from public.hostel_student_requests q where q.room_id=p_room_id and q.status='reserved' and q.reservation_expires_at>now()) then
    v_next:='reserved';
  else
    v_next:=coalesce(v_override,'available');
  end if;
  update public.hostel_rooms set availability=v_next,updated_at=now()
  where id=p_room_id and availability is distinct from v_next;
end
$function$;
revoke all on function private.sync_hostel_room_availability(uuid) from public,anon,authenticated;

create or replace function private.trg_sync_hostel_room_from_link()
returns trigger language plpgsql security definer set search_path=''
as $function$
begin
  if tg_op='DELETE' then perform private.sync_hostel_room_availability(old.room_id); return old; end if;
  if tg_op='UPDATE' and old.room_id is distinct from new.room_id then perform private.sync_hostel_room_availability(old.room_id); end if;
  perform private.sync_hostel_room_availability(new.room_id); return new;
end
$function$;
revoke all on function private.trg_sync_hostel_room_from_link() from public,anon,authenticated;
drop trigger if exists trg_sync_room_availability_from_resident_link on public.hostel_resident_links;
create trigger trg_sync_room_availability_from_resident_link
after insert or update of status,room_id or delete on public.hostel_resident_links
for each row execute function private.trg_sync_hostel_room_from_link();

create or replace function private.trg_sync_hostel_room_from_booking()
returns trigger language plpgsql security definer set search_path=''
as $function$
begin
  if tg_op='DELETE' then perform private.sync_hostel_room_availability(old.room_id); return old; end if;
  if tg_op='UPDATE' and old.room_id is distinct from new.room_id then perform private.sync_hostel_room_availability(old.room_id); end if;
  perform private.sync_hostel_room_availability(new.room_id); return new;
end
$function$;
revoke all on function private.trg_sync_hostel_room_from_booking() from public,anon,authenticated;
drop trigger if exists trg_sync_room_availability_from_booking on public.hostel_student_requests;
create trigger trg_sync_room_availability_from_booking
after insert or update of status,room_id,reservation_expires_at or delete on public.hostel_student_requests
for each row execute function private.trg_sync_hostel_room_from_booking();

create or replace function private.trg_sync_room_manual_override()
returns trigger language plpgsql security definer set search_path=''
as $function$
begin perform private.sync_hostel_room_availability(new.id); return new; end
$function$;
revoke all on function private.trg_sync_room_manual_override() from public,anon,authenticated;
drop trigger if exists trg_sync_room_availability_from_manual_override on public.hostel_rooms;
create trigger trg_sync_room_availability_from_manual_override
after update of availability_manual_override on public.hostel_rooms
for each row when (old.availability_manual_override is distinct from new.availability_manual_override)
execute function private.trg_sync_room_manual_override();

do $block$
declare r record;
begin
  for r in select id from public.hostel_rooms loop perform private.sync_hostel_room_availability(r.id); end loop;
end
$block$;

create or replace function private.expire_hostel_student_reservations()
returns integer language plpgsql security definer set search_path=''
as $function$
declare v_count integer;
begin
  update public.hostel_student_requests set status='expired',updated_at=now()
  where status='reserved' and reservation_expires_at<=now();
  get diagnostics v_count=row_count;
  return v_count;
end
$function$;
