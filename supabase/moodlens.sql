-- MoodLens accounts. Run once in the Supabase SQL editor; running it again is safe.
-- Each row belongs to one student, and the rules below let only that student
-- read, change or delete it. Journal text is never sent here.

create table if not exists public.check_ins (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  recorded_at text not null check (char_length(recorded_at) <= 32),
  record jsonb not null check (jsonb_typeof(record) = 'object' and octet_length(record::text) <= 8192),
  primary key (user_id, recorded_at)
);

-- Everything else a student's browser remembers, one row per name (e.g. their usual voice).
create table if not exists public.saved_items (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) <= 60),
  value jsonb not null check (octet_length(value::text) <= 65536),
  primary key (user_id, name)
);

alter table public.check_ins enable row level security;
alter table public.saved_items enable row level security;

revoke all on public.check_ins, public.saved_items from anon, authenticated;
grant select, insert, update, delete on public.check_ins, public.saved_items to authenticated;

drop policy if exists "own check-ins only" on public.check_ins;
create policy "own check-ins only" on public.check_ins for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "own items only" on public.saved_items;
create policy "own items only" on public.saved_items for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- "Delete my account": removes the caller's sign-in, and with it every row above.
create or replace function public.delete_my_account() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = (select auth.uid());
$$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- Anonymous totals from students who turned on "Share anonymous counts".
-- A random id and two numbers: no words, no text, no account. The site may add
-- rows and nothing else; only the project owner can read them.
create table if not exists public.usage_counts (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  anon_id uuid not null,
  check_ins integer not null check (check_ins between 1 and 1000),
  words integer not null check (words between 0 and 1000)
);
alter table public.usage_counts enable row level security;
revoke all on public.usage_counts from anon, authenticated;
grant insert (anon_id, check_ins, words) on public.usage_counts to anon;
drop policy if exists "anyone can add counts" on public.usage_counts;
create policy "anyone can add counts" on public.usage_counts for insert to anon with check (true);
