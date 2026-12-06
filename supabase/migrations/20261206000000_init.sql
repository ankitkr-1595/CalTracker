-- CalTracker: each user's meals and settings, private to that user.

create table public.food_entries (
  id text not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  date date not null,
  name text not null,
  meal_type text not null check (meal_type in ('breakfast', 'lunch', 'dinner', 'snack')),
  calories numeric not null,
  protein numeric not null default 0,
  carbs numeric not null default 0,
  fat numeric not null default 0,
  fiber numeric not null default 0,
  grams numeric,
  quantity jsonb,
  items jsonb,
  source text not null check (source in ('photo', 'manual')),
  updated_at timestamptz not null default now(),
  -- Soft delete, so a deletion reaches the user's other devices.
  deleted_at timestamptz,
  primary key (user_id, id)
);
create index food_entries_user_date on public.food_entries (user_id, date);

create table public.user_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  settings jsonb not null,
  updated_at timestamptz not null default now()
);

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
create trigger food_entries_touch before update on public.food_entries
  for each row execute function public.touch_updated_at();
create trigger user_settings_touch before update on public.user_settings
  for each row execute function public.touch_updated_at();

-- Row level security: a signed-in user can only see and change their own rows.
alter table public.food_entries enable row level security;
alter table public.user_settings enable row level security;

create policy "Own meals" on public.food_entries for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Own settings" on public.user_settings for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.food_entries, public.user_settings from anon;
grant select, insert, update, delete on public.food_entries, public.user_settings to authenticated;
