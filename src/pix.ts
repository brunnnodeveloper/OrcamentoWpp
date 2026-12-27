const gui = 'br.gov.bcb.pix'
const codificador = new TextEncoder()
const decodificador = new TextDecoder('utf-8', { fatal: true })

export const tiposChave = ['CPF', 'CNPJ', 'E-mail', 'Telefone', 'Aleatória'] as const
export type TipoChave = typeof tiposChave[number]

export function crc16(texto: string): string {
  let crc = 0xffff
  for (const byte of codificador.encode(texto)) {
    crc ^= byte << 8
    for (let bit = 0; bit < 8; bit++) {
      crc = ((crc << 1) ^ (crc & 0x8000 ? 0x1021 : 0)) & 0xffff
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

export function ascii(texto: string, limite: number): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase()
    .replace(/[^A-Z0-9 .'-]/g, ' ').replace(/ +/g, ' ').trim().slice(0, limite).trim()
}

export function normalizarChave(tipo: TipoChave, entrada: string): string {
  const chave = entrada.trim()
  const digitos = chave.replace(/\D/g, '')
  if (tipo === 'CPF' || tipo === 'CNPJ') {
    const tamanho = tipo === 'CPF' ? 11 : 14
    if (digitos.length === tamanho && /^[\d./ -]+$/.test(chave)) return digitos
  }
  if (tipo === 'Telefone' && /^\+?[\d() -]+$/.test(chave)) {
    if (chave.startsWith('+') && /^\+[1-9]\d{7,14}$/.test('+' + digitos)) return '+' + digitos
    if (!chave.startsWith('+') && /^\d{10,11}$/.test(digitos)) return '+55' + digitos
    if (!chave.startsWith('+') && /^55\d{10,11}$/.test(digitos)) return '+' + digitos
  }
  if (tipo === 'E-mail' && /^[!-~]+@[!-~]+\.[!-~]+$/.test(chave) && chave.split('@').length === 2 && chave.length <= 77) return chave.toLowerCase()
  if (tipo === 'Aleatória' && /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(chave)) return chave.toLowerCase()
  throw new Error('Formato de chave Pix inválido para o tipo selecionado.')
}

function campo(id: string, valor: string): string {
  const tamanho = codificador.encode(valor).length
  if (tamanho < 1 || tamanho > 99) throw new Error('Campo Pix vazio ou longo demais.')
  return id + String(tamanho).padStart(2, '0') + valor
}

export function gerarPix(dados: {
  tipo: TipoChave; chave: string; nome: string; cidade: string; centavos: number; txid?: string
}): string {
  const { tipo, cidade, nome, centavos, txid = '***' } = dados
  if (txid !== '***' && !/^[A-Za-z0-9]{1,25}$/.test(txid)) throw new Error('Identificador Pix inválido.')
  if (!Number.isSafeInteger(centavos) || centavos < 1 || centavos > 999999999999) {
    throw new Error('Informe um valor positivo dentro do limite do Pix.')
  }
  const chave = normalizarChave(tipo, dados.chave)
  const valor = Math.floor(centavos / 100) + '.' + String(centavos % 100).padStart(2, '0')
  const corpo = campo('00', '01') + campo('26', campo('00', gui) + campo('01', chave))
    + campo('52', '0000') + campo('53', '986') + campo('54', valor) + campo('58', 'BR')
    + campo('59', ascii(nome, 25)) + campo('60', ascii(cidade, 15))
    + campo('62', campo('05', txid)) + '6304'
  return corpo + crc16(corpo)
}

function lerCampos(texto: string): Map<string, string> {
  const bytes = codificador.encode(texto)
  const campos = new Map<string, string>()
  for (let pos = 0; pos < bytes.length;) {
    const cabecalho = decodificador.decode(bytes.subarray(pos, pos + 4))
    if (!/^\d{4}$/.test(cabecalho)) throw new Error('Estrutura BR Code inválida.')
    const id = cabecalho.slice(0, 2)
    const tamanho = Number(cabecalho.slice(2))
    pos += 4
    if (campos.has(id) || tamanho < 1 || pos + tamanho > bytes.length) throw new Error('Campo BR Code inválido.')
    campos.set(id, decodificador.decode(bytes.subarray(pos, pos + tamanho)))
    pos += tamanho
  }
  return campos
}

export function validarPix(entrada: string) {
  const texto = entrada.trim()
  if (!/6304[0-9A-F]{4}$/i.test(texto) || crc16(texto.slice(0, -4)) !== texto.slice(-4).toUpperCase()) {
    throw new Error('CRC16 inválido. Verifique se você colou o código inteiro.')
  }
  const campos = lerCampos(texto)
  const ids = [...campos.keys()]
  if (ids[0] !== '00' || ids.at(-1) !== '63' || campos.get('00') !== '01'
    || !/^\d{4}$/.test(campos.get('52') ?? '') || campos.get('53') !== '986'
    || campos.get('58') !== 'BR' || !campos.get('59') || !campos.get('60')) {
    throw new Error('O código não contém os campos obrigatórios de um Pix brasileiro.')
  }
  const conta = [...campos].filter(([id]) => Number(id) >= 26 && Number(id) <= 51)
    .map(([, valor]) => lerCampos(valor)).find(c => c.get('00')?.toLowerCase() === gui)
  const chave = conta?.get('01') ?? null
  const url = conta?.get('25') ?? null
  if (!chave && !url) throw new Error('Conta Pix ausente no BR Code.')
  const valor = campos.get('54')
  if (valor && (!/^\d{1,10}(?:\.\d{1,2})?$/.test(valor) || Number(valor) <= 0)) {
    throw new Error('Valor Pix inválido.')
  }
  const txid = campos.has('62') ? lerCampos(campos.get('62')!).get('05') ?? null : null
  return {
    nome: campos.get('59')!, cidade: campos.get('60')!, chave, url, txid,
    centavos: valor ? Math.round(Number(valor) * 100) : null,
  }
}
