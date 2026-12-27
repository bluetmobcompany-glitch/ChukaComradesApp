-- Chuka House Connect booking workflow RPCs.
-- No deposit amounts are stored. Landlord confirmation changes room availability.
-- Expired reservations are released whenever a request list/action/payment call
-- invokes the private expiry routine. A scheduled cron job can be added separately.

alter table public.hostel_student_requests
  drop constraint if exists hostel_student_requests_status_check;
alter table public.hostel_student_requests
  add constraint hostel_student_requests_status_check
  check (status in ('pending','accepted','visit_scheduled','reserved','booked','rejected','cancelled','expired','completed'));

create or replace function private.expire_hostel_student_reservations()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare v_count integer;
begin
  with expired as (
    update public.hostel_student_requests
       set status = 'expired', updated_at = now()
     where status = 'reserved' and reservation_expires_at <= now()
    returning room_id
  ), released as (
    update public.hostel_rooms r
       set availability = 'available', updated_at = now()
      from expired e
     where r.id = e.room_id and r.availability = 'reserved'
    returning r.id
  )
  select count(*) into v_count from expired;
  return v_count;
end;
$$;

create or replace function public.landlord_list_hostel_student_requests()
returns table (
  id uuid, student_id text, student_name text, registration_number text, student_phone text,
  hostel_id uuid, hostel_name text, room_type_id uuid, room_type_name text,
  request_type text, status text, preferred_visit_at timestamptz, scheduled_visit_at timestamptz,
  room_id uuid, room_number text, reservation_expires_at timestamptz,
  student_note text, landlord_note text, mpesa_transaction_code text,
  mpesa_code_entered_by text, payment_status text, payment_submitted_at timestamptz,
  payment_reviewed_at timestamptz, created_at timestamptz
)
language plpgsql security definer set search_path = ''
as $$
declare caller text := auth.jwt()->>'sub';
begin
  if auth.jwt()->>'iss' <> 'https://securetoken.google.com/chuka-comrades-app'
     or auth.jwt()->>'aud' <> 'chuka-comrades-app'
     or not private.landlord_is_approved(caller) then
    raise exception 'Approved landlord sign-in required';
  end if;
  perform private.expire_hostel_student_reservations();
  return query
  select q.id, q.student_id, s.full_name, s.registration_number, s.phone,
         q.hostel_id, h.name, q.room_type_id, rt.name,
         q.request_type, q.status, q.preferred_visit_at, q.scheduled_visit_at,
         q.room_id, r.room_number, q.reservation_expires_at,
         q.student_note, q.landlord_note, q.mpesa_transaction_code,
         q.mpesa_code_entered_by, q.payment_status, q.payment_submitted_at,
         q.payment_reviewed_at, q.created_at
    from public.hostel_student_requests q
    join public.student_profiles s on s.id=q.student_id
    join public.landlord_hostels h on h.id=q.hostel_id
    left join public.hostel_room_types rt on rt.id=q.room_type_id
    left join public.hostel_rooms r on r.id=q.room_id
   where h.landlord_id=caller
   order by q.created_at desc;
end;
$$;

