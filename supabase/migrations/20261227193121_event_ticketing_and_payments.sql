-- Chuka Events Section 3: inventory, organiser payout splits, orders and digital ticket records.
create table if not exists public.event_organizer_payouts (
  owner_id text primary key, subaccount_code text not null unique, business_name text not null,
  bank_code text not null, bank_name text, account_last4 text not null, account_name text,
  currency text not null default 'KES' check (currency = 'KES'),
  commission_percent numeric(5,2) not null default 5 check (commission_percent = 5),
  status text not null default 'active' check (status in ('active','suspended')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table public.event_organizer_payouts enable row level security;
revoke all on public.event_organizer_payouts from anon, authenticated;
grant all on public.event_organizer_payouts to service_role;

create table if not exists public.event_ticket_types (
  id uuid primary key default gen_random_uuid(), event_id uuid not null references public.events(id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 80), description text not null default '',
  price_kes numeric(10,2) not null default 0 check (price_kes >= 0),
  quantity_total integer check (quantity_total is null or quantity_total > 0),
  quantity_sold integer not null default 0 check (quantity_sold >= 0),
  quantity_reserved integer not null default 0 check (quantity_reserved >= 0),
  sales_start_at timestamptz, sales_end_at timestamptz, is_default boolean not null default false,
  is_active boolean not null default true, created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(), unique(event_id,name)
);
create index if not exists event_ticket_types_event_idx on public.event_ticket_types(event_id,is_active);

create table if not exists public.event_ticket_orders (
  id uuid primary key default gen_random_uuid(), event_id uuid not null references public.events(id) on delete restrict,
  ticket_type_id uuid not null references public.event_ticket_types(id) on delete restrict,
  buyer_id text not null, buyer_name text not null, buyer_email text not null,
  quantity integer not null check (quantity between 1 and 10), amount_subunits integer not null check (amount_subunits >= 0),
  currency text not null default 'KES' check (currency='KES'), reference text not null unique,
  status text not null default 'pending' check (status in ('pending','paid','free','failed','cancelled')),
  paystack_transaction_id text, paid_at timestamptz, created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists event_ticket_orders_buyer_idx on public.event_ticket_orders(buyer_id,created_at desc);
create index if not exists event_ticket_orders_event_idx on public.event_ticket_orders(event_id,status);

create table if not exists public.event_tickets (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references public.event_ticket_orders(id) on delete restrict,
  event_id uuid not null references public.events(id) on delete restrict,
  ticket_type_id uuid not null references public.event_ticket_types(id) on delete restrict,
  holder_id text not null, ticket_code text not null unique,
  status text not null default 'valid' check (status in ('valid','redeemed','cancelled')),
  created_at timestamptz not null default now()
);
create index if not exists event_tickets_holder_idx on public.event_tickets(holder_id,created_at desc);
create index if not exists event_tickets_event_idx on public.event_tickets(event_id,status);

alter table public.event_ticket_types enable row level security;
alter table public.event_ticket_orders enable row level security;
alter table public.event_tickets enable row level security;
revoke all on public.event_ticket_types,public.event_ticket_orders,public.event_tickets from anon,authenticated;
grant select on public.event_ticket_types to anon,authenticated;
grant select on public.event_ticket_orders,public.event_tickets to authenticated;

drop policy if exists event_ticket_types_public_read on public.event_ticket_types;
create policy event_ticket_types_public_read on public.event_ticket_types for select to anon,authenticated
using (is_active and exists(select 1 from public.events e where e.id=event_id and e.status='published'));
drop policy if exists event_ticket_orders_buyer_read on public.event_ticket_orders;
create policy event_ticket_orders_buyer_read on public.event_ticket_orders for select to authenticated
using (buyer_id=(select auth.jwt()->>'sub'));
drop policy if exists event_tickets_holder_read on public.event_tickets;
create policy event_tickets_holder_read on public.event_tickets for select to authenticated
using (holder_id=(select auth.jwt()->>'sub'));

insert into public.event_ticket_types(event_id,name,description,price_kes,quantity_total,is_default)
select e.id,'General Admission','Standard event entry',e.ticket_price_kes,null,true
from public.events e where not exists(select 1 from public.event_ticket_types t where t.event_id=e.id);

create or replace function public.reserve_event_ticket_order(
 p_event_id uuid,p_ticket_type_id uuid,p_buyer_id text,p_buyer_name text,p_buyer_email text,p_quantity integer,p_reference text
) returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_type public.event_ticket_types%rowtype; v_event public.events%rowtype; v_order public.event_ticket_orders%rowtype; v_amount integer;
begin
 if p_quantity<1 or p_quantity>10 then raise exception 'Choose between 1 and 10 tickets'; end if;
 select * into v_event from public.events where id=p_event_id and status='published' for share;
 if not found then raise exception 'This event is not available for booking'; end if;
 select * into v_type from public.event_ticket_types where id=p_ticket_type_id and event_id=p_event_id and is_active for update;
 if not found then raise exception 'This ticket type is no longer available'; end if;
 if v_type.sales_start_at is not null and now()<v_type.sales_start_at then raise exception 'Ticket sales have not opened'; end if;
 if v_type.sales_end_at is not null and now()>v_type.sales_end_at then raise exception 'Ticket sales have closed'; end if;
 if v_type.quantity_total is not null and v_type.quantity_total-v_type.quantity_sold-v_type.quantity_reserved<p_quantity then raise exception 'Not enough tickets remain for this selection'; end if;
 if v_event.is_free and v_type.price_kes<>0 then raise exception 'Ticket price does not match this free event'; end if;
 if not v_event.is_free and v_type.price_kes<=0 then raise exception 'Paid event ticket price is invalid'; end if;
 v_amount=round(v_type.price_kes*100)::integer*p_quantity;
 update public.event_ticket_types set quantity_reserved=quantity_reserved+p_quantity,updated_at=now() where id=v_type.id;
 insert into public.event_ticket_orders(event_id,ticket_type_id,buyer_id,buyer_name,buyer_email,quantity,amount_subunits,reference,status)
 values(p_event_id,p_ticket_type_id,p_buyer_id,left(trim(p_buyer_name),120),lower(trim(p_buyer_email)),p_quantity,v_amount,p_reference,'pending') returning * into v_order;
 return jsonb_build_object('order_id',v_order.id,'reference',v_order.reference,'amount_subunits',v_amount,'currency','KES','quantity',p_quantity);
end;
$$;
revoke all on function public.reserve_event_ticket_order(uuid,uuid,text,text,text,integer,text) from public,anon,authenticated;
grant execute on function public.reserve_event_ticket_order(uuid,uuid,text,text,text,integer,text) to service_role;

create or replace function public.complete_event_ticket_order(p_reference text,p_paystack_transaction_id text default null)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_order public.event_ticket_orders%rowtype; v_codes jsonb:='[]'::jsonb; v_code text; v_status text;
begin
 select * into v_order from public.event_ticket_orders where reference=p_reference for update;
 if not found then raise exception 'Ticket order not found'; end if;
 if v_order.status in ('paid','free') then
  select coalesce(jsonb_agg(ticket_code),'[]'::jsonb) into v_codes from public.event_tickets where order_id=v_order.id;
  return jsonb_build_object('success',true,'already_completed',true,'order_id',v_order.id,'ticket_codes',v_codes);
 end if;
 if v_order.status<>'pending' then raise exception 'Ticket order is not pending'; end if;
 v_status=case when v_order.amount_subunits=0 then 'free' else 'paid' end;
 update public.event_ticket_types set quantity_reserved=greatest(0,quantity_reserved-v_order.quantity),quantity_sold=quantity_sold+v_order.quantity,updated_at=now() where id=v_order.ticket_type_id;
 for i in 1..v_order.quantity loop
  v_code='CHUKA-'||upper(replace(gen_random_uuid()::text,'-',''));
  insert into public.event_tickets(order_id,event_id,ticket_type_id,holder_id,ticket_code)
  values(v_order.id,v_order.event_id,v_order.ticket_type_id,v_order.buyer_id,v_code);
  v_codes=v_codes||jsonb_build_array(v_code);
 end loop;
 update public.event_ticket_orders set status=v_status,paystack_transaction_id=p_paystack_transaction_id,paid_at=case when v_status='paid' then now() else null end,updated_at=now() where id=v_order.id;
 return jsonb_build_object('success',true,'order_id',v_order.id,'ticket_codes',v_codes,'status',v_status);
end;
$$;
revoke all on function public.complete_event_ticket_order(text,text) from public,anon,authenticated;
grant execute on function public.complete_event_ticket_order(text,text) to service_role;

create or replace function public.cancel_event_ticket_order(p_reference text,p_status text default 'failed')
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_order public.event_ticket_orders%rowtype;
begin
 if p_status not in ('failed','cancelled') then raise exception 'Invalid cancellation status'; end if;
 select * into v_order from public.event_ticket_orders where reference=p_reference for update;
 if not found then raise exception 'Ticket order not found'; end if;
 if v_order.status in ('paid','free') then return jsonb_build_object('success',true,'already_completed',true); end if;
 if v_order.status='pending' then
  update public.event_ticket_types set quantity_reserved=greatest(0,quantity_reserved-v_order.quantity),updated_at=now() where id=v_order.ticket_type_id;
  update public.event_ticket_orders set status=p_status,updated_at=now() where id=v_order.id;
 end if;
 return jsonb_build_object('success',true,'status',p_status);
end;
$$;
revoke all on function public.cancel_event_ticket_order(text,text) from public,anon,authenticated;
grant execute on function public.cancel_event_ticket_order(text,text) to service_role;
