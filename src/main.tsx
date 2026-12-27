import type { SupabaseClient } from '@supabase/supabase-js'
import { carregarArquivo, salvarArquivo, type ArquivoRemoto } from './arquivo-nuvem'
import { Marca, CreditoMarca } from './marca'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowUpRight, Building2, Check, ChevronRight, CircleHelp, ClipboardCopy, Download, FileText, History, Moon, Plus, QrCode, ReceiptText, ShieldCheck, Sun, Trash2 } from 'lucide-react'
import QRCode from 'qrcode'
import { ascii, gerarPix, normalizarChave, tiposChave, validarPix } from './pix'
import { codigo, dataBr, decimal, hoje, novoDocumento, novoItem, reais, telefoneWhatsApp, totais, type Arquivo, type Documento, type Empresa, type Registro } from './dados'
import { Acesso } from './acesso'
import './estilo.css'

const abas = [
  { nome: 'Editor', icone: FileText },
  { nome: 'Histórico', icone: History },
  { nome: 'Minha Empresa', icone: Building2 },
  { nome: 'Validar Pix', icone: ShieldCheck },
] as const
type Aba = typeof abas[number]['nome']

function Campo({ titulo, valor, mudar, tipo = 'text', limite = 120, decimal: numerico, sugestao }: {
  titulo: string; valor: string; mudar: (valor: string) => void; tipo?: string
  limite?: number; decimal?: boolean; sugestao?: string
}) {
  return <label className="campo"><span>{titulo}</span>
    <input type={tipo} maxLength={limite} inputMode={numerico ? 'decimal' : undefined}
      value={valor} onChange={e => mudar(e.target.value)} placeholder={sugestao} />
  </label>
}

function Painel({ icone, titulo, children }: { icone: ReactNode; titulo: string; children: ReactNode }) {
  return <section className="painel"><h2>{icone}{titulo}</h2>{children}</section>
}

function pixDo(d: Documento, empresa: Empresa) {
  const total = totais(d)
  if (!total.valido || !total.total || !empresa.chave.trim()) return ''
  return gerarPix({
    tipo: empresa.tipoChave, chave: empresa.chave, nome: empresa.recebedor,
    cidade: empresa.cidade, centavos: total.total, txid: d.numero ? 'OW' + codigo(d.numero) : '***',
  })
}

