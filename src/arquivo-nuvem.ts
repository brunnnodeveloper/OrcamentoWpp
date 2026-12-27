import type { SupabaseClient } from '@supabase/supabase-js'
import { novoArquivo, type Arquivo, type Documento } from './dados'

const prefixo = 'orcamentowpp-conta-'
const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i

export interface ArquivoRemoto {
  conteudo: Arquivo
  revisao: number
}

export function apagarArquivoLegado(conta: string) {
  try { localStorage.removeItem(prefixo + conta) } catch { /* O navegador pode impedir acesso ao armazenamento antigo. */ }
}

export async function limparArquivosExcluidos(api: SupabaseClient) {
  try {
    const ids = Object.keys(localStorage).filter(chave => chave.startsWith(prefixo))
      .map(chave => chave.slice(prefixo.length)).filter(id => uuid.test(id))
    for (let inicio = 0; inicio < ids.length; inicio += 30) {
      const { data, error } = await api.rpc('verificar_limpeza_local', { ids: ids.slice(inicio, inicio + 30) })
      if (error) return
      if (Array.isArray(data)) data.forEach(id => { if (typeof id === 'string' && uuid.test(id)) apagarArquivoLegado(id) })
    }
  } catch {
    // A limpeza é tentada de novo quando a conexão voltar ou o app for reaberto.
  }
}

function legado(conta: string): Arquivo | null {
  let bruto: string | null
  try { bruto = localStorage.getItem(prefixo + conta) }
  catch { return null }
  if (!bruto) return null
  const dados = JSON.parse(bruto) as Arquivo
  if (!dados?.empresa || !Array.isArray(dados.registros) || !Number.isSafeInteger(dados.proximo)) {
    throw new Error('O arquivo antigo deste navegador não pôde ser lido.')
  }
  return dados
}

function assinaturaRascunho(rascunho: Documento) {
  return JSON.stringify(rascunho, (_chave, valor: unknown) => {
    if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return valor
    return Object.fromEntries(Object.entries(valor).sort(([a], [b]) => a.localeCompare(b)))
  })
}

export function combinarArquivos(remoto: Arquivo, local: Arquivo): Arquivo {
  const ids = new Set(remoto.registros.map(item => item.id))
  const numeros = new Set(remoto.registros.map(item => item.numero))
  let proximo = Math.max(remoto.proximo, local.proximo, 1)
  const novos = local.registros.filter(item => !ids.has(item.id)).map(item => {
    let numero = item.numero
    if (numeros.has(numero)) {
      while (numeros.has(proximo)) proximo++
      numero = proximo++
    }
    numeros.add(numero)
    proximo = Math.max(proximo, numero + 1)
    return { ...item, numero }
  })
  const rascunhos = new Map<string, Documento>()
  for (const d of [...(remoto.rascunhosRecuperados ?? []), ...(local.rascunhosRecuperados ?? [])]) rascunhos.set(d.id, d)
  if (remoto.rascunho && local.rascunho && assinaturaRascunho(remoto.rascunho) !== assinaturaRascunho(local.rascunho)) {
    rascunhos.set(local.rascunho.id, local.rascunho)
  }
  const registros = [...remoto.registros, ...novos]
  const numeroDoRascunho = (d: Documento): Documento => ({
    ...d, numero: registros.find(item => item.id === d.id)?.numero ?? 0,
  })
  const ativo = remoto.rascunho ?? local.rascunho
  return {
    empresa: remoto.empresa.nome ? remoto.empresa : local.empresa,
    registros,
    proximo,
    rascunho: ativo && numeroDoRascunho(ativo),
    rascunhosRecuperados: [...rascunhos.values()].map(numeroDoRascunho),
    tema: remoto.tema ?? local.tema,
  }
}

export async function salvarArquivo(
  api: SupabaseClient, conta: string, conteudo: Arquivo, revisao: number,
): Promise<ArquivoRemoto> {
  const tabela = api.from('arquivos_compradores')
  const alteracao = revisao === 0
    ? tabela.insert({ comprador_id: conta, conteudo })
    : tabela.update({ conteudo, revisao: revisao + 1 }).eq('comprador_id', conta).eq('revisao', revisao)
  const { data, error } = await alteracao.select('conteudo,revisao').maybeSingle()
  if ((!error && !data) || error?.code === '23505') {
    throw new Error('Este arquivo mudou em outra sessão ou seu acesso foi alterado. Reabra o editor antes de salvar de novo.')
  }
  if (error || !data) throw new Error('Não foi possível salvar no Supabase. Verifique sua conexão e tente novamente.')
  return data as ArquivoRemoto
}

export async function carregarArquivo(api: SupabaseClient, conta: string, sinal: AbortSignal): Promise<ArquivoRemoto> {
  const { data, error } = await api.from('arquivos_compradores').select('conteudo,revisao')
    .eq('comprador_id', conta).abortSignal(sinal).maybeSingle()
  if (error || sinal.aborted) throw new Error('Não foi possível abrir seus documentos no Supabase.')
  const remoto = data as ArquivoRemoto | null
  const antigo = legado(conta)
  if (!antigo) return remoto ?? { conteudo: novoArquivo(), revisao: 0 }
  const conteudo = remoto ? combinarArquivos(remoto.conteudo, antigo) : antigo
  const migrado = await salvarArquivo(api, conta, conteudo, remoto?.revisao ?? 0)
  apagarArquivoLegado(conta)
  return migrado
}
