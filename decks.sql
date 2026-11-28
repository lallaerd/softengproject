create table decks (
  deck_id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  query text not null default '',
  priority text not null default 'All',
  min_understanding int2 not null default 0,
  max_understanding int2 not null default 100
);
alter table decks enable row level security;
create policy "users manage their own decks" on decks for all to authenticated
using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
