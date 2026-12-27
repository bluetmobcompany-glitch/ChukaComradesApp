-- Chuka House Connect: student hostel visit and booking requests.
-- This migration creates the request record only. Workflow RPCs will handle
-- state transitions, physical-room reservation, expiry, and M-Pesa approval.
-- No deposit amounts are stored.

create table if not exists public.hostel_student_requests (
  id uuid primary key default gen_random_uuid(),
  student_id text not null references public.student_profiles(id) on delete cascade,
  hostel_id uuid not null references public.landlord_hostels(id) on delete cascade,
  room_type_id uuid null references public.hostel_room_types(id) on delete set null,
  request_type text not null check (request_type in ('visit','booking')),
  status text not null default 'pending'
    check (status in ('pending','accepted','visit_scheduled','reserved','rejected','cancelled','expired','completed')),
  preferred_visit_at timestamptz null,
  scheduled_visit_at timestamptz null,
  room_id uuid null references public.hostel_rooms(id) on delete set null,
  reservation_expires_at timestamptz null,
  student_note text null check (student_note is null or length(student_note) <= 1000),
  landlord_note text null check (landlord_note is null or length(landlord_note) <= 1000),
  mpesa_transaction_code text null,
  mpesa_code_entered_by text null check (mpesa_code_entered_by is null or mpesa_code_entered_by in ('student','landlord')),
  payment_status text not null default 'not_submitted'
    check (payment_status in ('not_submitted','submitted','approved','rejected')),
  payment_submitted_at timestamptz null,
  payment_reviewed_at timestamptz null,
  payment_reviewed_by text null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint hostel_student_requests_booking_room_type
    check (request_type <> 'booking' or room_type_id is not null),
  constraint hostel_student_requests_reservation_fields
    check (
      status <> 'reserved'
      or (request_type = 'booking' and room_id is not null and reservation_expires_at is not null)
    ),
  constraint hostel_student_requests_mpesa_code
    check (mpesa_transaction_code is null or length(btrim(mpesa_transaction_code)) between 6 and 24)
);

create index if not exists hostel_student_requests_student_created_idx
  on public.hostel_student_requests (student_id, created_at desc);
create index if not exists hostel_student_requests_hostel_created_idx
  on public.hostel_student_requests (hostel_id, created_at desc);
create index if not exists hostel_student_requests_status_deadline_idx
  on public.hostel_student_requests (status, reservation_expires_at)
  where status = 'reserved';

create unique index if not exists hostel_student_requests_one_reservation_per_room
  on public.hostel_student_requests (room_id)
  where status = 'reserved' and room_id is not null;

create unique index if not exists hostel_student_requests_unique_mpesa_code
  on public.hostel_student_requests (upper(btrim(mpesa_transaction_code)))
  where mpesa_transaction_code is not null;

alter table public.hostel_student_requests enable row level security;

revoke all on table public.hostel_student_requests from anon, authenticated;
grant select, insert on table public.hostel_student_requests to anon, authenticated;

drop policy if exists "Students view own hostel requests" on public.hostel_student_requests;
create policy "Students view own hostel requests"
on public.hostel_student_requests
for select to anon, authenticated
using (
  student_id = (auth.jwt() ->> 'sub')
  and (auth.jwt() ->> 'iss') = 'https://securetoken.google.com/chuka-comrades-app'
  and (auth.jwt() ->> 'aud') = 'chuka-comrades-app'
);

drop policy if exists "Landlords view requests for own hostels" on public.hostel_student_requests;
create policy "Landlords view requests for own hostels"
on public.hostel_student_requests
for select to anon, authenticated
using (
  exists (
    select 1
    from public.landlord_hostels h
    where h.id = hostel_student_requests.hostel_id
      and h.landlord_id = (auth.jwt() ->> 'sub')
  )
  and (auth.jwt() ->> 'iss') = 'https://securetoken.google.com/chuka-comrades-app'
  and (auth.jwt() ->> 'aud') = 'chuka-comrades-app'
);

drop policy if exists "Students create own hostel requests" on public.hostel_student_requests;
create policy "Students create own hostel requests"
on public.hostel_student_requests
for insert to anon, authenticated
with check (
  student_id = (auth.jwt() ->> 'sub')
  and request_type in ('visit','booking')
  and status = 'pending'
  and room_id is null
  and reservation_expires_at is null
  and payment_status = 'not_submitted'
  and mpesa_transaction_code is null
  and mpesa_code_entered_by is null
  and payment_reviewed_at is null
  and payment_reviewed_by is null
  and (auth.jwt() ->> 'iss') = 'https://securetoken.google.com/chuka-comrades-app'
  and (auth.jwt() ->> 'aud') = 'chuka-comrades-app'
  and exists (
    select 1
    from public.landlord_hostels h
    where h.id = hostel_student_requests.hostel_id
      and h.status = 'approved'
      and private.landlord_is_approved(h.landlord_id)
  )
  and (
    hostel_student_requests.room_type_id is null
    or exists (
      select 1
      from public.hostel_room_types rt
      where rt.id = hostel_student_requests.room_type_id
        and rt.hostel_id = hostel_student_requests.hostel_id
    )
  )
);
