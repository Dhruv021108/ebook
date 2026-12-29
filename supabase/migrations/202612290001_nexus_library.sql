create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_library (
  user_id uuid not null references auth.users(id) on delete cascade,
  book_id text not null,
  status text not null default 'Want to read' check (status in ('Want to read', 'Reading', 'Finished', 'Paused')),
  progress integer not null default 0 check (progress between 0 and 100),
  favorite boolean not null default false,
  metadata jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, book_id)
);
create index if not exists user_library_recent on public.user_library (user_id, updated_at desc);

create table if not exists public.reading_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  book_id text not null,
  locator jsonb not null default '{}'::jsonb,
  percent numeric(5,2) not null default 0 check (percent between 0 and 100),
  updated_at timestamptz not null default now(),
  primary key (user_id, book_id)
);

create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  book_id text not null,
  quote text not null,
  body text not null default '',
  locator jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists notes_user_book on public.notes (user_id, book_id, created_at desc);

create table if not exists public.bookmarks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  book_id text not null,
  locator jsonb not null default '{}'::jsonb,
  label text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists bookmarks_user_book on public.bookmarks (user_id, book_id);

create table if not exists public.collections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(name) between 1 and 80),
  description text not null default '',
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create table if not exists public.collection_books (
  collection_id uuid not null references public.collections(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  book_id text not null,
  metadata jsonb not null,
  created_at timestamptz not null default now(),
  primary key (collection_id, book_id)
);

alter table public.profiles enable row level security;
alter table public.user_library enable row level security;
alter table public.reading_progress enable row level security;
alter table public.notes enable row level security;
alter table public.bookmarks enable row level security;
alter table public.collections enable row level security;
alter table public.collection_books enable row level security;

create policy "users read own profile" on public.profiles for select using (auth.uid() = id);
create policy "users insert own profile" on public.profiles for insert with check (auth.uid() = id);
create policy "users update own profile" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);
create policy "users manage own library" on public.user_library for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "users manage own progress" on public.reading_progress for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "users manage own notes" on public.notes for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "users manage own bookmarks" on public.bookmarks for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "users manage own collections" on public.collections for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "users manage own collection books" on public.collection_books for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('personal-books', 'personal-books', false, 125829120, array['application/epub+zip','application/pdf','text/plain','audio/mpeg','audio/mp4','audio/ogg','audio/wav'])
on conflict (id) do nothing;
create policy "users read own private books" on storage.objects for select using (bucket_id = 'personal-books' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "users upload own private books" on storage.objects for insert with check (bucket_id = 'personal-books' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "users update own private books" on storage.objects for update using (bucket_id = 'personal-books' and (storage.foldername(name))[1] = auth.uid()::text) with check (bucket_id = 'personal-books' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "users delete own private books" on storage.objects for delete using (bucket_id = 'personal-books' and (storage.foldername(name))[1] = auth.uid()::text);
