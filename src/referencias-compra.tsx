import { useEffect, useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Ticket } from 'lucide-react'

interface ReferenciaEmitida {
  codigo: string
  email: string
  expira_em: string
}

interface ReferenciaListado {
  id: string
  nome: string
  email: string
  expira_em: string
  situacao: 'aguardando_cadastro' | 'utilizada' | 'substituida' | 'expirada'
}

const situacoes = {
  aguardando_cadastro: 'Aguardando cadastro',
  utilizada: 'Utilizada',
  substituida: 'Substituída',
  expirada: 'Expirada',
}
const validade = (data: string) => new Date(data).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

export function ReferenciasCompra({ api }: { api: SupabaseClient }) {
  const [busca, setBusca] = useState('')
  const [lista, setLista] = useState<ReferenciaListado[]>([])
  const [referencia, setReferencia] = useState<ReferenciaEmitida>()
  const [ocupado, setOcupado] = useState(false)
  const [pendente, setPendente] = useState(false)
  const [aviso, setAviso] = useState('')
  const [erroLista, setErroLista] = useState('')
  const [erro, setErro] = useState('')
  const [atualizacao, setAtualizacao] = useState(0)
  const [carregando, setCarregando] = useState(true)

  useEffect(() => {
    const controle = new AbortController()
    const timer = window.setTimeout(async () => {
      const { data, error } = await api.rpc('listar_referencias', { termo: busca.trim() }).abortSignal(controle.signal)
      if (controle.signal.aborted) return
      setLista((data ?? []) as ReferenciaListado[])
      setErroLista(error ? 'Não foi possível consultar as referências.' : '')
      setCarregando(false)
    }, 200)
    return () => { window.clearTimeout(timer); controle.abort() }
  }, [api, busca, atualizacao])

  async function enviar(atual: ReferenciaEmitida) {
    const { error } = await api.functions.invoke('enviar-aprovacao', { body: { referencia: atual.codigo } })
    setPendente(Boolean(error))
    if (error) setErro('O código foi criado, mas o envio não foi confirmado. Tente enviar de novo ou copie o código.')
    else setAviso('Referência enviada para ' + atual.email + '.')
  }

  async function emitir(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (ocupado) return
    const formulario = evento.currentTarget
    const dados = new FormData(formulario)
    setOcupado(true)
    setErro('')
    setAviso('')
    try {
      const { data, error } = await api.rpc('emitir_referencia', {
        nome_completo: String(dados.get('nome') ?? ''),
        email_comprador: String(dados.get('email') ?? ''),
      })
      if (error || !data) {
        setErro(error?.code === '23505'
          ? 'Já existe um cadastro para esse e-mail. Consulte a lista de compradores.'
          : 'Não foi possível emitir a referência. Confira o nome e o e-mail.')
        return
      }
      const atual = data as ReferenciaEmitida
      setReferencia(atual)
      setPendente(true)
      formulario.reset()
      setAtualizacao(valor => valor + 1)
      await enviar(atual)
    } catch {
      setErro('A conexão foi interrompida. Consulte a lista para verificar se a referência foi emitida.')
    } finally {
      setOcupado(false)
    }
  }

  async function tentarNovamente() {
    if (!referencia || ocupado) return
    setOcupado(true)
    setErro('')
    setAviso('')
    try { await enviar(referencia) }
    catch { setErro('A conexão foi interrompida durante o envio.') }
    finally { setOcupado(false) }
  }

  async function copiar() {
    if (!referencia) return
    try { await navigator.clipboard.writeText(referencia.codigo); setAviso('Referência copiada.') }
    catch { setErro('Selecione o código no campo para copiá-lo.') }
  }

  return <section className="painel">
    <h2><Ticket /> Referência da compra</h2>
    <p className="muted">Emita o código depois de combinar a compra. Cada código serve para um cadastro com o e-mail informado e expira em sete dias.</p>
    <form className="pilha mt-4" onSubmit={e => void emitir(e)}>
      <div className="campos">
        <label className="campo"><span>Nome completo do comprador</span><input name="nome" autoComplete="off" minLength={2} maxLength={100} required /></label>
        <label className="campo"><span>E-mail do comprador</span><input name="email" type="email" autoComplete="off" maxLength={254} required /></label>
      </div>
      <div className="acoes"><button className="botao primario" disabled={ocupado}>{ocupado ? 'Aguarde…' : 'Gerar e enviar referência'}</button></div>
    </form>
    {aviso && <p className="sucesso mt-4" role="status">{aviso}</p>}
    {erro && <p className="erro mt-4" role="alert">{erro}</p>}
    {referencia && <div className="pilha mt-4">
      <label className="campo"><span>Último código emitido para {referencia.email}</span><input value={referencia.codigo} readOnly onFocus={e => e.target.select()} /></label>
      <p className="muted">Validade até {validade(referencia.expira_em)}. Gerar um novo código para o mesmo e-mail substitui o anterior.</p>
      <div className="acoes">
        <button className="botao" onClick={() => void copiar()}>Copiar código</button>
        {pendente && <button className="botao" disabled={ocupado} onClick={() => void tentarNovamente()}>Tentar enviar novamente</button>}
      </div>
    </div>}
    <div className="historico">
      <label className="campo"><span>Buscar referências por nome completo ou e-mail</span><input value={busca} onChange={e => { setBusca(e.target.value); setCarregando(true) }} /></label>
      {carregando ? <p className="muted">Consultando referências…</p> : erroLista ? <p className="erro" role="alert">{erroLista}</p> : lista.length === 0 && <p className="muted">Nenhuma referência encontrada.</p>}
      {!carregando && lista.map(item => <article key={item.id}>
        <div><b>{item.nome}</b><p>{item.email} · {situacoes[item.situacao]}</p><p>Validade até {validade(item.expira_em)}</p></div>
      </article>)}
    </div>
  </section>
}
