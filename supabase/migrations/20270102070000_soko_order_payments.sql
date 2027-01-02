create table if not exists public.soko_order_payments(
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null unique references public.soko_orders(id) on delete cascade,
 customer_id text not null, owner_id text not null,
 reference text not null unique,
 amount_subunits bigint not null check(amount_subunits>0),
 currency text not null default 'KES' check(currency='KES'),
 status text not null default 'pending' check(status in ('pending','paid','failed')),
 authorization_url text, access_code text, paid_at timestamptz,
 created_at timestamptz not null default now()
);
alter table public.soko_order_payments enable row level security;
revoke all on public.soko_order_payments from anon,authenticated;
grant select on public.soko_order_payments to authenticated;
grant all on public.soko_order_payments to service_role;
drop policy if exists soko_order_payments_participant_read on public.soko_order_payments;
create policy soko_order_payments_participant_read on public.soko_order_payments for select to authenticated
using(customer_id=(select auth.jwt()->>'sub') or owner_id=(select auth.jwt()->>'sub'));

create or replace function public.complete_soko_order_payment(p_reference text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_payment public.soko_order_payments%rowtype;
begin
 select * into v_payment from public.soko_order_payments where reference=p_reference for update;
 if not found then raise exception 'Order payment not found'; end if;
 if v_payment.status='paid' then return jsonb_build_object('success',true,'already_completed',true,'order_id',v_payment.order_id); end if;
 if v_payment.status<>'pending' then raise exception 'Order payment is not pending'; end if;
 update public.soko_order_payments set status='paid',paid_at=coalesce(paid_at,now()) where id=v_payment.id;
 update public.soko_orders set payment_status='paid',updated_at=now() where id=v_payment.order_id;
 return jsonb_build_object('success',true,'order_id',v_payment.order_id);
end; $$;
revoke all on function public.complete_soko_order_payment(text) from public,anon,authenticated;
grant execute on function public.complete_soko_order_payment(text) to service_role;
