-- Mesa Forjada · fichas de personagem (rode depois do setup.sql; pode rodar de novo)
-- Cada jogador lê e grava só a própria ficha (fichas/<id>). O mestre lê e grava todas.

create or replace function public.mf_get(p_token uuid, p_path text)
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
declare v_user public.mf_users := public.mf__user(p_token);
begin
  if v_user.id is null then raise exception 'sessao_expirada'; end if;
  if p_path like 'mestre/%' and not v_user.mestre then return null; end if;
  if p_path like 'fichas/%' and not v_user.mestre and p_path <> 'fichas/' || v_user.id::text then return null; end if;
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
  if v_user.mestre then
    if p_path !~ '^(mesa|mestre)/[a-z0-9_-]{1,40}$' and p_path !~ '^fichas/[0-9a-f-]{36}$' then raise exception 'caminho_invalido'; end if;
  else
    if p_path <> 'fichas/' || v_user.id::text then raise exception 'so_mestre'; end if;
  end if;
  if octet_length(p_data::text) > (case when p_path like 'fichas/%' then 400000 else 4000000 end) then raise exception 'grande_demais'; end if;
  insert into public.mf_docs (path, data, updated_at) values (p_path, p_data, now())
  on conflict (path) do update set data = excluded.data, updated_at = now();
end
$$;

create or replace function public.mf_list(p_token uuid, p_prefix text)
returns json
language plpgsql stable security definer
set search_path = public
as $$
declare v_user public.mf_users := public.mf__user(p_token);
begin
  if v_user.id is null then raise exception 'sessao_expirada'; end if;
  if p_prefix <> 'fichas' then raise exception 'caminho_invalido'; end if;
  return coalesce((
    select json_object_agg(substr(path, 8), data)
    from public.mf_docs
    where path like 'fichas/%' and (v_user.mestre or path = 'fichas/' || v_user.id::text)
  ), '{}'::json);
end
$$;

grant execute on function public.mf_get(uuid, text)        to anon, authenticated;
grant execute on function public.mf_set(uuid, text, jsonb) to anon, authenticated;
grant execute on function public.mf_list(uuid, text)       to anon, authenticated;