function App({ api, inicial, conta, sair }: { api: SupabaseClient; inicial: ArquivoRemoto; conta: string; sair: () => void }) {
  const [arquivo, setArquivo] = useState(inicial.conteudo)
  const revisao = useRef(inicial.revisao)
  const gravando = useRef(false)
  const [sincronizando, setSincronizando] = useState(false)
  const [online, setOnline] = useState(navigator.onLine)
  const [aba, setAba] = useState<Aba>('Editor')
  const [d, setD] = useState<Documento>(() => inicial.conteudo.rascunho ?? novoDocumento())
  const [empresa, setEmpresa] = useState(inicial.conteudo.empresa)
  const [busca, setBusca] = useState('')
  const [aviso, setAviso] = useState('')
  const [falha, setFalha] = useState('')
  const [qr, setQr] = useState({ codigo: '', imagem: '' })
  const [entrada, setEntrada] = useState('')
  const [pixVerificado, setPixVerificado] = useState<ReturnType<typeof validarPix> | null>(null)
  const [erroPix, setErroPix] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const titular = arquivo.registros.find(r => r.id === d.id)?.empresa ?? arquivo.empresa
  const totaisAtuais = totais(d)
  let pix = ''
  let avisoPix = ''
  try {
    pix = pixDo(d, titular)
  } catch (erro) {
    avisoPix = (erro as Error).message
  }

  const persistir = useCallback(async (proximo: Arquivo, rascunho: Documento) => {
    if (gravando.current) throw new Error('Aguarde a sincronização em andamento.')
    gravando.current = true
    setSincronizando(true)
    const completo = { ...proximo, rascunho }
    try {
      const salvo = await salvarArquivo(api, conta, completo, revisao.current)
      revisao.current = salvo.revisao
      setArquivo(completo)
    } finally {
      gravando.current = false
      setSincronizando(false)
    }
  }, [api, conta])

  useEffect(() => {
    const atualizarRede = () => setOnline(navigator.onLine)
    window.addEventListener('online', atualizarRede)
    window.addEventListener('offline', atualizarRede)
    return () => {
      window.removeEventListener('online', atualizarRede)
      window.removeEventListener('offline', atualizarRede)
    }
  }, [])

  useEffect(() => {
    document.documentElement.dataset.tema = arquivo.tema ?? 'claro'
  }, [arquivo.tema])

  useEffect(() => {
    if (ocupado || arquivo.rascunho === d) return
    const sincronizar = () => {
      if (gravando.current || !navigator.onLine) return
      void persistir(arquivo, d).catch(erro => setFalha(erro.message))
    }
    const timer = window.setTimeout(sincronizar, 1200)
    window.addEventListener('online', sincronizar)
    return () => { window.clearTimeout(timer); window.removeEventListener('online', sincronizar) }
  }, [arquivo, d, ocupado, persistir])

  useEffect(() => {
    let atual = true
    if (pix) void QRCode.toDataURL(pix, { width: 320, margin: 4 }).then(imagem => {
      if (atual) setQr({ codigo: pix, imagem })
    }).catch(() => {
      if (atual) setFalha('Não foi possível renderizar o código QR.')
    })
    return () => { atual = false }
  }, [pix])

  function navegar(proxima: Aba) {
    setAba(proxima)
    setFalha('')
    setAviso('')
    if (proxima === 'Minha Empresa') setEmpresa(arquivo.empresa)
    window.scrollTo(0, 0)
  }

  function atualizar<K extends keyof Documento>(campo: K, valor: Documento[K]) {
    setD(atual => ({ ...atual, [campo]: valor }))
  }

  async function guardar(): Promise<Registro> {
    const calculo = totais(d)
    if (!titular.nome.trim()) throw new Error('Cadastre os dados em Minha Empresa antes de emitir documentos.')
    if (!d.cliente.trim()) throw new Error('Informe o nome do cliente.')
    if (!d.emissao || !d.prazo || (d.tipo === 'Orçamento' && d.prazo < d.emissao)) {
      throw new Error('Revise as datas de emissão e validade ou quitação.')
    }
    if (!d.itens.length || d.itens.some(item => !item.descricao.trim() || !(decimal(item.quantidade, 3, 999999) > 0))
      || !calculo.valido) throw new Error('Revise os itens, valores e desconto do documento.')
    const registro = { ...d, empresa: titular, numero: d.numero || arquivo.proximo }
    const registros = [registro, ...arquivo.registros.filter(r => r.id !== d.id)]
    await persistir({ ...arquivo, registros, proximo: arquivo.proximo + (d.numero ? 0 : 1) }, registro)
    setD(registro)
    return registro
  }

  async function acao(tipo: 'salvar' | 'pdf' | 'whatsapp') {
    if (ocupado || gravando.current) return
    let janela: Window | null = null
    setAviso('')
    setFalha('')
    setOcupado(true)
    try {
      const telefone = telefoneWhatsApp(d.telefone)
      if (tipo === 'whatsapp' && !telefone) throw new Error('Informe um telefone brasileiro com DDD para abrir o WhatsApp.')
      if (tipo === 'whatsapp') {
        janela = window.open('', '_blank')
        if (!janela) throw new Error('Permita que o navegador abra a aba do WhatsApp.')
        janela.opener = null
      }
      const registro = await guardar()
      if (tipo === 'salvar') {
        setAviso('Documento salvo no histórico.')
        return
      }
      const codigoPix = pixDo(registro, registro.empresa)
      if (tipo === 'pdf') {
        const { baixarPdf } = await import('./pdf')
        baixarPdf(registro, codigoPix, codigoPix ? await QRCode.toDataURL(codigoPix, { width: 440, margin: 4 }) : '')
        setAviso('PDF gerado.')
      } else {
        const resumo = totais(registro)
        const texto = [
          registro.empresa.demonstracao ? 'DEMONSTRAÇÃO — não efetue pagamentos.' : '',
          'Olá, ' + registro.cliente + '!',
          registro.tipo + ' ' + codigo(registro.numero) + ' | ' + registro.empresa.nome,
          ...registro.itens.map((item, i) => item.quantidade + ' × ' + item.descricao + ' — ' + reais(resumo.linhas[i])),
          'Total: ' + reais(resumo.total),
          (registro.tipo === 'Recibo' ? 'Quitado em ' : 'Válido até ') + dataBr(registro.prazo),
          codigoPix ? (registro.tipo === 'Recibo' ? 'Pix de referência, valor já quitado:\n' : 'Pix Copia e Cola:\n') + codigoPix : '',
        ].filter(Boolean).join('\n')
        janela?.location.replace('https://wa.me/' + telefone + '?text=' + encodeURIComponent(texto))
        setAviso('Mensagem preparada no WhatsApp. Anexe o PDF baixado se desejar.')
      }
    } catch (erro) {
      janela?.close()
      setFalha(erro instanceof Error ? erro.message : 'Não foi possível concluir esta ação.')
    } finally {
      setOcupado(false)
    }
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(pix)
      setAviso('Pix Copia e Cola copiado.')
    } catch {
      setFalha('Selecione o código Pix e copie pelo navegador.')
    }
  }

  async function salvarEmpresa() {
    if (ocupado || gravando.current) return
    setOcupado(true)
    setFalha('')
    setAviso('')
    try {
      if (!empresa.nome.trim()) throw new Error('Informe o nome fantasia.')
      const recebedor = ascii(empresa.recebedor, 25)
      const cidade = ascii(empresa.cidade, 15)
      const chave = empresa.chave.trim() ? normalizarChave(empresa.tipoChave, empresa.chave) : ''
      if (chave && (!recebedor || !cidade)) throw new Error('Informe o nome e a cidade do recebedor Pix.')
      const perfil = { ...empresa, recebedor, cidade, chave, demonstracao: false }
      await persistir({ ...arquivo, empresa: perfil }, d)
      setEmpresa(perfil)
      setAviso('Perfil da empresa salvo no Supabase.')
    } catch (erro) {
      setFalha((erro as Error).message)
    } finally {
      setOcupado(false)
    }
  }

  function logo(arquivoLogo?: File) {
    if (!arquivoLogo) return
    if (!['image/png', 'image/jpeg'].includes(arquivoLogo.type) || arquivoLogo.size > 1024 * 1024) {
      setFalha('Selecione uma imagem PNG ou JPEG de até 1 MB.')
      return
    }
    const leitor = new FileReader()
    leitor.onload = () => {
      const imagem = new Image()
      imagem.onload = () => {
        setFalha('')
        setEmpresa(atual => ({ ...atual, logo: String(leitor.result) }))
      }
      imagem.onerror = () => setFalha('Não foi possível ler a imagem.')
      imagem.src = String(leitor.result)
    }
    leitor.onerror = () => setFalha('Não foi possível ler o arquivo.')
    leitor.readAsDataURL(arquivoLogo)
  }

  async function historico(registro: Registro, operacao: 'abrir' | 'duplicar' | 'excluir' | 'converter') {
    if (ocupado || gravando.current) return
    setOcupado(true)
    setFalha('')
    try {
      if (operacao === 'excluir') {
        if (!window.confirm('Excluir ' + registro.tipo.toLowerCase() + ' ' + codigo(registro.numero) + '?')) return
        const rascunho = d.id === registro.id ? novoDocumento() : d
        await persistir({ ...arquivo, registros: arquivo.registros.filter(r => r.id !== registro.id) }, rascunho)
        setD(rascunho)
        setAviso('Documento excluído.')
        return
      }
      if (operacao === 'converter') {
        const recibo: Registro = { ...registro, id: crypto.randomUUID(), numero: arquivo.proximo,
          tipo: 'Recibo', emissao: hoje(), prazo: hoje() }
        await persistir({ ...arquivo, registros: [recibo, ...arquivo.registros], proximo: arquivo.proximo + 1 }, recibo)
        setD(recibo)
      } else if (operacao === 'duplicar') {
        setD({ ...registro, id: crypto.randomUUID(), numero: 0, emissao: hoje(), prazo: hoje(registro.tipo === 'Recibo' ? 0 : 7) })
      } else {
        setD(registro)
      }
      navegar('Editor')
      if (operacao === 'converter') setAviso('Recibo criado e salvo. O orçamento original segue no histórico.')
    } catch {
      setFalha('Não foi possível atualizar o histórico na nuvem.')
    } finally {
      setOcupado(false)
    }
  }

  function validar() {
    setPixVerificado(null)
    setErroPix('')
    try {
      setPixVerificado(validarPix(entrada))
    } catch (erro) {
      setErroPix((erro as Error).message)
    }
  }

  return <div className="estrutura">
    <aside className="lateral">
      <Marca contexto="Área de trabalho" />
      <nav aria-label="Menu principal">{abas.map(({ nome, icone: Icone }) =>
        <button key={nome} aria-current={aba === nome ? 'page' : undefined} onClick={() => navegar(nome)}>
          <Icone size={18} />{nome}<ChevronRight className="seta" size={15} />
        </button>)}</nav>
      <div className="rodape-lateral"><ShieldCheck size={18} /><span>Arquivo no Supabase<small>{sincronizando ? 'Sincronizando…' : online ? 'Armazenamento na nuvem' : 'Sem conexão'}</small></span></div>
    </aside>

    <main>
      <div className="topo"><span>Documentos <ChevronRight size={14} /> <b>{aba}</b></span><div className="acoes"><button className="botao" onClick={sair}>Sair</button>
        <button className="botao icone" aria-label={arquivo.tema === 'escuro' ? 'Ativar tema claro' : 'Ativar tema escuro'}
          disabled={ocupado || sincronizando} onClick={() => void persistir({ ...arquivo, tema: arquivo.tema === 'escuro' ? 'claro' : 'escuro' }, d).catch(erro => setFalha(erro.message))}>
          {arquivo.tema === 'escuro' ? <Sun size={18} /> : <Moon size={18} />}
        </button></div>
      </div>
      <div className="conteudo">
        {!online && <p className="faixa" role="status">Sem internet. As alterações ficam nesta tela até a conexão voltar.</p>}
        <fieldset className="contents" disabled={ocupado}>
        <header className="cabecalho">
          <div><p className="rotulo">{aba === 'Editor' ? 'DOCUMENTOS DE SERVIÇO' : 'ORÇAMENTO WHATSAPP'}</p>
            <h1>{aba === 'Editor' ? 'Editor de documentos' : aba}</h1>
            <p>{{
              Editor: 'Monte orçamentos e recibos, gere o PDF e compartilhe com seu cliente.',
              Histórico: 'Encontre e reutilize os documentos salvos neste dispositivo.',
              'Minha Empresa': 'Personalize o cabeçalho dos documentos e configure o recebimento via Pix.',
              'Validar Pix': 'Confira a integridade e os dados de um código Pix Copia e Cola.',
            }[aba]}</p></div>
          {aba === 'Editor' && <button className="botao" onClick={() => { setD(novoDocumento()); navegar('Editor') }}><Plus size={17} /> Novo documento</button>}
        </header>

        {aba === 'Editor' && <>
          {!titular.nome && <div className="faixa"><CircleHelp size={18} /><span>Cadastre sua empresa para emitir documentos e configurar sua chave Pix.</span>
            <button onClick={() => navegar('Minha Empresa')}>Cadastrar empresa <ArrowUpRight size={14} /></button></div>}
          <div className="editor">
            <div className="pilha">
              <Painel icone={<FileText />} titulo="Dados do documento">
                <div className="barra-tipo">
                  <div className="segmentado" aria-label="Tipo de documento">{(['Orçamento', 'Recibo'] as const).map(tipo =>
                    <button key={tipo} aria-pressed={d.tipo === tipo} onClick={() => { if (d.tipo !== tipo) setD({ ...d, tipo, prazo: hoje(tipo === 'Recibo' ? 0 : 7) }) }}>{tipo}</button>)}</div>
                  <span className="numero">Nº {codigo(d.numero || arquivo.proximo)}</span>
                </div>
                <div className="campos">
                  <Campo titulo="Nome do cliente" valor={d.cliente} mudar={v => atualizar('cliente', v)} />
                  <Campo titulo="WhatsApp do cliente" valor={d.telefone} tipo="tel" mudar={v => atualizar('telefone', v)} sugestao="(19) 99999-9999" />
                  <Campo titulo="CPF ou CNPJ do cliente (opcional)" valor={d.fiscal} mudar={v => atualizar('fiscal', v)} />
                  <Campo titulo="Data de emissão" tipo="date" valor={d.emissao} mudar={v => atualizar('emissao', v)} />
                  <Campo titulo={d.tipo === 'Orçamento' ? 'Válido até' : 'Data de quitação'} tipo="date" valor={d.prazo} mudar={v => atualizar('prazo', v)} />
                </div>
              </Painel>
              <Painel icone={<ReceiptText />} titulo="Itens e serviços">
                <div className="pilha itens">{d.itens.map((item, i) => {
                  const mudar = (campo: 'descricao' | 'quantidade' | 'unitario', valor: string) =>
                    atualizar('itens', d.itens.map(linha => linha.id === item.id ? { ...linha, [campo]: valor } : linha))
                  return <div className="item" key={item.id}>
                    <Campo titulo="Descrição" valor={item.descricao} limite={240} mudar={v => mudar('descricao', v)} />
                    <Campo titulo="Qtd." valor={item.quantidade} limite={12} decimal mudar={v => mudar('quantidade', v)} />
                    <Campo titulo="Unitário (R$)" valor={item.unitario} limite={18} decimal mudar={v => mudar('unitario', v)} />
                    <button className="botao icone perigo" aria-label={'Remover item ' + (i + 1)} disabled={d.itens.length === 1}
                      onClick={() => atualizar('itens', d.itens.filter(linha => linha.id !== item.id))}><Trash2 size={16} /></button>
                  </div>
                })}</div>
                <button className="botao adicionar" onClick={() => atualizar('itens', [...d.itens, novoItem()])}><Plus size={16} /> Adicionar item</button>
                <div className="campos ajustes">
                  <Campo titulo="Desconto" valor={d.desconto} mudar={v => atualizar('desconto', v)} decimal limite={18} />
                  <label className="campo"><span>Tipo de desconto</span><select value={d.descontoTipo}
                    onChange={e => atualizar('descontoTipo', e.target.value === '%' ? '%' : 'R$')}><option>R$</option><option>%</option></select></label>
                  <Campo titulo="Acréscimo ou frete (R$)" valor={d.acrescimo} mudar={v => atualizar('acrescimo', v)} decimal limite={18} />
                </div>
                <label className="campo mt-4"><span>Observações e garantia</span><textarea rows={3} maxLength={4000} value={d.observacoes} onChange={e => atualizar('observacoes', e.target.value)} /></label>
              </Painel>
            </div>
            <div className="pilha resumo">
              <section className="total">
                <h2>Resumo do {d.tipo.toLowerCase()}</h2>
                <dl><div><dt>Subtotal</dt><dd>{reais(totaisAtuais.subtotal)}</dd></div>
                  <div><dt>Desconto</dt><dd>{reais(totaisAtuais.desconto)}</dd></div>
                  <div><dt>Acréscimo ou frete</dt><dd>{reais(totaisAtuais.acrescimo)}</dd></div></dl>
                <div className="valor"><span>Valor total</span><strong>{totaisAtuais.valido ? reais(totaisAtuais.total) : 'Revise os valores'}</strong></div>
                <button className="botao primario" disabled={ocupado || sincronizando} onClick={() => void acao('pdf')}><Download size={17} /> Gerar PDF</button>
                <button className="botao" disabled={ocupado || sincronizando} onClick={() => void acao('whatsapp')}><ArrowUpRight size={17} /> Abrir no WhatsApp</button>
                <button className="botao salvar" disabled={ocupado || sincronizando} onClick={() => void acao('salvar')}>Salvar no histórico</button>
              </section>
              <Painel icone={<QrCode />} titulo={d.tipo === 'Recibo' ? 'Referência Pix' : 'Pagamento via Pix'}>
                {pix ? <div className="pix-cartao">
                  {qr.codigo === pix && <img src={qr.imagem} width="126" height="126" alt="Código QR Pix" />}
                  <span>{d.tipo === 'Recibo' ? 'Valor já quitado' : titular.demonstracao ? 'Pix de demonstração' : titular.recebedor}</span>
                  <label className="campo"><span>Pix Copia e Cola</span><textarea rows={2} readOnly value={pix} onFocus={e => e.target.select()} /></label>
                  <button className="botao" onClick={() => void copiar()}><ClipboardCopy size={16} /> Copiar Pix Copia e Cola</button>
                </div> : <p className="muted">{avisoPix || 'Configure sua chave Pix e informe um valor positivo para gerar o código.'}</p>}
              </Painel>
            </div>
          </div>
        </>}

        {aba === 'Minha Empresa' && <div className="duas">
          <Painel icone={<Building2 />} titulo="Identificação da empresa">
            <div className="logo"><img src={empresa.logo || import.meta.env.BASE_URL + 'marca.svg'} alt="Logo da empresa" />
              <label className="campo"><span>Logo da empresa</span><input type="file" accept="image/png,image/jpeg" onChange={e => logo(e.target.files?.[0])} /></label>
              {empresa.logo && <button className="botao" onClick={() => setEmpresa({ ...empresa, logo: '' })}>Remover</button>}
            </div>
            <div className="campos">{([
              ['nome', 'Nome fantasia'], ['razao', 'Razão social'], ['documento', 'CPF ou CNPJ'],
              ['telefone', 'Telefone'], ['email', 'E-mail'], ['endereco', 'Endereço'],
            ] as const).map(([chave, titulo]) => <Campo key={chave} titulo={titulo} valor={empresa[chave]}
              mudar={valor => setEmpresa({ ...empresa, [chave]: valor })} />)}</div>
          </Painel>
          <Painel icone={<QrCode />} titulo="Recebimento via Pix">
            <div className="pilha">
              <label className="campo"><span>Tipo de chave Pix</span><select value={empresa.tipoChave}
                onChange={e => setEmpresa({ ...empresa, tipoChave: e.target.value as Empresa['tipoChave'] })}>
                {tiposChave.map(tipo => <option key={tipo}>{tipo}</option>)}</select></label>
              <Campo titulo="Chave Pix" valor={empresa.chave} mudar={chave => setEmpresa({ ...empresa, chave })} />
              <Campo titulo="Nome do recebedor" valor={empresa.recebedor} mudar={v => setEmpresa({ ...empresa, recebedor: v })} />
              <Campo titulo="Cidade do recebedor" valor={empresa.cidade} mudar={v => setEmpresa({ ...empresa, cidade: v })} />
              <p className="muted">O BR Code usa caracteres ASCII, com até 25 para o nome e 15 para a cidade.</p>
              <button className="botao primario" disabled={sincronizando} onClick={() => void salvarEmpresa()}><Check size={17} /> Salvar empresa</button>
            </div>
          </Painel>
        </div>}

        {aba === 'Histórico' && <Painel icone={<History />} titulo="Documentos salvos">
          <Campo titulo="Buscar por cliente" valor={busca} mudar={setBusca} sugestao="Digite o nome do cliente" />
          {!!arquivo.rascunhosRecuperados?.length && <div className="historico">
            <p className="muted">Rascunhos recuperados do armazenamento anterior</p>
            {arquivo.rascunhosRecuperados.map(rascunho => <article key={rascunho.id}>
              <b>{rascunho.cliente || 'Rascunho sem cliente'}</b>
              <div className="acoes">
                <button className="botao" disabled={sincronizando} onClick={() => { setD(rascunho); navegar('Editor') }}>Abrir rascunho</button>
                <button className="botao perigo" disabled={sincronizando} onClick={() => {
                  if (!window.confirm('Excluir o rascunho recuperado?')) return
                  const rascunhosRecuperados = arquivo.rascunhosRecuperados?.filter(item => item.id !== rascunho.id)
                  const atual = d.id === rascunho.id ? novoDocumento() : d
                  void persistir({ ...arquivo, rascunhosRecuperados }, atual)
                    .then(() => { if (atual !== d) setD(anterior => anterior === d ? atual : anterior) })
                    .catch(erro => setFalha(erro.message))
                }}>Excluir rascunho</button>
              </div>
            </article>)}
          </div>}
          <div className="historico">{arquivo.registros.filter(r => r.cliente.toLocaleLowerCase('pt-BR').includes(busca.trim().toLocaleLowerCase('pt-BR'))).map(r =>
            <article key={r.id}><div><b>{r.cliente}</b><p>{r.tipo} {codigo(r.numero)} · {dataBr(r.emissao)} · {reais(totais(r).total)}</p></div>
              <div className="acoes">
                <button className="botao" disabled={sincronizando} onClick={() => void historico(r, 'abrir')}>Abrir</button>
                <button className="botao" disabled={sincronizando} onClick={() => void historico(r, 'duplicar')}>Duplicar</button>
                {r.tipo === 'Orçamento' && <button className="botao" disabled={sincronizando} onClick={() => void historico(r, 'converter')}>Converter em recibo</button>}
                <button className="botao perigo" disabled={sincronizando} onClick={() => void historico(r, 'excluir')}>Excluir</button>
              </div></article>)}
            {!arquivo.registros.some(r => r.cliente.toLocaleLowerCase('pt-BR').includes(busca.trim().toLocaleLowerCase('pt-BR'))) &&
              <p className="muted">Nenhum documento encontrado.</p>}</div>
        </Painel>}

        {aba === 'Validar Pix' && <div className="duas">
          <Painel icone={<QrCode />} titulo="Código Pix Copia e Cola">
            <label className="campo"><span>Cole o código completo</span><textarea rows={7} value={entrada} maxLength={8192}
              onChange={e => { setEntrada(e.target.value); setPixVerificado(null); setErroPix('') }} /></label>
            <button className="botao primario mt-4" disabled={!entrada.trim()} onClick={validar}><ShieldCheck size={17} /> Validar código</button>
            {erroPix && <p className="erro mt-4" role="alert">{erroPix}</p>}
          </Painel>
          <Painel icone={<ShieldCheck />} titulo="Dados do BR Code">
            {pixVerificado ? <><p className="sucesso">CRC16 válido</p>
              <dl className="resultado">{[
                ['Recebedor', pixVerificado.nome], ['Cidade', pixVerificado.cidade],
                ['Chave Pix', pixVerificado.chave ?? 'Não informada no código'],
                ...(pixVerificado.url ? [['Endereço da cobrança dinâmica', pixVerificado.url]] : []),
                ['Identificador (txid)', pixVerificado.txid ?? 'Não informado'],
                ['Valor', pixVerificado.centavos === null ? 'Não informado' : reais(pixVerificado.centavos)],
              ].map(([nome, valor]) => <div key={nome}><dt>{nome}</dt><dd>{valor}</dd></div>)}</dl></> :
              <p className="muted">O resultado aparece aqui depois da validação.</p>}
            <p className="muted mt-4">A verificação é local. Confirme o titular e os dados da cobrança no aplicativo do seu banco.</p>
          </Painel>
        </div>}

        </fieldset>
        <footer className="rodape"><ShieldCheck size={15} /> Seus documentos ficam na sua conta no Supabase. <CreditoMarca /></footer>
      </div>
      {(aviso || falha) && <div className={'notificacao ' + (falha ? 'erro' : 'sucesso')} role={falha ? 'alert' : 'status'}>
        {falha || aviso}<button className="botao" onClick={() => { setAviso(''); setFalha('') }}>Fechar</button>
      </div>}
    </main>
  </div>
}

