create table orcamento_privado.referencias_compra (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  email text not null,
  codigo_hash bytea not null unique,
  criado_em timestamptz not null default now(),
  expira_em timestamptz not null default (now() + interval '7 days'),
  criado_por uuid not null,
  usado_em timestamptz,
  substituido_em timestamptz
);
alter table orcamento_privado.referencias_compra enable row level security;
revoke all on orcamento_privado.referencias_compra from public, anon, authenticated;

create unique index referencias_compra_uma_pendente_por_email
on orcamento_privado.referencias_compra (email)
where usado_em is null and substituido_em is null;

create function orcamento_privado.emitir_referencia(nome_completo text, email_comprador text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  nome_limpo text := trim(nome_completo);
  email_limpo text := lower(trim(email_comprador));
  codigo text := 'OW-' || upper(replace(gen_random_uuid()::text, '-', ''));
  referencia orcamento_privado.referencias_compra;
begin
  if not orcamento_privado.eh_administrador() then
    raise exception 'Acesso exclusivo para administradores.' using errcode = '42501';
  end if;
  if coalesce(char_length(nome_limpo), 0) not between 2 and 100
    or coalesce(char_length(email_limpo), 0) not between 3 and 254
    or email_limpo !~ '^[^[:space:]@<>;,]+@[^[:space:]@<>;,]+\.[^[:space:]@<>;,]+$' then
    raise exception 'Informe nome completo e e-mail válidos.' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(email_limpo, 0));
  if exists (select 1 from auth.users where lower(email) = email_limpo) then
    raise exception 'Já existe um cadastro para este e-mail.' using errcode = '23505';
  end if;

  update orcamento_privado.referencias_compra
  set substituido_em = clock_timestamp()
  where email = email_limpo and usado_em is null and substituido_em is null;

  insert into orcamento_privado.referencias_compra (nome, email, codigo_hash, criado_por)
  values (nome_limpo, email_limpo, sha256(convert_to(codigo, 'UTF8')), auth.uid())
  returning * into referencia;

  return jsonb_build_object('codigo', codigo, 'email', referencia.email, 'expira_em', referencia.expira_em);
end;
$$;

create function orcamento_privado.listar_referencias(termo text)
returns table (id uuid, nome text, email text, criado_em timestamptz, expira_em timestamptz, situacao text)
language plpgsql stable security definer set search_path = '' as $$
declare
  busca text := lower(left(trim(coalesce(termo, '')), 254));
begin
  if not orcamento_privado.eh_administrador() then
    raise exception 'Acesso exclusivo para administradores.' using errcode = '42501';
  end if;
  return query
  select r.id, r.nome, r.email, r.criado_em, r.expira_em,
    case
      when r.usado_em is not null then 'utilizada'
      when r.substituido_em is not null then 'substituida'
      when r.expira_em <= now() then 'expirada'
      else 'aguardando_cadastro'
    end
  from orcamento_privado.referencias_compra r
  where strpos(lower(r.nome), busca) > 0 or strpos(r.email, busca) > 0
  order by r.criado_em desc, r.id desc
  limit 30;
end;
$$;

create function orcamento_privado.destino_referencia(referencia text)
returns text language sql stable security definer set search_path = '' as $$
  select email from orcamento_privado.referencias_compra
  where (select orcamento_privado.eh_administrador())
    and codigo_hash = sha256(convert_to(upper(trim(referencia)), 'UTF8'))
    and usado_em is null and substituido_em is null and expira_em > now();
$$;

create function orcamento_privado.resgatar_referencia()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  informado text := upper(trim(coalesce(new.raw_user_meta_data ->> 'codigo_convite', '')));
  email_limpo text := lower(trim(new.email));
  referencia orcamento_privado.referencias_compra;
begin
  if informado !~ '^OW-[0-9A-F]{32}$' or coalesce(email_limpo, '') = '' then
    raise exception 'Referência da compra inválida ou indisponível.' using errcode = '23514';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(email_limpo, 0));
  update orcamento_privado.referencias_compra
  set usado_em = clock_timestamp()
  where codigo_hash = sha256(convert_to(informado, 'UTF8'))
    and email = email_limpo and usado_em is null and substituido_em is null and expira_em > clock_timestamp()
  returning * into referencia;
  if not found then
    raise exception 'Referência da compra inválida ou indisponível.' using errcode = '23514';
  end if;

  new.raw_user_meta_data := (coalesce(new.raw_user_meta_data, '{}'::jsonb) - 'codigo_convite')
    || jsonb_build_object('nome', referencia.nome, 'referencia_compra', 'REF-' || upper(replace(referencia.id::text, '-', '')));
  return new;
end;
$$;

create trigger orcamento_resgatar_referencia
before insert on auth.users
for each row execute function orcamento_privado.resgatar_referencia();

create function public.emitir_referencia(nome_completo text, email_comprador text)
returns jsonb language sql security invoker set search_path = '' as $$
  select orcamento_privado.emitir_referencia(nome_completo, email_comprador);
$$;

create function public.listar_referencias(termo text)
returns table (id uuid, nome text, email text, criado_em timestamptz, expira_em timestamptz, situacao text)
language sql stable security invoker set search_path = '' as $$
  select * from orcamento_privado.listar_referencias(termo);
$$;

create function public.destino_referencia(referencia text)
returns text language sql stable security invoker set search_path = '' as $$
  select orcamento_privado.destino_referencia(referencia);
$$;

revoke all on function orcamento_privado.emitir_referencia(text, text), orcamento_privado.listar_referencias(text),
  orcamento_privado.destino_referencia(text), orcamento_privado.resgatar_referencia(),
  public.emitir_referencia(text, text), public.listar_referencias(text), public.destino_referencia(text)
from public, anon, authenticated, service_role;

grant execute on function orcamento_privado.emitir_referencia(text, text), orcamento_privado.listar_referencias(text),
  orcamento_privado.destino_referencia(text), public.emitir_referencia(text, text),
  public.listar_referencias(text), public.destino_referencia(text)
to authenticated;
