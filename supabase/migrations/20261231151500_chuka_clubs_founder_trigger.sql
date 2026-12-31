drop trigger if exists clubs_create_founder_membership on public.clubs;
create trigger clubs_create_founder_membership after insert on public.clubs
for each row execute function public.club_create_founder_membership();
