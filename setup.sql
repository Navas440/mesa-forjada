-- =====================================================================
-- Mesa Forjada · banco da versão web (Supabase)
-- Cole tudo no SQL Editor do Supabase e clique em Run.
-- ANTES de rodar, troque o código de convite na linha marcada abaixo.
-- Pode rodar de novo sem perder dados (o convite só é trocado se você
-- usar o comando do final do arquivo).
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- Configuração da mesa ------------------------------------------------
create table if not exists public.mf_config (
  chave text primary key,
  valor text not null
);

-- >>> TROQUE AQUI o código que seus amigos vão digitar ao criar conta <<<
insert into public.mf_config (chave, valor)
values ('convite', 'VEXON-P8JHS')
on conflict (chave) do nothing;

-- Jogadores (senha guardada só como hash bcrypt) ------------------------
create table if not exists public.mf_users (
  id         uuid primary key default gen_random_uuid(),
  nome       text not null,
  nome_key   text not null unique,
  senha_hash text not null,
  mestre     boolean not null default false,
  criado     timestamptz not null default now()
);

create table if not exists public.mf_sessions (
  token   uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.mf_users(id) on delete cascade,
  criado  timestamptz not null default now()
);

-- Estado da mesa (mapa, tokens, segredos do mestre) ---------------------
create table if not exists public.mf_docs (
  path       text primary key,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);

-- Ninguém lê as tabelas direto: tudo passa pelas funções abaixo ----------
alter table public.mf_config   enable row level security;
alter table public.mf_users    enable row level security;
alter table public.mf_sessions enable row level security;
alter table public.mf_docs     enable row level security;
revoke all on public.mf_config, public.mf_users, public.mf_sessions, public.mf_docs from anon, authenticated;

-- Funções internas ------------------------------------------------------
create or replace function public.mf__user(p_token uuid)
returns public.mf_users
language sql stable security definer
set search_path = public
as $$
  select u.*
  from public.mf_sessions s
  join public.mf_users u on u.id = s.user_id
  where s.token = p_token
    and s.criado > now() - interval '90 days'
$$;

create or replace function public.mf__payload(u public.mf_users, t uuid)
returns json
language sql stable security definer
set search_path = public
as $$
  select json_build_object(
    'token',   t,
    'id',      u.id,
    'nome',    u.nome,
    'mestre',  u.mestre,
    'convite', case when u.mestre then (select valor from public.mf_config where chave = 'convite') end
  )
$$;

-- Criar conta -------------------------------------------------------------
create or replace function public.mf_register(p_nome text, p_senha text, p_convite text)
returns json
language plpgsql volatile security definer
set search_path = public, extensions
as $$
declare
  v_nome  text := btrim(coalesce(p_nome, ''));
  v_key   text := lower(btrim(coalesce(p_nome, '')));
  v_first boolean;
  v_user  public.mf_users;
  v_tok   uuid;
begin
  if v_key !~ '^[a-z0-9à-öø-ÿ_. -]{3,20}$' then
    raise exception 'nome_invalido';
  end if;
  if length(coalesce(p_senha, '')) < 6 or length(p_senha) > 72 then
    raise exception 'senha_curta';
  end if;
  if btrim(coalesce(p_convite, '')) is distinct from (select valor from public.mf_config where chave = 'convite') then
    raise exception 'convite_errado';
  end if;
  -- trava para o "primeiro vira mestre" não correr risco de empate
  lock table public.mf_users in share row exclusive mode;
  if exists (select 1 from public.mf_users where nome_key = v_key) then
    raise exception 'nome_em_uso';
  end if;
  select not exists (select 1 from public.mf_users) into v_first;
  insert into public.mf_users (nome, nome_key, senha_hash, mestre)
  values (v_nome, v_key, crypt(p_senha, gen_salt('bf', 10)), v_first)
  returning * into v_user;
  insert into public.mf_sessions (user_id) values (v_user.id) returning token into v_tok;
  return public.mf__payload(v_user, v_tok);
end
$$;

-- Entrar -------------------------------------------------------------------
create or replace function public.mf_login(p_nome text, p_senha text)
returns json
language plpgsql volatile security definer
set search_path = public, extensions
as $$
declare
  v_user public.mf_users;
  v_tok  uuid;
