-- Chuka House Connect: semester subscription
-- Students pay KSh 300 per active semester through the existing Paystack TEST configuration.
-- Only the server-side Edge Function (service_role) can read/write these records.

create table if not exists public.hostel_semesters (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 2 and 100),
  start_date date not null,
  end_date date not null,
  is_active boolean not null default false,
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date)
);
create unique index if not exists hostel_semesters_one_active_idx
  on public.hostel_semesters (is_active) where is_active = true;

create table if not exists public.hostel_subscription_payments (
  id uuid primary key default gen_random_uuid(),
  student_id text not null references public.student_profiles(id) on delete cascade,
  semester_id uuid not null references public.hostel_semesters(id),
  amount_kes integer not null default 300 check (amount_kes = 300),
  currency text not null default 'KES' check (currency = 'KES'),
  status text not null default 'pending' check (status in ('pending','paid','failed')),
  paystack_reference text not null unique,
  authorization_url text,
  gateway_transaction_id text,
  gateway_response jsonb,
  created_at timestamptz not null default now(),
  verified_at timestamptz
);
create index if not exists hostel_subscription_payments_student_semester_idx
  on public.hostel_subscription_payments(student_id, semester_id, created_at desc);

create table if not exists public.hostel_student_subscriptions (
  id uuid primary key default gen_random_uuid(),
  student_id text not null references public.student_profiles(id) on delete cascade,
  semester_id uuid not null references public.hostel_semesters(id),
  payment_id uuid not null unique references public.hostel_subscription_payments(id),
  amount_kes integer not null default 300 check (amount_kes = 300),
  status text not null default 'active' check (status in ('active','revoked')),
  paid_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique(student_id, semester_id)
);
create index if not exists hostel_student_subscriptions_semester_idx
  on public.hostel_student_subscriptions(semester_id, status);

alter table public.hostel_semesters enable row level security;
alter table public.hostel_subscription_payments enable row level security;
alter table public.hostel_student_subscriptions enable row level security;
revoke all on public.hostel_semesters from anon, authenticated;
revoke all on public.hostel_subscription_payments from anon, authenticated;
revoke all on public.hostel_student_subscriptions from anon, authenticated;
grant all on public.hostel_semesters to service_role;
grant all on public.hostel_subscription_payments to service_role;
grant all on public.hostel_student_subscriptions to service_role;

create or replace function public.activate_hostel_semester(p_semester_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.hostel_semesters s where s.id = p_semester_id) then
    raise exception 'Semester not found';
  end if;
  update public.hostel_semesters set is_active = false, updated_at = now() where is_active = true;
  update public.hostel_semesters set is_active = true, updated_at = now() where id = p_semester_id;
end;
$$;
revoke all on function public.activate_hostel_semester(uuid) from public, anon, authenticated;
grant execute on function public.activate_hostel_semester(uuid) to service_role;
