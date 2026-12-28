-- Keep the configured season fee authoritative while preserving a single successful or pending charge per registration.
alter table public.cpl_player_payments drop constraint if exists cpl_player_payments_amount_kes_check;
alter table public.cpl_player_payments drop constraint if exists cpl_player_payments_amount_subunits_check;
alter table public.cpl_player_payments add constraint cpl_player_payments_amount_kes_check check(amount_kes >= 0);
alter table public.cpl_player_payments add constraint cpl_player_payments_amount_subunits_check check(amount_subunits = amount_kes * 100);
create unique index if not exists cpl_one_active_player_payment_per_registration
on public.cpl_player_payments(registration_id) where status in ('pending','paid');
