-- Restrict Chuka Dates to registered students with a completed student profile.
create or replace function public.chuka_dates_is_student(p_user_id text)
returns boolean language sql stable security definer set search_path=public as $$
  select exists (
    select 1 from public.profiles p
    where p.id = p_user_id
      and nullif(trim(p.registration_number), '') is not null
      and nullif(trim(p.class_course), '') is not null
  );
$$;
revoke all on function public.chuka_dates_is_student(text) from public;
grant execute on function public.chuka_dates_is_student(text) to authenticated;

drop policy if exists chuka_dates_profile_insert on public.chuka_date_profiles;
create policy chuka_dates_profile_insert on public.chuka_date_profiles
for insert to authenticated
with check (user_id = (select auth.jwt()->>'sub') and public.chuka_dates_is_student(user_id));

drop policy if exists chuka_dates_profile_update on public.chuka_date_profiles;
create policy chuka_dates_profile_update on public.chuka_date_profiles
for update to authenticated
using (user_id = (select auth.jwt()->>'sub') and public.chuka_dates_is_student(user_id))
with check (user_id = (select auth.jwt()->>'sub') and public.chuka_dates_is_student(user_id));

drop policy if exists chuka_dates_profile_read on public.chuka_date_profiles;
create policy chuka_dates_profile_read on public.chuka_date_profiles
for select to authenticated
using (
  public.chuka_dates_is_student(user_id)
  and (is_active or user_id = (select auth.jwt()->>'sub'))
  and not exists (
    select 1 from public.chuka_date_blocks b
    where (b.blocker_id = (select auth.jwt()->>'sub') and b.blocked_id = user_id)
       or (b.blocker_id = user_id and b.blocked_id = (select auth.jwt()->>'sub'))
  )
);

drop policy if exists chuka_dates_swipe_write on public.chuka_date_swipes;
create policy chuka_dates_swipe_write on public.chuka_date_swipes
for insert to authenticated
with check (
  swiper_id = (select auth.jwt()->>'sub')
  and public.chuka_dates_is_student(swiper_id)
  and public.chuka_dates_is_student(target_id)
  and exists (select 1 from public.chuka_date_profiles p where p.user_id = target_id and p.is_active)
  and not exists (
    select 1 from public.chuka_date_blocks b
    where (b.blocker_id = swiper_id and b.blocked_id = target_id)
       or (b.blocker_id = target_id and b.blocked_id = swiper_id)
  )
);

create or replace function public.chuka_dates_open_chat(p_other_user_id text)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_me text := auth.jwt()->>'sub'; v_id uuid;
begin
 if v_me is null or p_other_user_id is null or v_me=p_other_user_id then
   raise exception 'Invalid chat participants';
 end if;
 if not public.chuka_dates_is_student(v_me) or not public.chuka_dates_is_student(p_other_user_id) then
   raise exception 'Chuka Dates is available to registered Chuka University students only';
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
