import type { TipoChave } from './pix'

export interface Empresa {
  nome: string
  razao: string
  documento: string
  telefone: string
  email: string
  endereco: string
  tipoChave: TipoChave
  chave: string
  recebedor: string
  cidade: string
  logo: string
  demonstracao: boolean
}

export interface Item {
  id: string
  descricao: string
  quantidade: string
  unitario: string
}

export interface Documento {
  id: string
  numero: number
  tipo: 'Orçamento' | 'Recibo'
  cliente: string
  telefone: string
  fiscal: string
  emissao: string
  prazo: string
  itens: Item[]
  desconto: string
  descontoTipo: 'R$' | '%'
  acrescimo: string
  observacoes: string
}

export interface Registro extends Documento {
  empresa: Empresa
}

export const exemplo: Empresa = {
  nome: 'Oficina Horizonte', razao: 'Oficina Horizonte Serviços', documento: '',
  telefone: '', email: 'contato@horizonte.example', endereco: 'Campinas, SP',
  tipoChave: 'E-mail', chave: 'pix@horizonte.example', recebedor: 'OFICINA HORIZONTE',
  cidade: 'CAMPINAS', logo: '', demonstracao: true,
}

export function hoje(dias = 0): string {
  const data = new Date()
  data.setDate(data.getDate() + dias)
  return [data.getFullYear(), data.getMonth() + 1, data.getDate()]
    .map(valor => String(valor).padStart(2, '0')).join('-')
}

export const novoItem = (): Item => ({ id: crypto.randomUUID(), descricao: '', quantidade: '1', unitario: '' })

export function novoDocumento(comExemplo = false): Documento {
  return {
    id: crypto.randomUUID(), numero: 0, tipo: 'Orçamento',
    cliente: comExemplo ? 'Marina Almeida' : '', telefone: '', fiscal: '',
    emissao: hoje(), prazo: hoje(7),
    itens: comExemplo ? [
      { ...novoItem(), descricao: 'Visita técnica e diagnóstico', unitario: '150,00' },
      { ...novoItem(), descricao: 'Instalação de tomadas', quantidade: '3', unitario: '65,00' },
    ] : [novoItem()],
    desconto: '', descontoTipo: 'R$', acrescimo: '',
    observacoes: comExemplo ? 'Garantia de 90 dias sobre a mão de obra.' : '',
  }
}

export function decimal(entrada: string, casas: number, maximo: number): number {
  if (!entrada.trim()) return 0
  const limpo = entrada.trim()
  const normalizado = limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo
  if (!new RegExp('^\\d+(?:\\.\\d{1,' + casas + '})?$').test(normalizado)
    || (limpo.includes(',') && !/^(?:\d+|\d{1,3}(?:\.\d{3})+),\d+$/.test(limpo))) return NaN
  const valor = Number(normalizado)
  return valor <= maximo ? valor : NaN
}

function multiplicarArredondado(a: number, b: number, divisor: number): number {
  if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b)) return NaN
  const base = BigInt(divisor)
  return Number((BigInt(a) * BigInt(b) + base / 2n) / base)
}

export function totais(d: Documento) {
  const linhas = d.itens.map(item => multiplicarArredondado(
    Math.round(decimal(item.quantidade, 3, 999999) * 1000),
    Math.round(decimal(item.unitario, 2, 9999999999) * 100),
    1000,
  ))
  const subtotal = linhas.reduce((soma, valor) => soma + valor, 0)
  const desconto = d.descontoTipo === '%'
    ? multiplicarArredondado(subtotal, Math.round(decimal(d.desconto, 2, 100) * 100), 10000)
    : Math.round(decimal(d.desconto, 2, 9999999999) * 100)
  const acrescimo = Math.round(decimal(d.acrescimo, 2, 9999999999) * 100)
  const total = subtotal - desconto + acrescimo
  return { linhas, subtotal, desconto, acrescimo, total,
    valido: Number.isSafeInteger(subtotal) && Number.isSafeInteger(total)
      && total >= 0 && total <= 999999999999 && desconto <= subtotal }
}

const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
export const reais = (centavos: number) => Number.isFinite(centavos) ? moeda.format(centavos / 100) : 'Indisponível'
export const dataBr = (data: string) => data.split('-').reverse().join('/')
export const codigo = (numero: number) => String(numero).padStart(4, '0')

export interface Arquivo {
  empresa: Empresa
  registros: Registro[]
  proximo: number
  rascunho?: Documento
  tema?: 'claro' | 'escuro'
}

export function lerArquivo(): Arquivo {
  const bruto = localStorage.getItem('orcamentowpp-v1')
  return bruto ? JSON.parse(bruto) as Arquivo : { empresa: exemplo, registros: [], proximo: 1 }
}

export function gravarArquivo(arquivo: Arquivo) {
  localStorage.setItem('orcamentowpp-v1', JSON.stringify(arquivo))
}

export function telefoneWhatsApp(entrada: string): string | null {
  const numero = entrada.replace(/\D/g, '')
  if (/^[1-9]\d[2-9]\d{7,8}$/.test(numero)) return '55' + numero
  return /^55[1-9]\d[2-9]\d{7,8}$/.test(numero) ? numero : null
}
