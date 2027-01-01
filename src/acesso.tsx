import { apagarArquivoLegado, limparArquivosExcluidos } from './arquivo-nuvem'
import { AuditoriaCompradores } from './auditoria-compradores'
import { Marca, CreditoMarca } from './marca'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'
import { ReferenciasCompra } from './referencias-compra'
import { ExternalLink, ShieldCheck } from 'lucide-react'

const url = import.meta.env.VITE_SUPABASE_URL
const chave = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
const supabase = url && chave ? createClient(url, chave, { global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) } }) : null
const voltarAoApp = () => new URL('.', window.location.href).href
type Modo = 'entrar' | 'cadastro' | 'recuperar' | 'nova-senha'
type Situacao = 'pendente' | 'aprovado' | 'revogado'

interface Comprador {
  id: string
  email: string
  nome: string
  referencia_compra: string
  papel: 'comprador' | 'administrador'
  email_confirmado: boolean
  status: Situacao
  aviso_enviado_em: string | null
  criado_em: string
}
const statusTexto: Record<Situacao, string> = {
  pendente: 'Aguardando aprovação', aprovado: 'Aprovado', revogado: 'Acesso revogado',
}

function Demonstracao() {
  return <section className="acesso-demo" aria-labelledby="titulo-demo">
    <div className="demo-topo">
      <span>Demonstração · 52 s</span>
      <a href="./demonstracao/" target="_blank" rel="noopener noreferrer">Abrir em outra aba <ExternalLink size={15} aria-hidden /></a>
    </div>
    <h2 id="titulo-demo">Do orçamento ao recibo</h2>
    <p className="muted">Veja como gerar o PDF, validar o Pix e preparar o envio pelo WhatsApp.</p>
    <video controls playsInline preload="metadata" width="1600" height="940"
      aria-label="Demonstração legendada do Orçamento Whatsapp, sem áudio"
      src="./demonstracao/demonstracao.mp4" />
  </section>
}

function Moldura({ titulo, children, demonstracao = false }: { titulo: string; children: ReactNode; demonstracao?: boolean }) {
  const cartao = <section className="painel acesso-cartao">
    <div className="acesso-marca"><Marca /></div>
    <div className="acesso-corpo"><h1>{titulo}</h1>{children}<CreditoMarca /></div>
  </section>
  return <main className="acesso-tela">
    {demonstracao ? <div className="acesso-com-demo">{cartao}<Demonstracao /></div> : cartao}
  </main>
}

