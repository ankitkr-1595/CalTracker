-- CalTracker: a daily allowance of AI estimates per user, so the server's AI key
-- can't be spent by unauthenticated or runaway callers.

create table public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null default current_date,
  count int not null default 1,
  primary key (user_id, day)
);

-- RLS on with no policies: only the function below reads or writes this table.
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon, authenticated;

-- Spends one estimate for the signed-in caller and says whether they were still within
-- today's allowance. The limit lives here, not in an argument, so callers can't raise it.
create function public.consume_ai_estimate() returns boolean
language sql security definer set search_path = '' as $$
  insert into public.ai_usage as u (user_id) values (auth.uid())
  on conflict (user_id, day) do update set count = u.count + 1
  returning count <= 100;
$$;

revoke execute on function public.consume_ai_estimate() from public, anon;
grant execute on function public.consume_ai_estimate() to authenticated;