function EditorDaConta({ api, conta, sair }: { api: SupabaseClient; conta: string; sair: () => void }) {
  const [inicial, setInicial] = useState<ArquivoRemoto>()
  const [erro, setErro] = useState('')
  const [tentativa, setTentativa] = useState(0)

  useEffect(() => {
    const controle = new AbortController()
    setErro('')
    void carregarArquivo(api, conta, controle.signal).then(dados => {
      if (!controle.signal.aborted) setInicial(dados)
    }).catch(falha => {
      if (!controle.signal.aborted) setErro(falha.message)
    })
    return () => controle.abort()
  }, [api, conta, tentativa])

  if (inicial) return <App inicial={inicial} api={api} conta={conta} sair={sair} />
  return <main className="conteudo">
    <h1>{erro ? 'Não foi possível abrir seu arquivo' : 'Carregando seus documentos'}</h1>
    {erro && <p className="erro" role="alert">{erro}</p>}
    <div className="acoes mt-4">
      {erro && <button className="botao primario" onClick={() => setTentativa(valor => valor + 1)}>Tentar novamente</button>}
      <button className="botao" onClick={sair}>Sair</button>
    </div>
  </main>
}

createRoot(document.getElementById('root')!).render(
  <Acesso editor={(api, conta, sair) => <EditorDaConta key={conta} api={api} conta={conta} sair={sair} />} />,
)
