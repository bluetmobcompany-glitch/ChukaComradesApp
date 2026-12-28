-- Fix the ticket lock query: lock rows separately before calculating counts.
create or replace function public.begin_event_ticket_refund(p_order_reference text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_order public.event_ticket_orders%rowtype; v_count integer; v_invalid integer;
begin
 select * into v_order from public.event_ticket_orders where reference=p_order_reference for update;
 if not found then raise exception 'Ticket order not found'; end if;
 if v_order.status<>'paid' then raise exception 'Only paid orders can be refunded'; end if;
 perform t.id from public.event_tickets t where t.order_id=v_order.id for update;
 select count(*),count(*) filter(where t.status<>'valid') into v_count,v_invalid from public.event_tickets t where t.order_id=v_order.id;
 if v_count<>v_order.quantity or v_invalid>0 then raise exception 'A refund is only available when every ticket in this order is unused'; end if;
 update public.event_ticket_orders set status='refund_pending',updated_at=now() where id=v_order.id;
 return jsonb_build_object('success',true,'order_id',v_order.id);
end;
$$;
revoke all on function public.begin_event_ticket_refund(text) from public,anon,authenticated;
grant execute on function public.begin_event_ticket_refund(text) to service_role;
