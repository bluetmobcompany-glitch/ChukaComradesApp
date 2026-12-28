-- Bootstrap the first CPL Chairman assignment. Firebase JWT email claims are signed by the trusted identity provider.
create table if not exists public.cpl_role_assignments (
 id uuid primary key default gen_random_uuid(),
 email text not null,
 role text not null check (role in ('chairman','treasurer','secretary','coach','player','referee')),
 active boolean not null default true,
 created_at timestamptz not null default now(),
 unique(email,role)
);
create index if not exists cpl_role_assignments_email_active_idx on public.cpl_role_assignments (lower(email),active);
alter table public.cpl_role_assignments enable row level security;
revoke all on public.cpl_role_assignments from anon,authenticated;
grant select on public.cpl_role_assignments to authenticated;
drop policy if exists cpl_role_assignments_self_read on public.cpl_role_assignments;
create policy cpl_role_assignments_self_read on public.cpl_role_assignments for select to authenticated
using (lower(email)=lower((select auth.jwt()->>'email')) and coalesce((select auth.jwt()->>'email_verified')::boolean,false)=true);
insert into public.cpl_role_assignments(email,role,active) values('bluetmobcompany@gmail.com','chairman',true)
on conflict(email,role) do update set active=true;
