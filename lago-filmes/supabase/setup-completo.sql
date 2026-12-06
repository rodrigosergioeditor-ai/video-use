-- =====================================================================
-- Lago Filmes · configuração COMPLETA do banco (Supabase)
-- Passo A: troque, no final do arquivo, os e-mails, senhas e nomes da equipe.
-- Passo B: Supabase → SQL Editor → New query → cole tudo → Run.
-- Pode rodar de novo sempre que quiser incluir alguém ou trocar uma senha.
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

-- 4) Criar login + liberar acesso de uma pessoa (ou trocar a senha, se já existir)
create extension if not exists pgcrypto with schema extensions;

create or replace function public.lago_criar_usuario(p_email text, p_senha text, p_nome text default null)
returns text
language plpgsql security definer
set search_path = public, auth, extensions
as $$
declare
  v_email text := lower(trim(p_email));
  v_uid uuid;
begin
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'E-mail inválido: %', p_email; end if;
  if length(coalesce(p_senha, '')) < 6 then raise exception 'A senha de % precisa ter pelo menos 6 caracteres', v_email; end if;

  select id into v_uid from auth.users where lower(email) = v_email limit 1;
  if v_uid is null then
    v_uid := gen_random_uuid();
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change
    ) values (
      '00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated', v_email,
      crypt(p_senha, gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}'::jsonb, jsonb_build_object('nome', p_nome), now(), now(),
      '', '', '', ''
    );
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_uid, v_uid::text,
      jsonb_build_object('sub', v_uid::text, 'email', v_email, 'email_verified', true),
      'email', now(), now(), now());
  else
    update auth.users
       set encrypted_password = crypt(p_senha, gen_salt('bf')),
           email_confirmed_at = coalesce(email_confirmed_at, now()),
           updated_at = now()
     where id = v_uid;
  end if;

  insert into public.membros (email, nome) values (v_email, p_nome)
  on conflict (email) do update set nome = coalesce(excluded.nome, public.membros.nome);
  return v_email || ' liberado';
end $$;

-- só o dono do banco (SQL Editor) pode usar esta função
revoke all on function public.lago_criar_usuario(text, text, text) from public;
do $$ begin
  execute 'revoke all on function public.lago_criar_usuario(text, text, text) from anon, authenticated';
exception when undefined_object then null; end $$;

-- 5) EQUIPE — troque pelos dados reais (uma linha por pessoa) e clique em Run
select public.lago_criar_usuario('seu-email@exemplo.com', 'TroqueEstaSenha123', 'Seu nome');
-- select public.lago_criar_usuario('assistente@exemplo.com', 'OutraSenha123', '1º AC');
