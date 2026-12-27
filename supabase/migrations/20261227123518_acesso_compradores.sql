create schema if not exists orcamento_privado;
revoke all on schema orcamento_privado from public, anon, authenticated;
grant usage on schema orcamento_privado to authenticated;

create table public.compradores (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  nome text not null default '',
  referencia_compra text not null default '',
  papel text not null default 'comprador' check (papel in ('comprador', 'administrador')),
  status text not null default 'pendente' check (status in ('pendente', 'aprovado', 'revogado')),
  email_confirmado boolean not null default false,
  criado_em timestamptz not null default now(),
  decisao_em timestamptz,
  decidido_por uuid,
  aviso_enviado_em timestamptz,
  aviso_em_processamento timestamptz
);
alter table public.compradores enable row level security;
revoke all on public.compradores from public, anon, authenticated;
grant select on public.compradores to authenticated;
grant update (status) on public.compradores to authenticated;
grant select, update on public.compradores to service_role;

create or replace function orcamento_privado.sincronizar_comprador()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email is null then return new; end if;
  insert into public.compradores (id, email, nome, referencia_compra, email_confirmado)
  values (
    new.id, new.email,
    left(trim(coalesce(new.raw_user_meta_data ->> 'nome', '')), 100),
    left(trim(coalesce(new.raw_user_meta_data ->> 'referencia_compra', '')), 100),
    new.email_confirmed_at is not null
  )
  on conflict (id) do update set
    email = excluded.email,
    email_confirmado = excluded.email_confirmado,
    status = case
      when public.compradores.email is distinct from excluded.email then 'pendente'
      else public.compradores.status
    end,
    papel = case
      when public.compradores.email is distinct from excluded.email then 'comprador'
      else public.compradores.papel
    end;
  return new;
end;
$$;
revoke all on function orcamento_privado.sincronizar_comprador() from public, anon, authenticated;

create trigger orcamento_sincronizar_comprador
after insert or update of email, email_confirmed_at on auth.users
for each row execute function orcamento_privado.sincronizar_comprador();

insert into public.compradores (id, email, nome, referencia_compra, email_confirmado)
select id, email, left(coalesce(raw_user_meta_data ->> 'nome', ''), 100),
  left(coalesce(raw_user_meta_data ->> 'referencia_compra', ''), 100),
  email_confirmed_at is not null
from auth.users where email is not null
on conflict (id) do nothing;

create or replace function orcamento_privado.eh_administrador()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.compradores
    where id = (select auth.uid()) and papel = 'administrador'
      and status = 'aprovado' and email_confirmado
  );
$$;
revoke all on function orcamento_privado.eh_administrador() from public, anon, authenticated;
grant execute on function orcamento_privado.eh_administrador() to authenticated;

create policy "Consultar próprio cadastro ou administrar"
on public.compradores for select to authenticated
using (id = (select auth.uid()) or (select orcamento_privado.eh_administrador()));

create policy "Administrador decide o acesso de compradores"
on public.compradores for update to authenticated
using (papel = 'comprador' and (select orcamento_privado.eh_administrador()))
with check (
  papel = 'comprador' and status in ('aprovado', 'revogado')
  and (status <> 'aprovado' or email_confirmado)
  and (select orcamento_privado.eh_administrador())
);

create function orcamento_privado.registrar_decisao()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.status is distinct from new.status then
    new.decisao_em := statement_timestamp();
    new.decidido_por := (select auth.uid());
    new.aviso_enviado_em := null;
    new.aviso_em_processamento := null;
  end if;
  return new;
end;
$$;
revoke all on function orcamento_privado.registrar_decisao() from public, anon, authenticated;

create trigger orcamento_registrar_decisao
before update of status on public.compradores
for each row execute function orcamento_privado.registrar_decisao();
