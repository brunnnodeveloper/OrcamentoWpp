create table public.arquivos_compradores (
  comprador_id uuid primary key references public.compradores(id) on delete cascade,
  conteudo jsonb not null check (
    jsonb_typeof(conteudo) = 'object'
    and conteudo ?& array['empresa','registros','proximo']
    and jsonb_typeof(conteudo -> 'empresa') = 'object'
    and jsonb_typeof(conteudo -> 'registros') = 'array'
    and jsonb_typeof(conteudo -> 'proximo') = 'number'
  ),
  revisao integer not null default 1 check (revisao > 0)
);
alter table public.arquivos_compradores enable row level security;
revoke all on public.arquivos_compradores from public, anon, authenticated;
grant select, insert on public.arquivos_compradores to authenticated;
grant update (conteudo, revisao) on public.arquivos_compradores to authenticated;

create policy "Comprador aprovado consulta o próprio arquivo"
on public.arquivos_compradores for select to authenticated
using (
  comprador_id = (select auth.uid()) and exists (
    select 1 from public.compradores c where c.id = (select auth.uid())
    and c.papel = 'comprador' and c.status = 'aprovado' and c.email_confirmado
  )
);

create policy "Comprador aprovado cria o próprio arquivo"
on public.arquivos_compradores for insert to authenticated
with check (
  comprador_id = (select auth.uid()) and exists (
    select 1 from public.compradores c where c.id = (select auth.uid())
    and c.papel = 'comprador' and c.status = 'aprovado' and c.email_confirmado
  )
);

create policy "Comprador aprovado atualiza o próprio arquivo"
on public.arquivos_compradores for update to authenticated
using (
  comprador_id = (select auth.uid()) and exists (
    select 1 from public.compradores c where c.id = (select auth.uid())
    and c.papel = 'comprador' and c.status = 'aprovado' and c.email_confirmado
  )
)
with check (
  comprador_id = (select auth.uid()) and exists (
    select 1 from public.compradores c where c.id = (select auth.uid())
    and c.papel = 'comprador' and c.status = 'aprovado' and c.email_confirmado
  )
);

create index auditoria_compradores_excluidos
on orcamento_privado.auditoria_compradores(comprador_id) where evento = 'excluido';

create function orcamento_privado.verificar_limpeza_local(ids uuid[])
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct a.comprador_id), '{}'::uuid[])
  from orcamento_privado.auditoria_compradores a
  where cardinality(ids) between 1 and 30 and a.evento = 'excluido'
    and a.comprador_id = any(ids)
    and not exists (select 1 from public.compradores c where c.id = a.comprador_id);
$$;

create function public.verificar_limpeza_local(ids uuid[])
returns uuid[] language sql stable security invoker set search_path = '' as $$
  select orcamento_privado.verificar_limpeza_local(ids);
$$;

revoke all on function orcamento_privado.verificar_limpeza_local(uuid[]),
  public.verificar_limpeza_local(uuid[]) from public, anon, authenticated;
grant usage on schema orcamento_privado to anon;
grant execute on function orcamento_privado.verificar_limpeza_local(uuid[]),
  public.verificar_limpeza_local(uuid[]) to anon, authenticated;
