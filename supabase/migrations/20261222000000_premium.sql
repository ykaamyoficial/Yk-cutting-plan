-- Plano de Corte Premium: assinaturas, ordens salvas na nuvem e biblioteca de materiais.
-- Rode uma vez no Supabase: painel do projeto > SQL Editor > New query > cole este arquivo > Run.

-- Assinaturas: só o servidor (Pages Functions, com a service role key) escreve aqui.
create table if not exists public.subscriptions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'authorized', 'paused', 'cancelled')),
  mp_preapproval_id text unique,
  next_payment_date timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.subscriptions enable row level security;

drop policy if exists "Cada pessoa vê a própria assinatura" on public.subscriptions;
create policy "Cada pessoa vê a própria assinatura"
  on public.subscriptions for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- Quem tem assinatura ativa. security invoker: a pessoa só enxerga a própria linha em subscriptions,
-- então só consegue saber se ela mesma é Premium.
create or replace function public.is_premium(uid uuid)
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select exists (
    select 1 from public.subscriptions s
    where s.user_id = uid and s.status = 'authorized'
  );
$$;

revoke all on function public.is_premium(uuid) from public, anon;
grant execute on function public.is_premium(uuid) to authenticated;

-- Ordens salvas na nuvem (Premium).
create table if not exists public.saved_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('linear', 'sheet')),
  name text not null default '',
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create index if not exists saved_orders_user_idx on public.saved_orders (user_id, updated_at desc);
alter table public.saved_orders enable row level security;

drop policy if exists "Premium gerencia as próprias ordens" on public.saved_orders;
create policy "Premium gerencia as próprias ordens"
  on public.saved_orders for all
  to authenticated
  using ((select auth.uid()) = user_id and public.is_premium((select auth.uid())))
  with check ((select auth.uid()) = user_id and public.is_premium((select auth.uid())));

-- Biblioteca de materiais (Premium): barras e chapas que a pessoa usa sempre.
create table if not exists public.materials (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('linear', 'sheet')),
  name text not null,
  stock_length_mm integer check (stock_length_mm > 0),
  sheet_width_mm integer check (sheet_width_mm > 0),
  sheet_length_mm integer check (sheet_length_mm > 0),
  kerf_mm integer check (kerf_mm >= 0),
  created_at timestamptz not null default now()
);

create index if not exists materials_user_idx on public.materials (user_id, kind, name);
alter table public.materials enable row level security;

drop policy if exists "Premium gerencia os próprios materiais" on public.materials;
create policy "Premium gerencia os próprios materiais"
  on public.materials for all
  to authenticated
  using ((select auth.uid()) = user_id and public.is_premium((select auth.uid())))
  with check ((select auth.uid()) = user_id and public.is_premium((select auth.uid())));
