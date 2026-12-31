-- ════════════════════════════════════════════════════════════════════════════
--  Catchment: accounts and cloud saves
--  Run this once in your Supabase project (SQL editor → New query → Run).
--  Each player can read and write only their own rows (row-level security).
-- ════════════════════════════════════════════════════════════════════════════

-- The player's record (XP, entries, sites finished) and best result per site
create table if not exists public.player_state (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  username   text,
  record     jsonb not null default '{}'::jsonb,
  progress   jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- One save slot per site
create table if not exists public.game_saves (
  user_id    uuid not null references auth.users (id) on delete cascade,
  level_id   text not null,
  scenario   text,
  year       integer,
  payload    jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, level_id)
);

alter table public.player_state enable row level security;
alter table public.game_saves   enable row level security;

drop policy if exists "read own state"   on public.player_state;
drop policy if exists "insert own state" on public.player_state;
drop policy if exists "update own state" on public.player_state;
create policy "read own state"   on public.player_state for select using (auth.uid() = user_id);
create policy "insert own state" on public.player_state for insert with check (auth.uid() = user_id);
create policy "update own state" on public.player_state for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "read own saves"   on public.game_saves;
drop policy if exists "insert own saves" on public.game_saves;
drop policy if exists "update own saves" on public.game_saves;
drop policy if exists "delete own saves" on public.game_saves;
create policy "read own saves"   on public.game_saves for select using (auth.uid() = user_id);
create policy "insert own saves" on public.game_saves for insert with check (auth.uid() = user_id);
create policy "update own saves" on public.game_saves for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "delete own saves" on public.game_saves for delete using (auth.uid() = user_id);
