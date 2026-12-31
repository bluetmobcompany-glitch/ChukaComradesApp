-- Chuka Vibe rich direct messages and live public feed events.
alter table public.chuka_vibe_messages
  add column if not exists media_url text not null default '',
  add column if not exists media_type text not null default '';
alter table public.chuka_vibe_messages
  drop constraint if exists chuka_vibe_messages_body_check;
alter table public.chuka_vibe_messages
  add constraint chuka_vibe_messages_content_check
  check (
    (char_length(body) between 1 and 4000)
    or (body = '' and media_url <> '' and media_type in ('photo','video'))
  );

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='chuka_vibe_posts') then
      alter publication supabase_realtime add table public.chuka_vibe_posts;
    end if;
  end if;
end
$$;
