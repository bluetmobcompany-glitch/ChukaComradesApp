-- Chuka Dates: safety controls and private conversations for mutual matches.
create table if not exists public.chuka_date_blocks (
  blocker_id text not null,
  blocked_id text not null,
  created_at timestamptz not null default now(),
  primary key(blocker_id, blocked_id),
  check(blocker_id <> blocked_id)
);
create table if not exists public.chuka_date_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id text not null,
  reported_id text not null,
  reason text not null check(char_length(trim(reason)) between 3 and 1000),
  status text not null default 'open' check(status in ('open','reviewing','resolved','dismissed')),
  created_at timestamptz not null default now(),
  check(reporter_id <> reported_id)
);
create table if not exists public.chuka_date_conversations (
  id uuid primary key default gen_random_uuid(),
  user_a_id text not null,
  user_b_id text not null,
  created_at timestamptz not null default now(),
  unique(user_a_id,user_b_id),
  check(user_a_id < user_b_id)
);
create table if not exists public.chuka_date_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.chuka_date_conversations(id) on delete cascade,
  sender_id text not null,
  body text not null check(char_length(trim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);
alter table public.chuka_date_blocks enable row level security;
alter table public.chuka_date_reports enable row level security;
alter table public.chuka_date_conversations enable row level security;
alter table public.chuka_date_messages enable row level security;
drop policy if exists chuka_dates_profile_read on public.chuka_date_profiles;
create policy chuka_dates_profile_read on public.chuka_date_profiles for select to authenticated
using ((is_active or user_id=(select auth.jwt()->>'sub'))
and not exists(select 1 from public.chuka_date_blocks b where
 (b.blocker_id=(select auth.jwt()->>'sub') and b.blocked_id=user_id)
 or (b.blocker_id=user_id and b.blocked_id=(select auth.jwt()->>'sub'))));
drop policy if exists chuka_dates_swipe_write on public.chuka_date_swipes;
create policy chuka_dates_swipe_write on public.chuka_date_swipes for insert to authenticated
with check(swiper_id=(select auth.jwt()->>'sub')
and exists(select 1 from public.chuka_date_profiles p where p.user_id=target_id and p.is_active)
and not exists(select 1 from public.chuka_date_blocks b where
 (b.blocker_id=swiper_id and b.blocked_id=target_id)
 or (b.blocker_id=target_id and b.blocked_id=swiper_id)));
create policy chuka_dates_block_read on public.chuka_date_blocks for select to authenticated using(blocker_id=(select auth.jwt()->>'sub'));
create policy chuka_dates_block_insert on public.chuka_date_blocks for insert to authenticated with check(blocker_id=(select auth.jwt()->>'sub'));
create policy chuka_dates_block_delete on public.chuka_date_blocks for delete to authenticated using(blocker_id=(select auth.jwt()->>'sub'));
create policy chuka_dates_report_insert on public.chuka_date_reports for insert to authenticated with check(reporter_id=(select auth.jwt()->>'sub'));
create policy chuka_dates_report_read on public.chuka_date_reports for select to authenticated using(reporter_id=(select auth.jwt()->>'sub'));
create policy chuka_dates_conversation_read on public.chuka_date_conversations for select to authenticated using((select auth.jwt()->>'sub') in(user_a_id,user_b_id));
create policy chuka_dates_message_read on public.chuka_date_messages for select to authenticated using(exists(
 select 1 from public.chuka_date_conversations c where c.id=conversation_id
 and (select auth.jwt()->>'sub') in(c.user_a_id,c.user_b_id)
 and not exists(select 1 from public.chuka_date_blocks b where
 (b.blocker_id=c.user_a_id and b.blocked_id=c.user_b_id)
 or (b.blocker_id=c.user_b_id and b.blocked_id=c.user_a_id))));
create policy chuka_dates_message_insert on public.chuka_date_messages for insert to authenticated with check(
 sender_id=(select auth.jwt()->>'sub') and exists(
 select 1 from public.chuka_date_conversations c where c.id=conversation_id
 and (select auth.jwt()->>'sub') in(c.user_a_id,c.user_b_id)
 and not exists(select 1 from public.chuka_date_blocks b where
 (b.blocker_id=c.user_a_id and b.blocked_id=c.user_b_id)
 or (b.blocker_id=c.user_b_id and b.blocked_id=c.user_a_id))));
grant select,insert,delete on public.chuka_date_blocks to authenticated;
grant select,insert on public.chuka_date_reports to authenticated;
grant select on public.chuka_date_conversations to authenticated;
grant select,insert on public.chuka_date_messages to authenticated;
create or replace function public.chuka_dates_mutual_like() returns trigger
language plpgsql security definer set search_path=public as $$
begin
 if (select auth.jwt()->>'sub') is distinct from new.swiper_id then
   raise exception 'Not authorised to create a match for another user';
 end if;
 if new.decision='like'
 and not exists(select 1 from public.chuka_date_blocks b where
   (b.blocker_id=new.swiper_id and b.blocked_id=new.target_id)
   or (b.blocker_id=new.target_id and b.blocked_id=new.swiper_id))
 and exists(select 1 from public.chuka_date_swipes s where s.swiper_id=new.target_id
   and s.target_id=new.swiper_id and s.decision='like') then
   insert into public.chuka_date_matches(user_a_id,user_b_id)
   values(least(new.swiper_id,new.target_id),greatest(new.swiper_id,new.target_id))
   on conflict(user_a_id,user_b_id) do nothing;
 end if;
 return new;
end; $$;
create or replace function public.chuka_dates_open_chat(p_other_user_id text)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_me text := auth.jwt()->>'sub'; v_id uuid;
begin
 if v_me is null or p_other_user_id is null or v_me=p_other_user_id then
   raise exception 'Invalid chat participants';
 end if;
 if not exists(select 1 from public.chuka_date_matches m where
   m.user_a_id=least(v_me,p_other_user_id) and m.user_b_id=greatest(v_me,p_other_user_id)) then
   raise exception 'A mutual match is required to chat';
 end if;
 if exists(select 1 from public.chuka_date_blocks b where
   (b.blocker_id=v_me and b.blocked_id=p_other_user_id)
   or (b.blocker_id=p_other_user_id and b.blocked_id=v_me)) then
   raise exception 'Chat unavailable';
 end if;
 insert into public.chuka_date_conversations(user_a_id,user_b_id)
 values(least(v_me,p_other_user_id),greatest(v_me,p_other_user_id))
 on conflict(user_a_id,user_b_id) do update set user_a_id=excluded.user_a_id
 returning id into v_id;
 return v_id;
end; $$;
revoke all on function public.chuka_dates_open_chat(text) from public;
grant execute on function public.chuka_dates_open_chat(text) to authenticated;
