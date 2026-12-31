-- Enable RLS and explicit Data API grants for every new Clubs table.
alter table public.clubs enable row level security;
alter table public.club_memberships enable row level security;
alter table public.club_membership_applications enable row level security;
alter table public.club_leadership enable row level security;
alter table public.club_announcements enable row level security;
alter table public.club_events enable row level security;
alter table public.club_payments enable row level security;
alter table public.club_posts enable row level security;
alter table public.club_post_comments enable row level security;
alter table public.club_post_reactions enable row level security;
alter table public.club_post_poll_votes enable row level security;
alter table public.club_event_rsvps enable row level security;

grant select,insert,update on public.clubs to authenticated;
grant select,insert,update on public.club_memberships to authenticated;
grant select,insert,update on public.club_membership_applications to authenticated;
grant select,insert,update on public.club_leadership to authenticated;
grant select,insert,update on public.club_announcements to authenticated;
grant select,insert,update on public.club_events to authenticated;
grant select,insert,update,delete on public.club_posts to authenticated;
grant select,insert,delete on public.club_post_comments to authenticated;
grant select,insert,delete on public.club_post_reactions to authenticated;
grant select,insert,update,delete on public.club_post_poll_votes to authenticated;
grant select,insert,update on public.club_event_rsvps to authenticated;
revoke all on public.club_payments from anon,authenticated;
grant all on public.clubs,public.club_memberships,public.club_membership_applications,
 public.club_leadership,public.club_announcements,public.club_events,public.club_payments,
 public.club_posts,public.club_post_comments,public.club_post_reactions,
 public.club_post_poll_votes,public.club_event_rsvps to service_role;
