-- Chuka Events Section 5: organiser reporting and Paystack full-order refunds.
alter table public.event_ticket_orders drop constraint if exists event_ticket_orders_status_check;
alter table public.event_ticket_orders add constraint event_ticket_orders_status_check
 check(status in ('pending','paid','free','failed','cancelled','refund_pending','refunded'));
create table if not exists public.event_ticket_refunds(
 id uuid primary key default gen_random_uuid(), order_id uuid not null unique references public.event_ticket_orders(id) on delete restrict,
 event_id uuid not null references public.events(id) on delete restrict, order_reference text not null unique,
 refund_reference text not null unique, paystack_refund_id text unique, amount_subunits integer not null check(amount_subunits>0),
 currency text not null default 'KES' check(currency='KES'),
 status text not null default 'initiating' check(status in ('initiating','pending','processing','needs-attention','processed','failed')),
 reason text not null default '', requested_by text not null, created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(), processed_at timestamptz
);
create index if not exists event_ticket_refunds_event_idx on public.event_ticket_refunds(event_id,created_at desc);
alter table public.event_ticket_refunds enable row level security;
revoke all on public.event_ticket_refunds from anon,authenticated;
grant all on public.event_ticket_refunds to service_role;
create or replace function public.complete_event_ticket_refund(p_order_reference text,p_status text,p_paystack_refund_id text default null)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_refund public.event_ticket_refunds%rowtype; v_order public.event_ticket_orders%rowtype;
begin
 if p_status not in ('initiating','pending','processing','needs-attention','processed','failed') then raise exception 'Invalid refund status'; end if;
 select * into v_refund from public.event_ticket_refunds where order_reference=p_order_reference for update;
 if not found then raise exception 'Event refund record not found'; end if;
 select * into v_order from public.event_ticket_orders where id=v_refund.order_id for update;
 if not found then raise exception 'Ticket order not found'; end if;
 update public.event_ticket_refunds set status=p_status,paystack_refund_id=coalesce(p_paystack_refund_id,paystack_refund_id),
  processed_at=case when p_status='processed' then coalesce(processed_at,now()) else processed_at end,updated_at=now() where id=v_refund.id;
 if p_status='processed' then
  if v_order.status<>'refunded' then
   update public.event_tickets set status='cancelled' where order_id=v_order.id and status='valid';
   update public.event_ticket_types set quantity_sold=greatest(0,quantity_sold-v_order.quantity),updated_at=now() where id=v_order.ticket_type_id;
   update public.event_ticket_orders set status='refunded',updated_at=now() where id=v_order.id;
  end if;
 elsif p_status='failed' then
  if v_order.status='refund_pending' then update public.event_ticket_orders set status='paid',updated_at=now() where id=v_order.id; end if;
 elsif p_status in ('initiating','pending','processing','needs-attention') then
  if v_order.status='paid' then update public.event_ticket_orders set status='refund_pending',updated_at=now() where id=v_order.id; end if;
 end if;
 return jsonb_build_object('success',true,'order_status',(select status from public.event_ticket_orders where id=v_order.id),'refund_status',p_status);
end;
$$;
revoke all on function public.complete_event_ticket_refund(text,text,text) from public,anon,authenticated;
grant execute on function public.complete_event_ticket_refund(text,text,text) to service_role;
