-- Public comments are reply-posts attached to their parent post.
alter table public.chuka_vibe_posts
  add column if not exists reply_to_id uuid references public.chuka_vibe_posts(id) on delete cascade;
create index if not exists chuka_vibe_posts_reply_to_idx
  on public.chuka_vibe_posts(reply_to_id, created_at asc);
