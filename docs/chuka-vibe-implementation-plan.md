# Chuka Vibe — Product Design and Implementation Plan

**Status:** Product direction approved; detailed specification for implementation  
**Repository:** `bluetmobcompany-glitch/ChukaComradesApp`  
**Application:** Existing React + Vite Chuka Comrades app  
**Primary route:** `#/chat` (existing route, presented as Chuka Vibe)

## 1. Approved product decisions

- **Experience:** Instagram-style social network, not a TikTok-only full-screen feed.
- **Audience:** One shared campus-wide community feed for all Chuka students. The first release does not split students into course-specific feeds.
- **Post types:** Videos, photos and text.
- **Application boundary:** Chuka Vibe remains inside Chuka Comrades and uses its existing Firebase Authentication and Supabase client.
- **Private messaging:** Keep private conversations and crews separate from public posts. They are not part of the public feed MVP.
- **No fabricated content:** Empty, loading and error states must be honest. Never seed fake student posts in production.

**Visibility decision: public.** Anyone on the internet may view public Chuka Vibe posts without signing in. Only authenticated, eligible Chuka student accounts may create posts or interact (like, comment, follow, save). Public viewing must not expose private account data, student portal information, private messages, saved posts, reports or notifications.

## 2. Product goals

1. Give Chuka students a simple place to share campus life.
2. Help students discover people, talent, ideas and happenings across the university.
3. Make publishing a photo, video or thought quick on a phone.
4. Create meaningful interaction through comments, likes, follows and saves.
5. Keep the experience safe through reporting, blocking and moderation.
6. Work reliably on common Android phones and variable mobile networks.

## 3. Information architecture

### Main navigation

| Destination | Purpose | MVP |
|---|---|---|
| Home | Shared campus feed | Yes |
| Discover | Search and explore posts and creators | Yes |
| Create | Publish a video, photo or text post | Yes |
| Activity | Likes, comments, follows and mentions | Phase 2 |
| Profile | Creator identity and own posts | Yes |
| Inbox | Private conversations and crews | Later, separate module |

On narrow screens, use a compact bottom navigation with Home, Discover, Create, Activity and Profile. On desktop, use a left navigation rail and a centered feed column. Do not display an Inbox control that leads to a non-functional placeholder; add it when messaging is implemented.

The existing sidebar entry labelled “Chuka Vibe” and route `#/chat` should remain compatible. Internal component and route naming can be cleaned up later without breaking existing links.

## 4. Screen and interaction design

### 4.1 Home — Campus Feed

Instagram-inspired feed cards, not full-screen swipe-only videos.

**Header**
- Chuka Vibe wordmark.
- Search shortcut.
- Activity/notification shortcut when Activity is ready.
- Create shortcut.

**Feed**
- One shared, publicly viewable campus feed.
- Initial ordering: newest first, with pagination/infinite loading.
- A post card contains creator avatar, display name, timestamp, optional campus context, content, and actions.
- Photo posts support a single image initially; multi-photo carousel support can follow without changing the post concept.
- Videos play inline with controls and muted autoplay only when appropriate; never force sound.
- Text posts use readable cards with preserved line breaks.
- Actions: Like, Comment, Share and Save.
- Post menu: Report and, for the owner, Edit/Delete.
- Show loading skeletons, retry state and a useful empty state.

**Feed rules**
- No fake posts or fake engagement counts.
- Prevent duplicate posts when loading another page.
- Preserve a student’s scroll position when returning from a profile or post detail.
- Do not autoplay every video at once.
- Respect reduced-motion preferences and data-saving behavior where practical.

### 4.2 Discover

- Search post captions and student creator display names.
- Explore popular/recent posts and creators.
- Trending topics/hashtags after basic search is stable.
- Search results show clear post type and creator.
- Empty and no-results states explain what can be searched.

Do not add a complex recommendation algorithm in the first release. Start with reliable search and a transparent recent/popular discovery view.

### 4.3 Create

A clear composer with three modes: **Photo**, **Video** and **Text**.

**Common**
- Caption/body editor.
- Preview before publishing.
- Upload/publish progress.
- Cancel and retry behavior.
- Clear validation and error messages.
- Publishing requires a signed-in student account.

**Photo**
- Image preview and remove/replace.
- Validate actual MIME type and file size.
- Multi-image carousel is a planned enhancement.

**Video**
- Video preview with playback controls.
- Validate MIME type and file size.
- Show that large videos may take time to upload.
- Initial browser upload limits should be conservative and configurable.

**Text**
- Text-only post with sensible length limit.
- Preserve line breaks.
- Optional topic/hashtag support later.

### 4.4 Activity

