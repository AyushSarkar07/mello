-- Keepsake schema. Run once in the Supabase SQL editor.
-- The app talks to Supabase only from the server, with the service-role key.
-- Row Level Security is on with no policies, so the anon/public key can read nothing.

create table if not exists public.gifts (
  id              uuid primary key,
  slug            text not null unique,
  edit_token      text not null,
  recipient_name  text not null,
  occasion        text not null default '',
  relationship    text not null default '',
  questionnaire   jsonb not null,
  content         jsonb,
  content_source  text check (content_source in ('ai', 'draft')),
  published       boolean not null default false,
  reveal_at       timestamptz,
  passcode_hash   text,
  -- passcode lockout: wrong guesses in a row, and when guessing may resume
  unlock_failures      integer not null default 0,
  unlock_locked_until  timestamptz,
  -- a one-way hash of the creator's network address, to limit how many gifts one source makes per hour
  creator_key     text,
  -- retention clock: last time the recipient opened it or the creator visited the studio
  last_opened_at  timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table if not exists public.photos (
  id                 uuid primary key,
  gift_id            uuid not null references public.gifts(id) on delete cascade,
  storage_path       text not null unique,
  original_filename  text not null default '',
  mime_type          text not null,
  user_description   text not null default '',
  display_order      integer not null default 0,
  ai_caption         text not null default '',
  width              integer,
  height             integer,
  created_at         timestamptz not null default now()
);

create index if not exists photos_gift_id_idx on public.photos (gift_id, display_order);

alter table public.gifts  enable row level security;
alter table public.photos enable row level security;

-- Private bucket: photos are only ever streamed through the app's own access checks.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
-- 25 MB per file (videos upload straight to storage, so storage enforces the limit; photos are shrunk first).
values ('gift-photos', 'gift-photos', false, 26214400, array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime', 'video/webm', 'audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/x-m4a', 'audio/wav', 'audio/ogg'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create index if not exists gifts_creator_key_idx on public.gifts (creator_key, created_at);
create index if not exists gifts_abandoned_idx on public.gifts (created_at) where content is null;
create index if not exists gifts_last_opened_idx on public.gifts (coalesce(last_opened_at, updated_at)) where published;
create index if not exists gifts_unpublished_idx on public.gifts (updated_at) where not published and content is not null;
