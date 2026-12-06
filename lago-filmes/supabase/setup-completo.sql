-- =====================================================================
-- Lago Filmes · configuração COMPLETA do banco (Supabase)
-- Passo A: troque, no final do arquivo, os e-mails e nomes da equipe.
-- Passo B: Supabase → SQL Editor → New query → cole tudo → Run.
-- Passo C: Authentication → Users → Add user → Create new user
--          (mesmo e-mail, uma senha, marque "Auto Confirm User").
-- Pode rodar de novo sempre que quiser incluir alguém.
-- =====================================================================

-- 1) Registros do app (equipamentos, produções, kits, mapas, histórico)
create table if not exists public.registros (
  id          text primary key,
  tipo        text not null check (tipo in ('items', 'productions', 'kits', 'maps', 'logs')),
  dados       jsonb,
  excluido    boolean not null default false,
  atualizado_em timestamptz not null default now(),
  atualizado_por text default (auth.jwt() ->> 'email')
);
create index if not exists registros_atualizado_idx on public.registros (atualizado_em);

-- O horário vem sempre do servidor (evita relógios errados nos celulares)
create or replace function public.registros_touch() returns trigger
language plpgsql as $$
begin
  new.atualizado_em := now();
  new.atualizado_por := auth.jwt() ->> 'email';
  return new;
end $$;
drop trigger if exists registros_touch on public.registros;
create trigger registros_touch before insert or update on public.registros
  for each row execute function public.registros_touch();

-- 2) Quem pode acessar: só e-mails cadastrados em "membros"
create table if not exists public.membros (
  email text primary key,
  nome  text,
  criado_em timestamptz not null default now()
);

create or replace function public.eh_membro() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.membros where lower(email) = lower(auth.jwt() ->> 'email'));
$$;

alter table public.registros enable row level security;
alter table public.membros   enable row level security;

drop policy if exists "membros leem" on public.registros;
drop policy if exists "membros gravam" on public.registros;
drop policy if exists "membros alteram" on public.registros;
create policy "membros leem"    on public.registros for select to authenticated using (public.eh_membro());
create policy "membros gravam"  on public.registros for insert to authenticated with check (public.eh_membro());
create policy "membros alteram" on public.registros for update to authenticated using (public.eh_membro()) with check (public.eh_membro());
-- (sem DELETE: exclusões são marcadas com excluido = true para sincronizar com todos)

drop policy if exists "membro vê a si mesmo" on public.membros;
create policy "membro vê a si mesmo" on public.membros for select to authenticated using (public.eh_membro());

-- 3) Tempo real (todos os aparelhos recebem as alterações na hora)
do $$ begin
  alter publication supabase_realtime add table public.registros;
exception when duplicate_object then null; end $$;

-- 4) Remove a versão antiga que criava logins direto nas tabelas do Auth
drop function if exists public.lago_criar_usuario(text, text, text);

-- 5) EQUIPE — e-mails que podem usar o app (uma linha por pessoa)
--    O login (e-mail + senha) é criado no painel: Authentication → Users → Add user.
insert into public.membros (email, nome) values
  ('seu-email@exemplo.com', 'Seu nome')
--, ('assistente@exemplo.com', '1º AC')
on conflict (email) do update set nome = excluded.nome;