create or replace function public.landlord_manage_hostel_student_request(
  p_request_id uuid, p_action text, p_room_id uuid default null,
  p_reservation_expires_at timestamptz default null,
  p_scheduled_visit_at timestamptz default null, p_landlord_note text default null
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  caller text := auth.jwt()->>'sub';
  v_request public.hostel_student_requests%rowtype;
  v_room public.hostel_rooms%rowtype;
begin
  if auth.jwt()->>'iss' <> 'https://securetoken.google.com/chuka-comrades-app'
     or auth.jwt()->>'aud' <> 'chuka-comrades-app'
     or not private.landlord_is_approved(caller) then
    raise exception 'Approved landlord sign-in required';
  end if;
  perform private.expire_hostel_student_reservations();
  select q.* into v_request
    from public.hostel_student_requests q
    join public.landlord_hostels h on h.id=q.hostel_id
   where q.id=p_request_id and h.landlord_id=caller
   for update of q;
  if not found then raise exception 'Request not found under your hostels'; end if;
  if p_landlord_note is not null and length(p_landlord_note)>1000 then
    raise exception 'Landlord note is too long';
  end if;

  if p_action='accept' then
    if v_request.status<>'pending' then raise exception 'Only pending requests can be accepted'; end if;
    update public.hostel_student_requests set status='accepted',
      landlord_note=coalesce(p_landlord_note,landlord_note),updated_at=now() where id=p_request_id;
  elsif p_action='reject' then
    if v_request.status not in ('pending','accepted','visit_scheduled') then
      raise exception 'This request can no longer be rejected';
    end if;
    update public.hostel_student_requests set status='rejected',
      landlord_note=coalesce(p_landlord_note,landlord_note),updated_at=now() where id=p_request_id;
  elsif p_action='schedule_visit' then
    if v_request.request_type<>'visit' or v_request.status not in ('pending','accepted','visit_scheduled')
       or p_scheduled_visit_at is null or p_scheduled_visit_at<=now() then
      raise exception 'Choose a future visit date and time for a visit request';
    end if;
    update public.hostel_student_requests set status='visit_scheduled',
      scheduled_visit_at=p_scheduled_visit_at,
      landlord_note=coalesce(p_landlord_note,landlord_note),updated_at=now() where id=p_request_id;
  elsif p_action='reserve' then
    if v_request.request_type<>'booking' or v_request.status not in ('pending','accepted')
       or p_room_id is null or p_reservation_expires_at is null
       or p_reservation_expires_at<=now() then
      raise exception 'A booking request, available room and future custom deadline are required';
    end if;
    select r.* into v_room
      from public.hostel_rooms r
      join public.hostel_room_types rt on rt.id=r.room_type_id
     where r.id=p_room_id and rt.hostel_id=v_request.hostel_id
       and (v_request.room_type_id is null or rt.id=v_request.room_type_id)
       and r.listing_status='published' and r.availability='available'
     for update of r;
    if not found then raise exception 'That room is not available for reservation'; end if;
    update public.hostel_rooms set availability='reserved',updated_at=now()
     where id=p_room_id and availability='available';
    if not found then raise exception 'That room was just reserved by another request'; end if;
    update public.hostel_student_requests set status='reserved',room_id=p_room_id,
      reservation_expires_at=p_reservation_expires_at,
      landlord_note=coalesce(p_landlord_note,landlord_note),updated_at=now() where id=p_request_id;
  elsif p_action='release' then
    if v_request.status<>'reserved' or v_request.room_id is null then
      raise exception 'This request has no active temporary reservation';
    end if;
    update public.hostel_rooms set availability='available',updated_at=now()
     where id=v_request.room_id and availability='reserved';
    update public.hostel_student_requests set status='cancelled',
      landlord_note=coalesce(p_landlord_note,landlord_note),updated_at=now() where id=p_request_id;
  elsif p_action='complete' then
    if v_request.request_type<>'visit' or v_request.status<>'visit_scheduled' then
      raise exception 'Only scheduled visits can be marked completed';
    end if;
    update public.hostel_student_requests set status='completed',
      landlord_note=coalesce(p_landlord_note,landlord_note),updated_at=now() where id=p_request_id;
  else
    raise exception 'Unsupported request action';
  end if;
  return p_request_id;
end;
$$;

create or replace function public.student_submit_hostel_booking_mpesa_code(
  p_request_id uuid,p_mpesa_transaction_code text
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  caller text := auth.jwt()->>'sub';
  v_request public.hostel_student_requests%rowtype;
  v_code text := upper(btrim(p_mpesa_transaction_code));
begin
  if auth.jwt()->>'iss'<>'https://securetoken.google.com/chuka-comrades-app'
     or auth.jwt()->>'aud'<>'chuka-comrades-app'
     or not exists(select 1 from public.student_profiles s where s.id=caller) then
    raise exception 'Student sign-in required';
  end if;
  if v_code is null or length(v_code) not between 6 and 24 then
    raise exception 'Enter a valid M-Pesa transaction code';
  end if;
  perform private.expire_hostel_student_reservations();
  select * into v_request from public.hostel_student_requests
   where id=p_request_id and student_id=caller for update;
  if not found or v_request.request_type<>'booking' or v_request.status<>'reserved'
     or v_request.reservation_expires_at<=now() then
    raise exception 'You need an active room reservation to submit a deposit code';
  end if;
  if v_request.payment_status='approved' then raise exception 'Deposit has already been confirmed'; end if;
  update public.hostel_student_requests set mpesa_transaction_code=v_code,
    mpesa_code_entered_by='student',payment_status='submitted',payment_submitted_at=now(),
    payment_reviewed_at=null,payment_reviewed_by=null,updated_at=now() where id=p_request_id;
  return p_request_id;
exception when unique_violation then
  raise exception 'This M-Pesa transaction code has already been submitted';
end;
$$;

create or replace function public.landlord_review_hostel_booking_payment(
  p_request_id uuid,p_approve boolean,p_landlord_note text default null
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare caller text:=auth.jwt()->>'sub'; v_request public.hostel_student_requests%rowtype;
begin
  if auth.jwt()->>'iss'<>'https://securetoken.google.com/chuka-comrades-app'
     or auth.jwt()->>'aud'<>'chuka-comrades-app'
     or not private.landlord_is_approved(caller) then
    raise exception 'Approved landlord sign-in required';
  end if;
  perform private.expire_hostel_student_reservations();
  select q.* into v_request from public.hostel_student_requests q
    join public.landlord_hostels h on h.id=q.hostel_id
   where q.id=p_request_id and h.landlord_id=caller for update of q;
  if not found or v_request.status<>'reserved' or v_request.room_id is null then
    raise exception 'This request does not have an active reservation';
  end if;
  if v_request.mpesa_transaction_code is null or v_request.payment_status not in ('submitted','rejected') then
    raise exception 'There is no M-Pesa transaction code awaiting approval';
  end if;
  if p_approve then
    update public.hostel_rooms set availability='occupied',updated_at=now()
     where id=v_request.room_id and availability='reserved';
    if not found then raise exception 'The reserved room is no longer in the expected state'; end if;
    update public.hostel_student_requests set status='booked',payment_status='approved',
      payment_reviewed_at=now(),payment_reviewed_by=caller,
      landlord_note=coalesce(p_landlord_note,landlord_note),updated_at=now() where id=p_request_id;
  else
    update public.hostel_student_requests set payment_status='rejected',
      payment_reviewed_at=now(),payment_reviewed_by=caller,
      landlord_note=coalesce(p_landlord_note,landlord_note),updated_at=now() where id=p_request_id;
  end if;
  return p_request_id;
end;
$$;

create or replace function public.landlord_record_hostel_booking_mpesa_code(
  p_request_id uuid,p_mpesa_transaction_code text,p_landlord_note text default null
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  caller text:=auth.jwt()->>'sub';
  v_request public.hostel_student_requests%rowtype;
  v_code text:=upper(btrim(p_mpesa_transaction_code));
begin
  if auth.jwt()->>'iss'<>'https://securetoken.google.com/chuka-comrades-app'
     or auth.jwt()->>'aud'<>'chuka-comrades-app'
     or not private.landlord_is_approved(caller) then
    raise exception 'Approved landlord sign-in required';
  end if;
  if v_code is null or length(v_code) not between 6 and 24 then
    raise exception 'Enter a valid M-Pesa transaction code';
  end if;
  perform private.expire_hostel_student_reservations();
  select q.* into v_request from public.hostel_student_requests q
    join public.landlord_hostels h on h.id=q.hostel_id
   where q.id=p_request_id and h.landlord_id=caller for update of q;
  if not found or v_request.status<>'reserved' or v_request.room_id is null then
    raise exception 'This request does not have an active reservation';
  end if;
  if v_request.reservation_expires_at<=now() then raise exception 'The temporary reservation has expired'; end if;
  update public.hostel_rooms set availability='occupied',updated_at=now()
   where id=v_request.room_id and availability='reserved';
  if not found then raise exception 'The reserved room is no longer in the expected state'; end if;
  update public.hostel_student_requests set mpesa_transaction_code=v_code,
    mpesa_code_entered_by='landlord',payment_status='approved',payment_submitted_at=now(),
    payment_reviewed_at=now(),payment_reviewed_by=caller,status='booked',
    landlord_note=coalesce(p_landlord_note,landlord_note),updated_at=now() where id=p_request_id;
  return p_request_id;
exception when unique_violation then
  raise exception 'This M-Pesa transaction code has already been used';
end;
$$;

revoke all on function public.landlord_list_hostel_student_requests() from public;
revoke all on function public.landlord_manage_hostel_student_request(uuid,text,uuid,timestamptz,timestamptz,text) from public;
revoke all on function public.student_submit_hostel_booking_mpesa_code(uuid,text) from public;
revoke all on function public.landlord_review_hostel_booking_payment(uuid,boolean,text) from public;
revoke all on function public.landlord_record_hostel_booking_mpesa_code(uuid,text,text) from public;
grant execute on function public.landlord_list_hostel_student_requests() to anon,authenticated;
grant execute on function public.landlord_manage_hostel_student_request(uuid,text,uuid,timestamptz,timestamptz,text) to anon,authenticated;
grant execute on function public.student_submit_hostel_booking_mpesa_code(uuid,text) to anon,authenticated;
grant execute on function public.landlord_review_hostel_booking_payment(uuid,boolean,text) to anon,authenticated;
grant execute on function public.landlord_record_hostel_booking_mpesa_code(uuid,text,text) to anon,authenticated;
revoke all on function private.expire_hostel_student_reservations() from public,anon,authenticated;