begin
  select * into v_user from public.mf_users
  where nome_key = lower(btrim(coalesce(p_nome, '')));
  if v_user.id is null or v_user.senha_hash <> crypt(coalesce(p_senha, ''), v_user.senha_hash) then
    perform pg_sleep(0.4); -- atrasa quem tenta adivinhar senhas
    raise exception 'login_invalido';
  end if;
  delete from public.mf_sessions where user_id = v_user.id and criado < now() - interval '90 days';
  insert into public.mf_sessions (user_id) values (v_user.id) returning token into v_tok;
  return public.mf__payload(v_user, v_tok);
end
$$;

create or replace function public.mf_me(p_token uuid)
returns json
language plpgsql stable security definer
set search_path = public
as $$
declare v_user public.mf_users := public.mf__user(p_token);
begin
  if v_user.id is null then raise exception 'sessao_expirada'; end if;
  return public.mf__payload(v_user, p_token);
end
$$;

create or replace function public.mf_logout(p_token uuid)
returns void
language sql volatile security definer
set search_path = public
as $$
  delete from public.mf_sessions where token = p_token
$$;

-- Ler e gravar o estado da mesa ----------------------------------------------
create or replace function public.mf_get(p_token uuid, p_path text)
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
declare v_user public.mf_users := public.mf__user(p_token);
begin
  if v_user.id is null then raise exception 'sessao_expirada'; end if;
  if p_path like 'mestre/%' and not v_user.mestre then return null; end if;
  return (select data from public.mf_docs where path = p_path);
end
$$;

create or replace function public.mf_set(p_token uuid, p_path text, p_data jsonb)
returns void
language plpgsql volatile security definer
set search_path = public
as $$
declare v_user public.mf_users := public.mf__user(p_token);
begin
  if v_user.id is null then raise exception 'sessao_expirada'; end if;
  if not v_user.mestre then raise exception 'so_mestre'; end if;
  if p_path !~ '^(mesa|mestre)/[a-z0-9_-]{1,40}$' then raise exception 'caminho_invalido'; end if;
  if octet_length(p_data::text) > 4000000 then raise exception 'grande_demais'; end if;
  insert into public.mf_docs (path, data, updated_at) values (p_path, p_data, now())
  on conflict (path) do update set data = excluded.data, updated_at = now();
end
$$;

-- Nomes de quem está na mesa ------------------------------------------------------
create or replace function public.mf_profiles(p_token uuid, p_ids uuid[])
returns json
language plpgsql stable security definer
set search_path = public
as $$
declare v_user public.mf_users := public.mf__user(p_token);
begin
  if v_user.id is null then raise exception 'sessao_expirada'; end if;
  return coalesce(
    (select json_object_agg(id, nome) from public.mf_users where id = any(p_ids[1:64])),
    '{}'::json);
end
$$;

-- O mestre troca o código de convite pela própria mesa ------------------------------
create or replace function public.mf_set_convite(p_token uuid, p_convite text)
returns text
language plpgsql volatile security definer
set search_path = public
as $$
declare v_user public.mf_users := public.mf__user(p_token);
begin
  if v_user.id is null or not v_user.mestre then raise exception 'so_mestre'; end if;
  if length(btrim(coalesce(p_convite, ''))) < 4 then raise exception 'convite_curto'; end if;
  update public.mf_config set valor = btrim(p_convite) where chave = 'convite';
  return btrim(p_convite);
end
$$;

-- Permissões: o site só chama as funções públicas -----------------------------------
revoke execute on function public.mf__user(uuid) from public, anon, authenticated;
revoke execute on function public.mf__payload(public.mf_users, uuid) from public, anon, authenticated;
grant execute on function public.mf_register(text, text, text)    to anon, authenticated;
grant execute on function public.mf_login(text, text)             to anon, authenticated;
grant execute on function public.mf_me(uuid)                      to anon, authenticated;
grant execute on function public.mf_logout(uuid)                  to anon, authenticated;
grant execute on function public.mf_get(uuid, text)               to anon, authenticated;
grant execute on function public.mf_set(uuid, text, jsonb)        to anon, authenticated;
grant execute on function public.mf_profiles(uuid, uuid[])        to anon, authenticated;
grant execute on function public.mf_set_convite(uuid, text)       to anon, authenticated;

-- Comandos úteis (rode só se precisar) -----------------------------------------------
-- Trocar o código de convite:
--   update public.mf_config set valor = 'NOVO-CODIGO' where chave = 'convite';
-- Ver quem tem conta:
--   select nome, mestre, criado from public.mf_users order by criado;
-- Tornar outra pessoa mestre:
--   update public.mf_users set mestre = (nome_key = 'nome_da_pessoa');
-- Apagar a conta de alguém:
--   delete from public.mf_users where nome_key = 'nome_da_pessoa';
