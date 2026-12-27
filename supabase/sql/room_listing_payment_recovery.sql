-- Chuka House Connect room listing payment recovery.
-- Keeps the first-room entitlement consumed even if the landlord deletes that room.
alter table public.room_listing_charges
  add column if not exists authorization_url text;

alter table public.room_listing_charges
  alter column room_id drop not null;

alter table public.room_listing_charges
  drop constraint if exists room_listing_charges_room_id_fkey;

alter table public.room_listing_charges
  add constraint room_listing_charges_room_id_fkey
  foreign key (room_id) references public.hostel_rooms(id) on delete set null;
