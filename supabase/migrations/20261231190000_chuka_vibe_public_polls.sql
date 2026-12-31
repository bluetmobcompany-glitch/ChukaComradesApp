-- Chuka Vibe public polls and non-binding student priorities poll.
create table if not exists public.chuka_vibe_polls (
  id uuid primary key default gen_random_uuid(),
  creator_id text not null,
  creator_name text not null default 'Chuka student',
  question text not null check (length(trim(question)) between 8 and 180),
  options text[] not null check (cardinality(options) between 2 and 6 and array_position(options, null) is null),
  context_label text not null default 'Campus poll',
  closes_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists chuka_vibe_polls_created_idx on public.chuka_vibe_polls(created_at desc);
alter table public.chuka_vibe_polls enable row level security;
create policy chuka_vibe_polls_public_read on public.chuka_vibe_polls for select to anon, authenticated using (true);
create policy chuka_vibe_polls_create_own on public.chuka_vibe_polls for insert to authenticated with check (creator_id = (select auth.jwt() ->> 'sub'));
create policy chuka_vibe_polls_update_own on public.chuka_vibe_polls for update to authenticated using (creator_id = (select auth.jwt() ->> 'sub')) with check (creator_id = (select auth.jwt() ->> 'sub'));
create policy chuka_vibe_polls_delete_own on public.chuka_vibe_polls for delete to authenticated using (creator_id = (select auth.jwt() ->> 'sub'));
grant select on public.chuka_vibe_polls to anon, authenticated;
grant insert, update, delete on public.chuka_vibe_polls to authenticated;

create table if not exists public.chuka_vibe_poll_votes (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.chuka_vibe_polls(id) on delete cascade,
  voter_id text not null,
  option_index integer not null check (option_index between 0 and 5),
  created_at timestamptz not null default now(),
  unique(poll_id, voter_id)
);
create index if not exists chuka_vibe_poll_votes_poll_idx on public.chuka_vibe_poll_votes(poll_id);
alter table public.chuka_vibe_poll_votes enable row level security;
create policy chuka_vibe_poll_votes_insert_own on public.chuka_vibe_poll_votes for insert to authenticated
with check (voter_id = (select auth.jwt() ->> 'sub') and exists (select 1 from public.chuka_vibe_polls p where p.id = poll_id and option_index < cardinality(p.options)));
create policy chuka_vibe_poll_votes_update_own on public.chuka_vibe_poll_votes for update to authenticated
using (voter_id = (select auth.jwt() ->> 'sub'))
with check (voter_id = (select auth.jwt() ->> 'sub') and exists (select 1 from public.chuka_vibe_polls p where p.id = poll_id and option_index < cardinality(p.options)));
create policy chuka_vibe_poll_votes_read_own on public.chuka_vibe_poll_votes for select to authenticated using (voter_id = (select auth.jwt() ->> 'sub'));
grant select, insert, update on public.chuka_vibe_poll_votes to authenticated;

create or replace view public.chuka_vibe_poll_results with (security_invoker = false) as
select poll_id, option_index, count(*)::bigint as vote_count from public.chuka_vibe_poll_votes group by poll_id, option_index;
revoke all on public.chuka_vibe_poll_results from public;
grant select on public.chuka_vibe_poll_results to anon, authenticated;

insert into public.chuka_vibe_polls (creator_id, creator_name, question, options, context_label)
select 'chuka-comrades-editorial', 'Chuka Comrades', 'Which issue should student leaders prioritise in 2027?',
  array['Student welfare & funding support','Affordable accommodation','Academic services & timetables','Campus safety','Sports & student activities'],
  '2027 STUDENT PRIORITIES · NON-BINDING OPINION POLL'
where not exists (select 1 from public.chuka_vibe_polls where question = 'Which issue should student leaders prioritise in 2027?');
