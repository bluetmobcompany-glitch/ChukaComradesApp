-- Chuka House Connect: repair landlord RPC execute permissions for Firebase-authenticated requests.
-- The app uses Firebase ID tokens. These RPCs validate the Firebase issuer/audience
-- and enforce approved-landlord identity and per-landlord ownership in their bodies.

create or replace function public.landlord_room_payment_history()
returns table(
  payment_id uuid, charge_id uuid, student_id text, student_name text,
  registration_number text, hostel_name text, room_number text,
  charge_type text, period_label text, amount_kes integer,
  payment_method text, payment_reference text, status text,
  recorded_at timestamptz, source text
)
language plpgsql stable security definer
set search_path = pg_catalog, public
as $function$
declare caller text := auth.jwt()->>'sub';
begin
  if auth.jwt()->>'iss' <> 'https://securetoken.google.com/chuka-comrades-app'
     or auth.jwt()->>'aud' <> 'chuka-comrades-app'
     or not exists (select 1 from public.landlord_profiles where id=caller and status='approved') then
    raise exception 'Approved landlord sign-in required';
  end if;
  return query
  select p.id,c.id,p.student_id,s.full_name,s.registration_number,h.name,r.room_number,
         c.charge_type,c.period_label,p.amount_kes,p.payment_method,p.payment_reference,p.status,
         coalesce(p.decided_at,p.submitted_at),'student_submission'::text
  from public.student_room_payment_submissions p
  join public.hostel_room_charges c on c.id=p.charge_id
  join public.student_profiles s on s.id=p.student_id
  join public.hostel_rooms r on r.id=c.room_id
  join public.hostel_room_types rt on rt.id=r.room_type_id
  join public.landlord_hostels h on h.id=rt.hostel_id
  where h.landlord_id=caller
  union all
  select pr.id,c.id,c.student_id,s.full_name,s.registration_number,h.name,r.room_number,
         c.charge_type,c.period_label,pr.amount_kes,pr.payment_method,pr.payment_reference,
         'confirmed'::text,pr.paid_at,'landlord_record'::text
  from public.hostel_room_payment_records pr
  join public.hostel_room_charges c on c.id=pr.charge_id
  join public.student_profiles s on s.id=c.student_id
  join public.hostel_rooms r on r.id=c.room_id
  join public.hostel_room_types rt on rt.id=r.room_type_id
  join public.landlord_hostels h on h.id=rt.hostel_id
  where h.landlord_id=caller and not exists (
    select 1 from public.student_room_payment_submissions p
    where p.charge_id=pr.charge_id and p.status='confirmed'
      and p.amount_kes=pr.amount_kes and p.payment_method=pr.payment_method
      and coalesce(p.payment_reference,'')=coalesce(pr.payment_reference,'')
  )
  order by 14 desc;
end
$function$;

revoke all on function public.landlord_list_room_issues() from public,anon,authenticated;
grant execute on function public.landlord_list_room_issues() to anon,authenticated;
revoke all on function public.landlord_room_payment_history() from public,anon,authenticated;
grant execute on function public.landlord_room_payment_history() to anon,authenticated;
