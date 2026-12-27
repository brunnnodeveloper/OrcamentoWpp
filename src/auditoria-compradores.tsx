import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { History } from 'lucide-react'

type Evento = {
  id: number
  comprador_id: string
  autor_id: string | null
  evento: 'criado' | 'revogado' | 'excluido'
  ocorrido_em: string
}

const nomes: Record<Evento['evento'], string> = {
  criado: 'Cadastro criado',
  revogado: 'Acesso revogado',
  excluido: 'Cadastro excluído',
}
const dataHora = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
const porPagina = 25

export function AuditoriaCompradores({ api }: { api: SupabaseClient }) {
  const [eventos, setEventos] = useState<Evento[]>([])
  const [cursores, setCursores] = useState<number[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(false)
  const [recarga, setRecarga] = useState(0)
  const cursor = cursores.at(-1) ?? null

  useEffect(() => {
    const controller = new AbortController()
    async function carregar() {
      setCarregando(true)
      setErro(false)
      const { data, error } = await api.rpc('listar_auditoria_compradores', { depois_de: cursor })
        .abortSignal(controller.signal)
      if (!controller.signal.aborted) {
        setEventos((data ?? []) as Evento[])
        setErro(Boolean(error))
        setCarregando(false)
      }
    }
    void carregar()
    return () => controller.abort()
  }, [api, cursor, recarga])

  return <section className="painel mt-4">
    <h2><History /> Auditoria de compradores</h2>
    <p className="muted">Registra criação, revogação e exclusão por ID de conta, sem guardar o nome nem o e-mail do comprador.</p>
    <div className="historico">
      {carregando ? <p className="muted">Consultando auditoria…</p>
        : erro ? <p className="erro" role="alert">Não foi possível consultar a auditoria.</p>
          : eventos.length === 0 && <p className="muted">Nenhum evento registrado.</p>}
      {!carregando && eventos.slice(0, porPagina).map(registro => <article key={registro.id}>
        <div className="auditoria-registro">
          <b>{nomes[registro.evento]}</b>
          <p>Conta {registro.comprador_id}</p>
          {registro.autor_id && <p>Administrador {registro.autor_id}</p>}
        </div>
        <time className="muted" dateTime={registro.ocorrido_em}>{dataHora.format(new Date(registro.ocorrido_em))}</time>
      </article>)}
    </div>
    <div className="acoes mt-4">
      <button className="botao" disabled={carregando || cursor === null} onClick={() => setCursores(valor => valor.slice(0, -1))}>Eventos mais novos</button>
      <button className="botao" disabled={carregando || eventos.length <= porPagina} onClick={() => setCursores(valor => [...valor, eventos[porPagina - 1].id])}>Eventos mais antigos</button>
      <button className="botao" disabled={carregando} onClick={() => { setCursores([]); setRecarga(valor => valor + 1) }}>Atualizar auditoria</button>
    </div>
  </section>
}