Phase 2 notification center:
- Someone liked your post.
- Someone commented on your post.
- Someone followed you.
- Someone mentioned you (after mentions are supported).

Notifications should link to the relevant post or profile, be deduplicated where necessary, and support read/unread state.

### 4.5 Profile

- Avatar, display name and short bio.
- Follower and following counts.
- Posts grid/list.
- Open a post from the profile.
- Follow/unfollow another student.
- Edit own profile.
- Saved posts visible only to the owner.
- Owner-only post edit/delete controls.

Use the existing Chuka student profile as the identity source. Do not create a second unrelated account system.

### 4.6 Post detail and comments

- Full post view.
- Paginated comments.
- Add/delete own comment.
- Comment author identity and timestamp.
- Report a post or comment.
- Basic anti-spam limits and input length limits.

## 5. Visual and responsive direction

- A distinctive Chuka Vibe visual identity; do not clone Instagram branding or assets.
- Instagram-like familiarity: clean white/light or dark surfaces, clear hierarchy, familiar feed cards and image-first content.
- Respect the existing Chuka Comrades theme and design tokens where possible.
- Mobile-first: one-column feed, touch-friendly controls, safe-area spacing, no horizontal overflow.
- Desktop: centered feed with restrained side rails; content remains readable rather than stretching edge-to-edge.
- Accessible labels, visible focus, semantic buttons, keyboard operation and sufficient contrast.
- Avoid large decorative animation that slows lower-end phones.

## 6. Existing repository and implementation audit

The current main branch already contains:
- `src/pages/ChukaVibePage.jsx`
- `src/pages/ChukaVibe.css`
- An App route that renders ChukaVibePage at `#/chat`.
- A sidebar item labelled Chuka Vibe.
- `src/lib/supabase.js`, which configures Supabase JS to use the Firebase user's ID token.
- A foundation migration named `20261230223000_chuka_vibe_foundation.sql`.
- An earlier version of this plan.

Current page capabilities are incomplete:
- Basic post fetch, text/photo/video publishing and inline video playback exist.
- Discover currently searches only caption and author name.
- Likes are local React state and are not persisted.
- Comments, follows, saves, activity notifications, moderation and complete creator profiles are not implemented.
- Inbox is a placeholder, not a working messaging feature.

Do not rewrite the whole application or replace the authentication system. Extend the existing page and data foundation incrementally.

## 7. Data model direction

Keep existing `public.chuka_vibe_posts` data compatible. Use additive migrations and inspect the live schema before applying changes.

Proposed tables:

| Table | Purpose |
|---|---|
| `chuka_vibe_posts` | Author, type, caption, status, timestamps and primary post metadata |
| `chuka_vibe_media` | One or more media objects per post, order, MIME type, dimensions/duration and storage path |
| `chuka_vibe_likes` | One like per user per post |
| `chuka_vibe_comments` | Comments and soft-delete/moderation state |
| `chuka_vibe_follows` | Follower/followed user relationship |
| `chuka_vibe_saves` | Private saved-post relationship |
| `chuka_vibe_reports` | Reports of posts/comments and review status |
| `chuka_vibe_notifications` | Activity notification recipient, actor, type, target and read state |
| `chuka_vibe_blocks` | User block relationships |

Identity columns must match the existing Firebase UID model: text IDs referencing `public.profiles(id)` where that FK is compatible with the live schema. The current Supabase client passes the Firebase ID token; RLS should validate the trusted JWT subject with `auth.jwt()->>'sub'`. Do not use `auth.uid()` where it would attempt to cast Firebase text UIDs to UUID.

Recommended constraints and indexes:
- Unique (post_id, user_id) for likes and saves.
- Unique (follower_id, followed_id), and reject self-follow.
- Index feed queries by status and created_at.
- Index comments by post_id and created_at.
- Index notifications by recipient and created_at.
- Use foreign keys and cascading behavior deliberately; preserve moderation/audit needs.

## 8. Media storage and security

The existing migration configures the `chuka-vibe` bucket as public and uses public URLs. Public viewing is now an explicit product decision, so public media delivery may be retained for published posts. However, uploads and mutations must remain authenticated and owner-scoped. Never place private media in this public bucket. If private media is introduced later, store it separately in a private bucket and use signed access.

Before broad release:
1. Inspect the live bucket and existing media paths before changing anything.
2. Plan a safe transition to a private bucket or private access model; do not break already published posts.
3. Use public reads only for media explicitly attached to published public posts. Keep upload, update and delete operations authenticated and owner-scoped.
4. Restrict uploads to the owner's UID folder.
5. Enforce allowed MIME types and file-size limits in Storage and client validation.
6. Prevent users from updating/deleting another student's files.
7. Clean up an uploaded object if its database post insert fails.
8. Do not expose service-role credentials in the browser.

