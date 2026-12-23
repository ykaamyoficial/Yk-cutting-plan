-- Lista de sobras guardadas (Premium). Cada pessoa vê e muda só as próprias sobras,
-- e só com assinatura ativa, como os materiais.
create table if not exists public.leftovers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('linear', 'sheet')),
  material text not null default '',
  length_mm integer not null check (length_mm > 0),
  width_mm integer check (width_mm > 0),
  quantity integer not null check (quantity > 0),
  saved_at timestamptz not null default now()
);

create index if not exists leftovers_user_idx on public.leftovers (user_id, kind, material);
alter table public.leftovers enable row level security;

drop policy if exists "Premium gerencia as próprias sobras" on public.leftovers;
create policy "Premium gerencia as próprias sobras"
  on public.leftovers for all
  to authenticated
  using ((select auth.uid()) = user_id and public.is_premium((select auth.uid())))
  with check ((select auth.uid()) = user_id and public.is_premium((select auth.uid())));
