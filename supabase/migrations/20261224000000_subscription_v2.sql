-- Assinatura v2: planos mensal e anual, Pix de pagamento único, prazo de acesso e reembolso em 7 dias.
-- Só acrescenta colunas e uma tabela; não apaga nada. Ainda NÃO aplicada: espera o sim do Henrique.

alter table public.subscriptions
  add column if not exists plan text check (plan in ('monthly', 'yearly')),
  add column if not exists method text check (method in ('card', 'pix')),
  -- Até quando a pessoa usa o Premium. É a única coisa que decide o acesso.
  add column if not exists access_until timestamptz,
  add column if not exists first_paid_at timestamptz,
  add column if not exists last_payment_id text,
  add column if not exists last_payment_status text,
  add column if not exists cancelled_at timestamptz,
  add column if not exists refunded_at timestamptz;

-- 'expired' entra para o Pix anual que venceu sem renovar.
alter table public.subscriptions drop constraint if exists subscriptions_status_check;
alter table public.subscriptions
  add constraint subscriptions_status_check check (status in ('pending', 'authorized', 'paused', 'cancelled', 'expired'));

-- Cada pagamento do Mercado Pago entra uma vez só: um aviso repetido não estende o acesso de novo.
create table if not exists public.subscription_payments (
  payment_id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('card', 'pix')),
  plan text not null check (plan in ('monthly', 'yearly')),
  amount numeric(10, 2) not null,
  status text not null,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists subscription_payments_user_idx on public.subscription_payments (user_id, created_at desc);
alter table public.subscription_payments enable row level security;

drop policy if exists "Cada pessoa vê os próprios pagamentos" on public.subscription_payments;
create policy "Cada pessoa vê os próprios pagamentos"
  on public.subscription_payments for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- Premium = prazo de acesso ainda não passou. Linhas antigas (sem plano e sem prazo): vale o status como antes.
create or replace function public.is_premium(uid uuid)
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select exists (
    select 1 from public.subscriptions s
    where s.user_id = uid
      and (
        (s.access_until is not null and s.access_until > now())
        or (s.access_until is null and s.plan is null and s.status = 'authorized')
      )
  );
$$;

revoke all on function public.is_premium(uuid) from public, anon;
grant execute on function public.is_premium(uuid) to authenticated;
