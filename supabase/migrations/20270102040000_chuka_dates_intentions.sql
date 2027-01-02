-- Dating intention is selected by each student; "both" matches either intention.
alter table public.chuka_date_profiles
  add column if not exists relationship_intent text not null default 'both'
  check (relationship_intent in ('serious','casual','both'));

create index if not exists chuka_date_profiles_active_intent_idx
  on public.chuka_date_profiles (relationship_intent)
  where is_active = true;
