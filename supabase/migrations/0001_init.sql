-- Invest Lab — schemat bazy (PRZYGOTOWANY, jeszcze nieużywany przez MVP: stan portfela trzymany jest w localStorage).
-- Nie uruchamiaj na bazach produkcyjnych istniejących projektów; użyj nowego, osobnego projektu Supabase.
create table if not exists public.portfolios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null default 'Główny',
  settings jsonb not null,
  cash_pln numeric(18,2) not null,
  created_at timestamptz not null default now()
);
create table if not exists public.trades (
  id uuid primary key default gen_random_uuid(),
  portfolio_id uuid not null references public.portfolios(id) on delete cascade,
  ts timestamptz not null, symbol text not null, side text not null check (side in ('buy','sell')),
  qty numeric(20,6) not null, price_local numeric(20,6) not null, currency text not null,
  fx_applied numeric(18,6) not null, fee_local numeric(18,6) not null default 0, total_pln numeric(18,2) not null,
  realized_pnl_pln numeric(18,2), rationale text, data_mode text check (data_mode in ('demo','live'))
);
create table if not exists public.equity_history (portfolio_id uuid references public.portfolios(id) on delete cascade, ts timestamptz not null, equity_pln numeric(18,2) not null, primary key (portfolio_id, ts));
create table if not exists public.journal (id uuid primary key default gen_random_uuid(), portfolio_id uuid not null references public.portfolios(id) on delete cascade, ts timestamptz not null default now(), text text not null, tags text[] not null default '{}');
create table if not exists public.experiments (id uuid primary key default gen_random_uuid(), portfolio_id uuid not null references public.portfolios(id) on delete cascade, name text not null, hypothesis text, symbols text[], start_equity_pln numeric(18,2), end_equity_pln numeric(18,2), invalidation text, lesson text, started_at timestamptz not null default now(), closed_at timestamptz);
create table if not exists public.watchlist (user_id uuid references auth.users(id) on delete cascade, symbol text not null, primary key (user_id, symbol));
create table if not exists public.news_items (id text primary key, title text not null, url text, source text not null, published_at timestamptz not null, detected_at timestamptz not null, payload jsonb not null);
create table if not exists public.ai_usage (id bigserial primary key, ts timestamptz not null default now(), model text not null, tokens_in int, tokens_out int, cost_usd numeric(10,5));
create table if not exists public.alerts (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade, symbol text, rule jsonb not null, channels text[] not null default '{in_app}', quiet_hours jsonb, enabled boolean not null default true);

alter table public.portfolios enable row level security; alter table public.trades enable row level security; alter table public.equity_history enable row level security;
alter table public.journal enable row level security; alter table public.experiments enable row level security; alter table public.watchlist enable row level security; alter table public.alerts enable row level security;
alter table public.news_items enable row level security; alter table public.ai_usage enable row level security;
create policy own_portfolios on public.portfolios for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_trades on public.trades for all using (exists (select 1 from public.portfolios p where p.id = portfolio_id and p.user_id = auth.uid())) with check (exists (select 1 from public.portfolios p where p.id = portfolio_id and p.user_id = auth.uid()));
create policy own_equity on public.equity_history for all using (exists (select 1 from public.portfolios p where p.id = portfolio_id and p.user_id = auth.uid())) with check (exists (select 1 from public.portfolios p where p.id = portfolio_id and p.user_id = auth.uid()));
create policy own_journal on public.journal for all using (exists (select 1 from public.portfolios p where p.id = portfolio_id and p.user_id = auth.uid())) with check (exists (select 1 from public.portfolios p where p.id = portfolio_id and p.user_id = auth.uid()));
create policy own_experiments on public.experiments for all using (exists (select 1 from public.portfolios p where p.id = portfolio_id and p.user_id = auth.uid())) with check (exists (select 1 from public.portfolios p where p.id = portfolio_id and p.user_id = auth.uid()));
create policy own_watchlist on public.watchlist for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_alerts on public.alerts for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy read_news on public.news_items for select using (auth.role() = 'authenticated');
-- ai_usage: brak polityk = dostęp tylko z klucza serwisowego (po stronie serwera).
