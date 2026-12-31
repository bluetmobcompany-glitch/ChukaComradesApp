create index if not exists club_announcements_club_idx on public.club_announcements(club_id,created_at desc);
create index if not exists club_events_club_idx on public.club_events(club_id,starts_at);
create index if not exists club_post_comments_club_idx on public.club_post_comments(club_id);
create index if not exists club_post_reactions_club_idx on public.club_post_reactions(club_id);
create index if not exists club_post_poll_votes_club_idx on public.club_post_poll_votes(club_id);
revoke all on public.club_payments from anon,authenticated;
