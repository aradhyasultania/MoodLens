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

-- Site totals: how many times each step happened each day, for everyone. No
-- words, moods, writing, accounts or ids. The site can only add to them, through
-- count_step; only people in site_owners can read them, through site_numbers.
create table if not exists public.daily_totals (
  day date not null,
  step text not null,
  total integer not null default 0,
  primary key (day, step)
);

-- Stops one person or script from inflating the totals. Each network may add to a
-- step 500 times a day. It's remembered as a scrambled code made with a random key;
-- the codes and the key are erased at the first count of the next day.
create table if not exists public.count_keys (
  day date primary key,
  key text not null default gen_random_uuid()::text
);
create table if not exists public.count_limits (
  day date not null,
  code text not null,
  times integer not null default 1,
  primary key (day, code)
);

-- What people write after the ratings: the text, the day and which question it answers.
-- kind is 'change' for "What's one thing you'd change?", or 'naming' for "What would have
-- helped you name it better?", asked when the rating didn't go up. No account, word or mood. The site can only add to them, through send_feedback;
-- only people in site_owners can read them, through site_numbers.
create table if not exists public.feedback (
  id bigint generated always as identity primary key,
  day date not null,
  message text not null check (char_length(message) between 1 and 500)
);
alter table public.feedback add column if not exists kind text not null default 'change' check (kind in ('change', 'naming'));
alter table public.feedback enable row level security;
revoke all on public.feedback from anon, authenticated;

create table if not exists public.site_owners (
  user_id uuid primary key references auth.users (id) on delete cascade
);

alter table public.daily_totals enable row level security;
alter table public.count_keys enable row level security;
alter table public.count_limits enable row level security;
alter table public.site_owners enable row level security;
revoke all on public.daily_totals, public.count_keys, public.count_limits, public.site_owners from anon, authenticated;

create or replace function public.count_step(step_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'America/New_York')::date;
  -- Set by Supabase's own network, so a visitor can't make it up.
  address text := coalesce(current_setting('request.headers', true)::json ->> 'cf-connecting-ip', 'unknown');
  visitor_code text;
begin
  -- clarity_2_4 is a rating of 2 before the check-in and 4 after it. new_ and back_ steps
  -- are how far a check-in got, on someone's first visit or a later one. stuck_ is why
  -- someone couldn't choose a word. visit_ is a tab opened during a visit.
  if step_name is null or step_name !~ '^(clarity_[1-5]_[1-5]|(new|back)_(person|start|q[1-4]|write|voice|face|wait|words|tap|lock|name|about|named)|stuck_(fit|unsure|meaning|many|skip)|words_more|visit(_(words|tools|patterns))?)$' and step_name not in ('started', 'finished', 'locked_in', 'named', 'first_check_in',
                                  'returned', 'came_back',
                                  'action_yes', 'action_little', 'action_no', 'later_yes', 'later_little', 'later_no',
                                  'ai_shown', 'ai_picked', 'ai_named_shown', 'ai_named_picked',
                                  -- Earlier questions asked right after locking in. Kept so nothing is lost.
                                  'clearer_yes', 'clearer_same', 'clearer_no',
                                  'fit_yes', 'fit_little', 'fit_no', 'helped_yes', 'helped_little', 'helped_no') then
    return;
  end if;
  delete from public.count_limits l where l.day < today;
  delete from public.count_keys k where k.day < today;
  insert into public.count_keys (day) values (today) on conflict do nothing;
  -- The step is part of the code, so one network's steps can't be joined up.
  select encode(sha256(convert_to(k.key || step_name || address, 'UTF8')), 'hex') into visitor_code
    from public.count_keys k where k.day = today;
  insert into public.count_limits as l (day, code) values (today, visitor_code)
    on conflict (day, code) do update set times = l.times + 1 where l.times < 500;
  if not found then return; end if;
  insert into public.daily_totals as t (day, step, total) values (today, step_name, 1)
    on conflict (day, step) do update set total = t.total + 1;
end;
$$;
revoke execute on function public.count_step(text) from public;
grant execute on function public.count_step(text) to anon, authenticated;

-- Saves one answer, and says whether it did. Against spam, each network can send
-- 20 a day, remembered the same way as for count_step, and everyone together 300.
create or replace function public.send_feedback(note text, kind text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'America/New_York')::date;
  address text := coalesce(current_setting('request.headers', true)::json ->> 'cf-connecting-ip', 'unknown');
  visitor_code text;
begin
  note := btrim(note, E' \t\r\n');
  if note is null or char_length(note) not between 1 and 500 then return false; end if;
  if kind is null or kind not in ('change', 'naming') then return false; end if;
  if (select count(*) from public.feedback f where f.day = today) >= 300 then return false; end if;
  delete from public.count_limits l where l.day < today;
  delete from public.count_keys k where k.day < today;
  insert into public.count_keys (day) values (today) on conflict do nothing;
  select encode(sha256(convert_to(k.key || 'feedback' || address, 'UTF8')), 'hex') into visitor_code
    from public.count_keys k where k.day = today;
  insert into public.count_limits as l (day, code) values (today, visitor_code)
    on conflict (day, code) do update set times = l.times + 1 where l.times < 20;
  if not found then return false; end if;
  insert into public.feedback (day, message, kind) values (today, note, kind);
  return true;
end;
$$;
revoke execute on function public.send_feedback(text, text) from public;
grant execute on function public.send_feedback(text, text) to anon, authenticated;

-- Without a kind, it's the general question.
create or replace function public.send_feedback(note text) returns boolean
language sql security definer set search_path = '' as $$
  select public.send_feedback(note, 'change');
$$;
revoke execute on function public.send_feedback(text) from public;
grant execute on function public.send_feedback(text) to anon, authenticated;

-- Everything the private /numbers page shows, or null for anyone but an owner.
create or replace function public.site_numbers() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'accounts', (select count(*) from auth.users u where not exists (select 1 from public.site_owners o where o.user_id = u.id)),
    'days', coalesce((select jsonb_agg(jsonb_build_object('day', t.day, 'step', t.step, 'total', t.total) order by t.day desc)
                      from public.daily_totals t), '[]'::jsonb),
    'feedback', coalesce((select jsonb_agg(jsonb_build_object('day', f.day, 'message', f.message, 'kind', f.kind) order by f.id desc)
                          from (select * from public.feedback order by id desc limit 200) f), '[]'::jsonb))
  where exists (select 1 from public.site_owners o where o.user_id = (select auth.uid()));
$$;
revoke execute on function public.site_numbers() from public, anon;
grant execute on function public.site_numbers() to authenticated;
