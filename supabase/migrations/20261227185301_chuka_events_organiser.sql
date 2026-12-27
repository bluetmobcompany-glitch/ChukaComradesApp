-- Chuka Events organiser publishing and KSh 200 free-event activation.
alter table public.events drop constraint if exists events_status_check;
alter table public.events add constraint events_status_check check(status in ('draft','pending_payment','published','cancelled','completed','suspended'));
create policy events_owner_read on public.events for select to authenticated using(owner_id=(select auth.jwt()->>'sub'));
grant select on public.events to anon,authenticated;

create table if not exists public.event_payments(
 id uuid primary key default gen_random_uuid(),
 event_id uuid not null references public.events(id) on delete cascade,
 owner_id text not null,
 payment_type text not null check(payment_type='free_event_activation'),
 reference text not null unique,
 amount_subunits integer not null check(amount_subunits>0),
 currency text not null default 'KES' check(currency='KES'),
 status text not null default 'pending' check(status in ('pending','paid','failed')),
 authorization_url text,
 access_code text,
 paid_at timestamptz,
 created_at timestamptz not null default now(),
 unique(event_id,payment_type)
);
create index if not exists event_payments_owner_idx on public.event_payments(owner_id,created_at desc);
alter table public.event_payments enable row level security;
revoke all on public.event_payments from anon,authenticated;
grant all on public.event_payments to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('event-posters','event-posters',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=true,file_size_limit=5242880,allowed_mime_types=array['image/jpeg','image/png','image/webp'];
create policy "Public can view event posters" on storage.objects for select to public using(bucket_id='event-posters');
create policy "Event organisers upload own posters" on storage.objects for insert to authenticated with check(
 bucket_id='event-posters' and (storage.foldername(name))[1]=(select auth.jwt()->>'sub')
 and (select auth.jwt()->>'iss')='https://securetoken.google.com/chuka-comrades-app'
 and (select auth.jwt()->>'aud')='chuka-comrades-app');
create policy "Event organisers update own posters" on storage.objects for update to authenticated using(
 bucket_id='event-posters' and (storage.foldername(name))[1]=(select auth.jwt()->>'sub')
 and (select auth.jwt()->>'iss')='https://securetoken.google.com/chuka-comrades-app'
 and (select auth.jwt()->>'aud')='chuka-comrades-app') with check(
 bucket_id='event-posters' and (storage.foldername(name))[1]=(select auth.jwt()->>'sub')
 and (select auth.jwt()->>'iss')='https://securetoken.google.com/chuka-comrades-app'
 and (select auth.jwt()->>'aud')='chuka-comrades-app');
create policy "Event organisers delete own posters" on storage.objects for delete to authenticated using(
 bucket_id='event-posters' and (storage.foldername(name))[1]=(select auth.jwt()->>'sub')
 and (select auth.jwt()->>'iss')='https://securetoken.google.com/chuka-comrades-app'
 and (select auth.jwt()->>'aud')='chuka-comrades-app');

create or replace function public.complete_event_activation_payment(p_reference text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_payment public.event_payments%rowtype; v_event_status text;
begin
 select * into v_payment from public.event_payments where reference=p_reference for update;
 if not found then raise exception 'Payment reference not found'; end if;
 if v_payment.status='paid' then return jsonb_build_object('success',true,'already_completed',true,'event_id',v_payment.event_id); end if;
 if v_payment.status<>'pending' then raise exception 'Payment is not pending'; end if;
 select status into v_event_status from public.events where id=v_payment.event_id for update;
 if not found then raise exception 'Event not found'; end if;
 if v_event_status not in ('pending_payment','published') then raise exception 'Event cannot be activated'; end if;
 update public.event_payments set status='paid',paid_at=now() where id=v_payment.id;
 update public.events set status='published',updated_at=now() where id=v_payment.event_id and status='pending_payment';
 return jsonb_build_object('success',true,'event_id',v_payment.event_id);
end; $$;
revoke all on function public.complete_event_activation_payment(text) from public,anon,authenticated;
grant execute on function public.complete_event_activation_payment(text) to service_role;