function Formulario({ modo, mudar }: { modo: Modo; mudar: (modo: Modo) => void }) {
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const titulos = { entrar: 'Entre na sua conta', cadastro: 'Solicite seu acesso', recuperar: 'Recupere seu acesso', 'nova-senha': 'Defina uma nova senha' }
  const botoes = { entrar: 'Entrar', cadastro: 'Criar conta', recuperar: 'Enviar instruções', 'nova-senha': 'Salvar nova senha' }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (!supabase || ocupado) return
    const campos = new FormData(evento.currentTarget)
    const email = String(campos.get('email') ?? '').trim()
    const password = String(campos.get('senha') ?? '')
    setOcupado(true)
    setErro('')
    setAviso('')
    try {
      if (modo === 'cadastro') {
        const nome = String(campos.get('nome') ?? '').trim()
        const codigo_convite = String(campos.get('compra') ?? '').trim().toUpperCase()
        if (!nome || !/^OW-[0-9A-F]{32}$/.test(codigo_convite)) { setErro('Informe seu nome e o código completo que você recebeu por e-mail.'); return }
        const { error } = await supabase.auth.signUp({
          email, password, options: { emailRedirectTo: voltarAoApp(), data: { nome, codigo_convite } },
        })
        if (error) { setErro('Não foi possível criar a conta. Confira se usou o mesmo e-mail que recebeu o código e se a referência ainda está válida.'); return }
        setAviso('Se o cadastro foi aceito, você receberá um link para confirmar o e-mail. Depois, aguarde a aprovação.')
      } else if (modo === 'recuperar') {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: voltarAoApp() })
        error ? setErro('Não foi possível solicitar a recuperação agora.') :
          setAviso('Se a conta existir, você receberá as instruções para redefinir a senha.')
      } else if (modo === 'nova-senha') {
        const { error } = await supabase.auth.updateUser({ password })
        if (error) { setErro('Não foi possível alterar a senha. Solicite um novo link se ele tiver expirado.'); return }
        await supabase.auth.signOut()
        mudar('entrar')
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) setErro(error.code === 'email_not_confirmed' ? 'Confirme o e-mail pelo link recebido para entrar.' : 'Confira o e-mail e a senha e tente novamente.')
      }
    } catch {
      setErro('Não foi possível conectar. Verifique a internet e tente novamente.')
    } finally {
      setOcupado(false)
    }
  }

  return <Moldura titulo={titulos[modo]} demonstracao={modo === 'entrar'}>
    <p className="muted">Orçamentos, recibos e Pix para prestadores de serviço.</p>
    <form className="pilha" onSubmit={e => void enviar(e)}>
      {modo === 'cadastro' && <label className="campo"><span>Nome completo</span><input name="nome" autoComplete="name" maxLength={100} required /></label>}
      {modo !== 'nova-senha' && <label className="campo"><span>E-mail</span><input type="email" name="email" autoComplete="email" maxLength={254} required /></label>}
      {modo !== 'recuperar' && <label className="campo"><span>{modo === 'nova-senha' ? 'Nova senha' : 'Senha'}</span><input name="senha" type="password" autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'}
        minLength={modo === 'entrar' ? 1 : 12} maxLength={72} required /></label>}
      {modo === 'cadastro' && <label className="campo"><span>Referência da compra</span><input name="compra" autoComplete="off" spellCheck={false} maxLength={45} required placeholder="Código recebido por e-mail" /></label>}
      {erro && <p className="erro" role="alert">{erro}</p>}
      {aviso && <p className="sucesso" role="status">{aviso}</p>}
      <button className="botao primario" disabled={ocupado}>{ocupado ? 'Aguarde…' : botoes[modo]}</button>
    </form>
    {modo !== 'nova-senha' && <div className="acoes">
      {modo !== 'entrar' && <button className="botao" onClick={() => mudar('entrar')}>Voltar ao login</button>}
      {modo === 'entrar' && <><button className="botao" onClick={() => mudar('cadastro')}>Criar conta</button>
        <button className="botao" onClick={() => mudar('recuperar')}>Esqueci minha senha</button></>}
    </div>}
  </Moldura>
}

