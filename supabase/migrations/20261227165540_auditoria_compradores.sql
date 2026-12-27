create table orcamento_privado.auditoria_compradores (
  id bigint generated always as identity primary key,
  comprador_id uuid not null,
  autor_id uuid,
  evento text not null check (evento in ('criado', 'revogado', 'excluido')),
  ocorrido_em timestamptz not null default statement_timestamp()
);
alter table orcamento_privado.auditoria_compradores enable row level security;
revoke all on orcamento_privado.auditoria_compradores from public, anon, authenticated, service_role;

insert into orcamento_privado.auditoria_compradores (comprador_id, evento, ocorrido_em)
select id, 'criado', criado_em from public.compradores where papel = 'comprador'
order by criado_em, id;

create function orcamento_privado.auditar_comprador()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.papel = 'comprador' then
      delete from orcamento_privado.referencias_compra r
      where r.email = lower(trim(old.email))
        or 'REF-' || upper(replace(r.id::text, '-', '')) = old.referencia_compra;

      insert into orcamento_privado.auditoria_compradores (comprador_id, autor_id, evento)
      values (old.id, auth.uid(), 'excluido');
    end if;
    return old;
  end if;

  if new.papel = 'comprador' then
    if tg_op = 'INSERT' then
      insert into orcamento_privado.auditoria_compradores (comprador_id, evento, ocorrido_em)
      values (new.id, 'criado', new.criado_em);
    elsif new.status = 'revogado' and old.status is distinct from new.status then
      insert into orcamento_privado.auditoria_compradores (comprador_id, autor_id, evento)
      values (new.id, auth.uid(), 'revogado');
    end if;
  end if;
  return new;
end;
$$;

create trigger orcamento_auditar_comprador
after insert or update of status or delete on public.compradores
for each row execute function orcamento_privado.auditar_comprador();

create function orcamento_privado.excluir_comprador(alvo uuid, email_confirmacao text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  email_alvo text := lower(trim(email_confirmacao));
begin
  if not orcamento_privado.eh_administrador() then
    raise exception 'Acesso exclusivo para administradores.' using errcode = '42501';
  end if;
  if alvo is null or alvo = auth.uid() or coalesce(email_alvo, '') = '' then
    return false;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(email_alvo, 0));

  perform 1 from auth.users where id = alvo and lower(trim(email)) = email_alvo for update;
  if not found then return false; end if;

  perform 1 from public.compradores
  where id = alvo and papel = 'comprador' and lower(trim(email)) = email_alvo for update;
  if not found then return false; end if;

  delete from auth.users where id = alvo;
  return found;
end;
$$;

create function orcamento_privado.listar_auditoria_compradores(depois_de bigint default null)
returns table (id bigint, comprador_id uuid, autor_id uuid, evento text, ocorrido_em timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not orcamento_privado.eh_administrador() then
    raise exception 'Acesso exclusivo para administradores.' using errcode = '42501';
  end if;
  return query
  select a.id, a.comprador_id, a.autor_id, a.evento, a.ocorrido_em
  from orcamento_privado.auditoria_compradores a
  where depois_de is null or a.id < depois_de
  order by a.id desc limit 26;
end;
$$;

create function public.excluir_comprador(alvo uuid, email_confirmacao text)
returns boolean language sql security invoker set search_path = '' as $$
  select orcamento_privado.excluir_comprador(alvo, email_confirmacao);
$$;

create function public.listar_auditoria_compradores(depois_de bigint default null)
returns table (id bigint, comprador_id uuid, autor_id uuid, evento text, ocorrido_em timestamptz)
language sql stable security invoker set search_path = '' as $$
  select * from orcamento_privado.listar_auditoria_compradores(depois_de);
$$;

revoke all on function orcamento_privado.auditar_comprador(),
  orcamento_privado.excluir_comprador(uuid, text), public.excluir_comprador(uuid, text),
  orcamento_privado.listar_auditoria_compradores(bigint), public.listar_auditoria_compradores(bigint)
from public, anon, authenticated, service_role;

grant execute on function orcamento_privado.excluir_comprador(uuid, text), public.excluir_comprador(uuid, text),
  orcamento_privado.listar_auditoria_compradores(bigint), public.listar_auditoria_compradores(bigint)
to authenticated;