RLS:
- Public, published posts and their approved public media can be read without signing in.
- Only signed-in eligible Chuka accounts can create posts or interact (like, comment, follow).
- A user can insert/update/delete only their own posts.
- Likes, comments, follows, saves and notifications enforce ownership.
- Saved posts and personal notification data are private to their owner; never expose them through public feed queries.
- Public profile fields must be explicitly allow-listed; do not expose student IDs, email addresses, phone numbers, portal/finance/academic records or other private profile fields.
- Reports are not publicly readable.
- Blocked users should not be able to interact with the blocker; define visibility behavior consistently.
- Hidden, deleted or under-review content must not appear in normal feeds.
- Test with at least two student accounts and a signed-out session.

The existing Firebase UID is text and must be used consistently in policies. Do not assume a standard Supabase Auth UUID.

## 9. Feed performance and scale

- Fetch a small first page (for example 10–15 posts), then paginate using a stable cursor.
- Avoid loading full-size video files in the feed before needed.
- Use thumbnails/poster images for video cards where available.
- Lazy-load images and defer video loading.
- Select only required fields instead of `select('*')` in production feed queries.
- Add database indexes based on actual query plans.
- Avoid N+1 queries for author profiles and interaction counts.
- Consider cached/aggregated counts only after real usage demonstrates the need.
- Supabase Storage can support an MVP, but does not provide a complete social-video transcoding/adaptive bitrate pipeline. Evaluate Cloudflare Stream, Mux or another dedicated video service before heavy video growth. Do not add a paid video service until cost and demand justify it.

## 10. Safety and community operations

Before public rollout:
- Report post/comment.
- Block user.
- Delete own post/comment.
- Admin moderation queue with pending, hidden, rejected and restored states.
- Basic rate limits for posting, comments and follows.
- Validate and sanitize text; never render user HTML.
- Clear community guidelines and privacy reporting path.
- Prevent private contact details or sensitive student information from being exposed by default.
- Establish retention and deletion behavior for removed posts and media.

## 11. Delivery plan

### Phase 0 — Product and data foundation
- Confirm this specification.
- Audit live schema, migration history, Storage bucket and RLS.
- Update the current plan and create an implementation branch.
- No production schema changes until the audit is complete.

### Phase 1 — Core Instagram-style feed
- Refine responsive Home feed and post cards.
- Make text/photo/video create flow reliable.
- Add robust loading, empty, error and upload states.
- Add pagination and media lazy loading.
- Make the shared feed student-authenticated.
- Preserve existing `#/chat` route and Chuka Comrades navigation.

### Phase 2 — Real social interactions
- Persist likes.
- Add comments and post detail.
- Add follow/unfollow and creator profiles.
- Add saved posts.
- Add Activity notifications.
- Add reporting/blocking and moderation controls before broad rollout.

### Phase 3 — Discover and creator experience
- Improve search and filters.
- Add hashtags/topics and trending.
- Add profile editing and creator discovery.
- Introduce photo carousels.
- Improve video thumbnails and media delivery.

### Phase 4 — Inbox and crews
- Build private one-to-one/group conversations, read state and realtime updates.
- Build crew creation, membership and crew conversations/support interactions.
- Keep all private content separate from public Vibe posts.

### Phase 5 — Scale and quality
- Measure feed load time, upload failure rate and media bandwidth.
- Add dedicated video processing only if justified.
- Load-test database and storage behavior.
- Improve moderation operations and abuse prevention.

## 12. Acceptance criteria

- `#/chat` continues to open Chuka Vibe.
- Anyone can view the same published campus-wide feed without signing in; only eligible Chuka students can publish and interact.
- A signed-in student can publish video, photo and text posts.
- Posts persist across devices and sessions.
- Likes, comments, follows and saves persist across devices and sessions.
- A student cannot edit/delete another student's post.
- A signed-out visitor can view published public posts and approved public profile fields, but cannot publish or interact.
- A signed-out visitor cannot access private profile data, saved posts, notifications, reports, messages or student portal information.
- Student media follows the intended access policy.
- Deleted, hidden and reported content is handled consistently.
- Feed pagination does not duplicate or skip posts under normal use.
- The experience works on small mobile screens and desktop.
- Existing Chuka Comrades modules, authentication and profile setup remain intact.
- Database migrations and RLS are tested before production rollout.

## 13. Out of scope for the first release

- 24-hour stories.
- Live streaming.
- Direct messaging and crew chat.
- Algorithmic personalized ranking.
- Creator monetization.
- Advanced video editing/effects.
- Public anonymous access to student content.

These can be reconsidered after the core campus feed is stable and students are using it.