function PainelAdministrativo({ sair }: { sair: () => void }) {
  const [dados, setDados] = useState<Comprador[]>([])
  const [busca, setBusca] = useState('')
  const [aviso, setAviso] = useState('')
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [pagina, setPagina] = useState(0)
  const [atualizacao, setAtualizacao] = useState(0)
  const [haMais, setHaMais] = useState(false)
  const [carregando, setCarregando] = useState(true)
  const [filtro, setFiltro] = useState<Situacao | ''>('')
  const limite = 30

  useEffect(() => {
    let ativo = true
    const timer = window.setTimeout(async () => {
      if (!supabase) return
      let consulta = supabase.from('compradores').select('*').eq('papel', 'comprador')
        .order('criado_em', { ascending: false }).order('id').range(pagina * limite, (pagina + 1) * limite)
      if (filtro) consulta = consulta.eq('status', filtro)
      const termo = busca.trim().replace(/[,%_()*"\\]/g, '').slice(0, 80)
      if (termo) consulta = consulta.or(['nome', 'email', 'referencia_compra'].map(campo => campo + '.ilike."%' + termo + '%"').join(','))
      const { data, error } = await consulta
      if (!ativo) return
      if (error) setErro('Não foi possível consultar os cadastros.')
      setDados((data ?? []).slice(0, limite) as Comprador[])
      setHaMais((data?.length ?? 0) > limite)
      setCarregando(false)
    }, 180)
    return () => { ativo = false; window.clearTimeout(timer) }
  }, [pagina, busca, atualizacao, filtro])

  async function agir(registro: Comprador, acao: 'aprovado' | 'revogado' | 'email') {
    if (!supabase || ocupado) return
    setOcupado(true)
    setErro('')
    setAviso('')
    try {
      if (acao !== 'email') {
        const { data, error } = await supabase.from('compradores').update({ status: acao })
          .eq('id', registro.id).eq('status', registro.status).select('id').maybeSingle()
        if (error || !data) { setErro('Não foi possível alterar o acesso. Atualize a lista e confira a confirmação do e-mail.'); return }
      }
      if (acao === 'revogado') { setAviso('Acesso revogado.'); return }
      const { error } = await supabase.functions.invoke('enviar-aprovacao', { body: { comprador: registro.id } })
      if (error) setErro('O acesso está aprovado. O aviso por e-mail não foi confirmado. Confira o SMTP e tente reenviar.')
      else setAviso('Acesso aprovado e aviso de liberação enviado.')
    } catch {
      setErro('A conexão foi interrompida. Atualize a lista antes de tentar novamente.')
    } finally {
      setOcupado(false)
      setAtualizacao(valor => valor + 1)
    }
  }

  async function excluir(registro: Comprador) {
    if (!supabase || ocupado) return
    if (!window.confirm('Excluir definitivamente a conta de ' + registro.email
      + '? O comprador precisará de uma nova referência para se cadastrar novamente.')) return

    setOcupado(true)
    setErro('')
    setAviso('')
    try {
      const { data, error } = await supabase.rpc('excluir_comprador', {
        alvo: registro.id, email_confirmacao: registro.email,
      })
      if (error || data !== true) {
        setErro('Não foi possível confirmar a exclusão. Atualize a lista antes de tentar novamente.')
        return
      }
      apagarArquivoLegado(registro.id)
      setDados(lista => lista.filter(item => item.id !== registro.id))
      if (dados.length === 1) setPagina(valor => Math.max(0, valor - 1))
      setAviso('Conta excluída. O e-mail está liberado para um novo cadastro com outra referência.')
    } catch {
      setErro('A conexão foi interrompida. Atualize a lista para verificar se a exclusão foi concluída.')
    } finally {
      setOcupado(false)
      setAtualizacao(valor => valor + 1)
    }
  }

  return <main className="admin-tela">
    <div className="admin-topo"><div className="admin-largura"><Marca contexto="Administração" /><button className="botao" onClick={sair}>Sair</button></div></div>
    <div className="conteudo">
    <header className="cabecalho"><div><h1>Painel de aprovação</h1>
      <p>Confira a compra antes de autorizar o acesso à ferramenta.</p></div>
    </header>
    <div className="admin-paineis">
    {supabase && <ReferenciasCompra api={supabase} />}
    <section className="painel">
      <h2><ShieldCheck /> Compradores</h2>
      <div className="campos">
        <label className="campo"><span>Buscar por nome, e-mail ou referência</span><input value={busca} onChange={e => { setCarregando(true); setPagina(0); setBusca(e.target.value) }} /></label>
        <label className="campo"><span>Situação</span><select value={filtro} onChange={e => { setCarregando(true); setPagina(0); setFiltro(e.target.value as Situacao | '') }}>
          <option value="">Todas</option><option value="pendente">Pendentes</option><option value="aprovado">Aprovados</option><option value="revogado">Revogados</option>
        </select></label>
      </div>
      {erro && <p className="erro mt-4" role="alert">{erro}</p>}
      {aviso && <p className="sucesso mt-4" role="status">{aviso}</p>}
      <div className="historico">
        {carregando ? <p className="muted">Consultando cadastros…</p> : !dados.length && <p className="muted">Nenhum cadastro encontrado.</p>}
        {!carregando && dados.map(registro => <article key={registro.id}>
          <div><b>{registro.nome || registro.email}</b><p>{registro.email} · {statusTexto[registro.status]}</p>
            <p>{registro.referencia_compra || 'Sem referência'} · {registro.email_confirmado ? 'E-mail confirmado' : 'E-mail não confirmado'}</p>
            {registro.status === 'aprovado' && <p>{registro.aviso_enviado_em ? 'Aviso enviado' : 'Aviso pendente'}</p>}
            <details className="muted auditoria-registro"><summary>ID da conta</summary><code>{registro.id}</code></details></div>
          <div className="acoes">
            {registro.status !== 'aprovado' && <button className="botao primario" disabled={ocupado || !registro.email_confirmado} onClick={() => void agir(registro, 'aprovado')}>Aprovar acesso</button>}
            {registro.status === 'aprovado' && <><button className="botao perigo" disabled={ocupado} onClick={() => void agir(registro, 'revogado')}>Revogar acesso</button>
              {!registro.aviso_enviado_em && <button className="botao" disabled={ocupado} onClick={() => void agir(registro, 'email')}>Enviar aviso</button>}</>}
            <button className="botao perigo" disabled={ocupado} onClick={() => void excluir(registro)}>Excluir comprador</button>
          </div></article>)}
      </div>
      <div className="acoes mt-4">
        <button className="botao" disabled={pagina === 0 || carregando} onClick={() => { setCarregando(true); setPagina(pagina - 1) }}>Anterior</button>
        <button className="botao" disabled={!haMais || carregando} onClick={() => { setCarregando(true); setPagina(pagina + 1) }}>Próxima</button>
        <button className="botao" onClick={() => setAtualizacao(valor => valor + 1)}>Atualizar lista</button>
      </div>
    </section>
    </div>
    {supabase && <AuditoriaCompradores key={atualizacao} api={supabase} />}
    <footer className="rodape"><CreditoMarca /></footer>
    </div>
  </main>
}

export function Acesso({ editor }: { editor: (api: SupabaseClient, conta: string, sair: () => void) => ReactNode }) {
  const [sessao, setSessao] = useState<Session | null>()
  const [modo, setModo] = useState<Modo>('entrar')
  const [conta, setConta] = useState<Comprador | null>(null)
  const [erro, setErro] = useState('')
  const [tentativa, setTentativa] = useState(0)
  const usuario = sessao?.user.id

  useEffect(() => {
    const api = supabase
    if (!api) return
    const limpar = () => { if (navigator.onLine && !document.hidden) void limparArquivosExcluidos(api) }
    limpar()
    const intervalo = window.setInterval(limpar, 45000)
    window.addEventListener('online', limpar)
    document.addEventListener('visibilitychange', limpar)
    return () => {
      window.clearInterval(intervalo)
      window.removeEventListener('online', limpar)
      document.removeEventListener('visibilitychange', limpar)
    }
  }, [])

  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((evento, atual) => {
      setSessao(atual)
      if (evento === 'PASSWORD_RECOVERY') setModo('nova-senha')
      if (evento === 'SIGNED_OUT') {
        setConta(null)
        setModo('entrar')
        document.documentElement.removeAttribute('data-tema')
      }
    })
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!supabase || !usuario) return
    let vivo = true
    let consultando = false
    async function consultar() {
      if (!supabase || consultando || !navigator.onLine) return
      consultando = true
      try {
        const { data, error } = await supabase.from('compradores').select('*').eq('id', usuario).maybeSingle()
        if (!vivo) return
        if (error && !navigator.onLine) return
        setConta(error ? null : data as Comprador | null)
        setErro(error || !data ? 'Não foi possível verificar sua autorização.' : '')
      } finally { consultando = false }
    }
    if (!navigator.onLine) setErro('Conecte-se à internet para verificar seu acesso.')
    else { setErro(''); void consultar() }
    const timer = window.setInterval(() => void consultar(), 45000)
    const atualizar = () => { if (!document.hidden) void consultar() }
    window.addEventListener('online', atualizar)
    document.addEventListener('visibilitychange', atualizar)
    return () => {
      vivo = false
      window.clearInterval(timer)
      window.removeEventListener('online', atualizar)
      document.removeEventListener('visibilitychange', atualizar)
    }
  }, [usuario, tentativa])

  const sair = () => { void supabase?.auth.signOut({ scope: 'local' }).catch(() => setErro('Não foi possível encerrar a sessão.')) }
  if (!supabase) return <Moldura titulo="Configuração pendente"><p className="muted">Configure a URL e a chave pública do Supabase para habilitar o acesso.</p></Moldura>
  if (modo === 'nova-senha' || sessao === null) return <Formulario key={modo} modo={modo} mudar={setModo} />
  const atual = conta && conta.id === usuario ? conta : null
  if (atual?.email_confirmado && atual.status === 'aprovado') {
    return atual.papel === 'administrador' ? <PainelAdministrativo sair={sair} /> : editor(supabase, atual.id, sair)
  }
  return <Moldura titulo={atual ? statusTexto[atual.status] : erro ? 'Verificação indisponível' : 'Verificando acesso'}>
    <p className={erro ? 'erro' : 'muted'} role="status">{erro || (atual
      ? atual.status === 'revogado' ? 'Fale com o administrador para verificar seu acesso.' : 'Aguarde a confirmação do e-mail e a liberação da sua compra.'
      : 'Consultando sua conta com segurança.')}</p>
    {sessao && <div className="acoes"><button className="botao primario" onClick={() => setTentativa(valor => valor + 1)}>Verificar novamente</button><button className="botao" onClick={sair}>Sair</button></div>}
  </Moldura>
}
