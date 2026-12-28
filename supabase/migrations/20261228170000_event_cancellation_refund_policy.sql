alter table public.events
  add column if not exists refund_policy text not null default 'no_refunds',
  add column if not exists refund_deadline timestamptz,
  add column if not exists refund_percent integer not null default 100,
  add column if not exists refund_terms text not null default '';
alter table public.events drop constraint if exists events_refund_policy_check;
alter table public.events add constraint events_refund_policy_check
  check (refund_policy in ('no_refunds','full_before_deadline','partial','organiser_approval','custom'));
alter table public.events drop constraint if exists events_refund_percent_check;
alter table public.events add constraint events_refund_percent_check
  check (refund_percent between 1 and 100);
alter table public.events drop constraint if exists events_refund_terms_check;
alter table public.events add constraint events_refund_terms_check
  check (char_length(refund_terms) <= 1000);
create or replace function public.redeem_event_ticket(p_ticket_code text, p_organizer_id text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
 v_ticket public.event_tickets%rowtype;
 v_order public.event_ticket_orders%rowtype;
 v_event public.events%rowtype;
 v_ticket_type public.event_ticket_types%rowtype;
 v_checkin public.event_ticket_checkins%rowtype;
begin
 if length(trim(coalesce(p_ticket_code,'')))<12 or length(p_ticket_code)>80 then raise exception 'Enter a valid ticket code'; end if;
 select t.* into v_ticket from public.event_tickets t where t.ticket_code=upper(trim(p_ticket_code));
 if not found then raise exception 'Ticket code not found'; end if;
 select o.* into v_order from public.event_ticket_orders o where o.id=v_ticket.order_id for update;
 if not found or v_order.status not in ('paid','free') then raise exception 'This ticket is not eligible for entry'; end if;
 select t.* into v_ticket from public.event_tickets t where t.id=v_ticket.id for update;
 select e.* into v_event from public.events e where e.id=v_ticket.event_id and e.owner_id=p_organizer_id;
 if not found then raise exception 'This ticket does not belong to an event you manage'; end if;
 if v_event.status<>'published' then raise exception 'This event is not accepting entry because it is cancelled or unavailable'; end if;
 select tt.* into v_ticket_type from public.event_ticket_types tt where tt.id=v_ticket.ticket_type_id;
 if v_ticket.status='redeemed' then
  select * into v_checkin from public.event_ticket_checkins c where c.ticket_id=v_ticket.id;
  return jsonb_build_object('success',true,'already_redeemed',true,'ticket_code',v_ticket.ticket_code,'event_title',v_event.title,'ticket_type',v_ticket_type.name,'checked_at',v_checkin.checked_at);
 end if;
 if v_ticket.status<>'valid' then raise exception 'This ticket is cancelled and cannot be used'; end if;
 update public.event_tickets set status='redeemed' where id=v_ticket.id and status='valid';
 insert into public.event_ticket_checkins(ticket_id,event_id,checked_by) values(v_ticket.id,v_ticket.event_id,p_organizer_id) returning * into v_checkin;
 return jsonb_build_object('success',true,'already_redeemed',false,'ticket_code',v_ticket.ticket_code,'event_title',v_event.title,'ticket_type',v_ticket_type.name,'checked_at',v_checkin.checked_at);
end;
$function$;
revoke all on function public.redeem_event_ticket(text,text) from public, anon, authenticated;
grant execute on function public.redeem_event_ticket(text,text) to service_role;