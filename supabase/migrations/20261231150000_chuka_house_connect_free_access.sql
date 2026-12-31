-- Chuka House Connect: remove platform access and room-listing fees.
-- Rent and deposits remain private agreements between students and landlords.

alter table public.landlord_profiles alter column status set default 'approved';
alter table public.landlord_hostels alter column status set default 'approved';

update public.landlord_profiles
   set status = 'approved', updated_at = now()
 where status = 'pending_review';

update public.landlord_hostels
   set status = 'approved', updated_at = now()
 where status = 'pending_review';

create or replace function private.assign_room_listing_charge()
returns trigger
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'private'
as $function$
declare
  v_landlord_id text;
  v_charge_id uuid;
begin
  select h.landlord_id
    into v_landlord_id
    from public.hostel_room_types rt
    join public.landlord_hostels h on h.id = rt.hostel_id
   where rt.id = new.room_type_id;

  if v_landlord_id is null then
    raise exception 'Room type owner could not be determined';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_landlord_id, 0));

  insert into public.room_listing_charges(landlord_id, room_id, amount_kes, status)
  values (v_landlord_id, new.id, 0, 'free')
  on conflict (room_id) do update
    set amount_kes = 0,
        status = 'free',
        paystack_reference = null,
        authorization_url = null,
        paid_at = null,
        updated_at = now()
  returning id into v_charge_id;

  update public.hostel_rooms
     set listing_status = 'published',
         listing_charge_id = v_charge_id
   where id = new.id;

  return new;
end;
$function$;

-- Remove any unpaid/failed platform listing charges and publish existing rooms.
update public.room_listing_charges
   set amount_kes = 0,
       status = 'free',
       paystack_reference = null,
       authorization_url = null,
       paid_at = null,
       updated_at = now()
 where status in ('pending', 'failed', 'refunded');

update public.hostel_rooms
   set listing_status = 'published',
       updated_at = now()
 where listing_status <> 'published';
