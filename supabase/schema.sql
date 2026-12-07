-- Joule PWA — Esquema Supabase (PostgreSQL + RLS)
-- Executa este ficheiro inteiro no SQL Editor do teu projeto Supabase.

create extension if not exists pgcrypto;

-- 1. Perfis de utilizador, metas diárias e token pessoal de webhook (iPhone / Apple Health)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  daily_calorie_goal integer not null default 2100 check (daily_calorie_goal between 800 and 8000),
  protein_goal_g integer not null default 150 check (protein_goal_g between 20 and 500),
  carbs_goal_g integer not null default 220 check (carbs_goal_g between 0 and 1000),
  fat_goal_g integer not null default 65 check (fat_goal_g between 10 and 300),
  add_active_calories boolean not null default true,
  webhook_token text unique not null default encode(extensions.gen_random_bytes(24), 'hex'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Registos de refeições (Foto IA, Código de Barras ou Manual)
create table if not exists public.food_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  logged_date date not null default current_date,
  meal_type text not null check (meal_type in ('breakfast', 'lunch', 'dinner', 'snack')),
  name text not null,
  brand text,
  source text not null check (source in ('photo_ai', 'barcode', 'manual')),
  barcode text,
  serving_grams numeric(8,1) not null default 100 check (serving_grams > 0),
  calories integer not null check (calories >= 0),
  protein_g numeric(6,1) not null default 0 check (protein_g >= 0),
  carbs_g numeric(6,1) not null default 0 check (carbs_g >= 0),
  fat_g numeric(6,1) not null default 0 check (fat_g >= 0),
  fiber_g numeric(6,1) not null default 0 check (fiber_g >= 0),
  ai_confidence text check (ai_confidence in ('high', 'medium', 'low')),
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_food_entries_user_date
  on public.food_entries (user_id, logged_date desc, created_at desc);

-- 3. Métricas diárias sincronizadas da Amazfit Helio Strap (Zepp -> Apple Health -> Webhook)
create table if not exists public.health_daily_metrics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  metric_date date not null,
  active_calories integer not null default 0 check (active_calories >= 0),
  basal_calories integer not null default 0 check (basal_calories >= 0),
  steps integer not null default 0 check (steps >= 0),
  sleep_minutes integer check (sleep_minutes is null or sleep_minutes >= 0),
  resting_hr integer check (resting_hr is null or resting_hr between 25 and 220),
  hrv_ms numeric(5,1) check (hrv_ms is null or hrv_ms >= 0),
  workouts jsonb not null default '[]'::jsonb,
  source text not null default 'apple_health_shortcut'
    check (source in ('apple_health_shortcut', 'health_auto_export', 'zepp_csv', 'manual')),
  synced_at timestamptz not null default now(),
  unique (user_id, metric_date)
);

create index if not exists idx_health_daily_user_date
  on public.health_daily_metrics (user_id, metric_date desc);

-- 4. Trigger automático para criar perfil + token de webhook no registo de conta
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  insert into public.profiles (id)
  values (new.id)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 5. Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.food_entries enable row level security;
alter table public.health_daily_metrics enable row level security;

create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

create policy "Users can manage own food entries"
  on public.food_entries for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can manage own health metrics"
  on public.health_daily_metrics for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 6. Permissões explícitas de schema e tabelas para authenticated e service_role
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on table public.profiles to authenticated, service_role;
grant select, insert, update, delete on table public.food_entries to authenticated, service_role;
grant select, insert, update, delete on table public.health_daily_metrics to authenticated, service_role;
