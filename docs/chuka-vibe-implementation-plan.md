# Chuka Vibe implementation plan

## Product decision

Chuka Vibe replaces the legacy Chuka Chat destination as the public social-discovery surface inside Chuka Comrades. It supports short videos and photo/text posts. Private conversations and crews belong in a separate Inbox area; they are a new implementation because the current repository has no chat screen or messaging/crew tables to migrate.

## Existing application

- React 18 + Vite single-page app.
- Firebase Authentication.
- Supabase JS client obtains the current Firebase ID token through `accessToken`.
- Supabase PostgreSQL stores student profiles in `public.profiles`, whose primary key is the Firebase UID stored as text.
- Existing `#/chat` navigation link has no dedicated route and currently falls through to the generic app landing content.
- No existing Vibe, chat, message, conversation, or crew tables were found in the public schema.

## Navigation

- Vibe: default destination for the old Chat navigation entry.
- Discover: searchable/trending posts and student creators.
- Create: publish a short video, photo, or text post.
- Inbox: private conversations (separate implementation).
- Profile: creator profile, posts, follows, saved posts and settings.

Other Chuka Comrades routes and modules must remain unchanged.

## Vibe MVP

1. Vertical, swipeable video feed with playback controls, captions, creator identity, like, comment, share, save and report actions.
2. Photo and text posts in the same feed, with a clear post-type presentation.
3. Following feed and discovery feed.
4. Create flow with caption, media preview, upload progress, and validation.
5. Student creator profiles and follow/unfollow.
6. Comment threads and reporting/blocking controls.
7. Mobile-first layout and accessible keyboard controls.

## Proposed data model

- `vibe_posts`: author, post type (video/photo/text), caption, media path and metadata, publication/moderation status, timestamps.
- `vibe_post_likes`: one like per user per post.
- `vibe_comments`: post, author, body, timestamps and soft deletion.
- `vibe_follows`: follower/followed student pair.
- `vibe_saves`: saved posts.
- `vibe_reports`: reporter, target post/comment, reason, moderation status.
- Future Inbox: conversations, conversation members, messages, read receipts.
- Future Crews: crews, memberships, crew posts/messages and support requests.

All student identity columns use text Firebase UIDs and reference `public.profiles(id)`. Policies must use the trusted Firebase JWT subject claim (`auth.jwt()->>'sub'`), not `auth.uid()` (which casts to UUID).

## Media and security

- Initial MVP can use a dedicated private Supabase Storage bucket for student media, with per-user upload paths and authenticated reads. Apply explicit Storage RLS policies.
- Enforce image/video MIME types and conservative upload limits in both client and bucket configuration.
- Supabase Storage is acceptable for an MVP, but it does not provide TikTok-grade transcoding/adaptive bitrate delivery. Evaluate a dedicated video service (for example Cloudflare Stream or Mux) before large-scale launch.
- Feed and profile reads should be limited to signed-in Chuka student accounts. Users may create, edit and delete only their own posts. Likes, saves, comments, follows and reports must enforce ownership in RLS.
- Add reporting, blocking, moderation states and rate limits before broad launch. Hidden/removed content must not appear in feeds.

## Delivery phases

### Phase 1 — Vibe foundation
- Add a dedicated Vibe route and mobile-first shell.
- Replace the Chat label/destination with Chuka Vibe.
- Add feed tabs and create entry point.
- Do not show fabricated posts; show a useful empty state until real records exist.

### Phase 2 — Supabase and media
- Add reviewed schema migration and private media bucket.
- Implement upload, feed retrieval, likes, comments, follows and saves.
- Verify Firebase JWT/RLS behavior using real signed-in and signed-out sessions.

### Phase 3 — Inbox and crews
- Build one-to-one and group conversations, unread counts and realtime updates.
- Build crew creation, membership and crew-specific interactions.
- Keep these separate from the public Vibe feed.

### Phase 4 — Discovery and scale
- Add ranking, hashtags, trending, creator recommendations and moderation tools.
- Evaluate dedicated video transcoding/CDN before growth.

## Acceptance criteria

- `#/chat` opens Chuka Vibe on mobile and desktop.
- Video, photo and text posts are represented without fake content.
- Signed-out visitors cannot publish or access student-only feed data.
- A student can only edit/delete their own content.
- Existing app modules, authentication and student profile setup continue working.
- Storage and database policies are tested before production release.
