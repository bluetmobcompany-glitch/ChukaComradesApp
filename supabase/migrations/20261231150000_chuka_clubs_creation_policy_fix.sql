drop policy if exists clubs_owner_insert on public.clubs;
create policy clubs_owner_insert on public.clubs for insert to authenticated
with check(owner_id=(select auth.jwt()->>'sub') and owner_user_id=(select auth.jwt()->>'sub')
 and status='active' and membership_fee_type='free' and membership_fee_kes=0);
