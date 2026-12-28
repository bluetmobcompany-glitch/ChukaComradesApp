alter table public.cpl_seasons
  add column if not exists transfer_window_1_opens_on date,
  add column if not exists transfer_window_1_closes_on date,
  add column if not exists transfer_window_2_opens_on date,
  add column if not exists transfer_window_2_closes_on date;

update public.cpl_seasons
set transfer_window_1_opens_on = coalesce(transfer_window_1_opens_on, transfer_window_opens_on),
    transfer_window_1_closes_on = coalesce(transfer_window_1_closes_on, transfer_window_closes_on)
where transfer_window_1_opens_on is null or transfer_window_1_closes_on is null;

alter table public.cpl_seasons
  add constraint cpl_seasons_transfer_window_1_dates_check
    check (transfer_window_1_opens_on is null or transfer_window_1_closes_on is null or transfer_window_1_closes_on >= transfer_window_1_opens_on),
  add constraint cpl_seasons_transfer_window_2_dates_check
    check (transfer_window_2_opens_on is null or transfer_window_2_closes_on is null or transfer_window_2_closes_on >= transfer_window_2_opens_on);
