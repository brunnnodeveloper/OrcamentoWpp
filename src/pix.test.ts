import { describe, expect, it } from 'vitest'
import { ascii, crc16, gerarPix, normalizarChave, validarPix } from './pix'

const dados = {
  tipo: 'E-mail', chave: 'pix@exemplo.com', nome: 'João da Silva',
  cidade: 'São Paulo', centavos: 12590, txid: 'OW0001',
} as const

describe('BR Code Pix', () => {
  it('reproduz vetores conhecidos do CRC-16/CCITT-FALSE', () => {
    expect(crc16('')).toBe('FFFF')
    expect(crc16('123456789')).toBe('29B1')
    expect(crc16('A')).toBe('B915')
  })

  it('gera os campos e recupera os dados completos', () => {
    const pix = gerarPix(dados)
    expect(pix).toContain('0014br.gov.bcb.pix0115pix@exemplo.com')
    expect(pix).toContain('53039865406125.905802BR')
    expect(validarPix('  ' + pix + '\n')).toEqual({
      nome: 'JOAO DA SILVA', cidade: 'SAO PAULO', chave: 'pix@exemplo.com',
      txid: 'OW0001', centavos: 12590, url: null,
    })
  })

  it('normaliza os cinco tipos de chave', () => {
    expect(normalizarChave('CPF', '123.456.789-09')).toBe('12345678909')
    expect(normalizarChave('CNPJ', '12.345.678/0001-95')).toBe('12345678000195')
    expect(normalizarChave('Telefone', '(19) 99999-9999')).toBe('+5519999999999')
    expect(normalizarChave('E-mail', 'PIX@Exemplo.com')).toBe('pix@exemplo.com')
    expect(normalizarChave('Aleatória', '12345678-1234-4234-8234-123456789ABC')).toBe('12345678-1234-4234-8234-123456789abc')
    expect(() => normalizarChave('E-mail', 'sem endereço')).toThrow('Formato')
  })

  it('limita campos ASCII e rejeita valor e identificador inválidos', () => {
    expect(ascii('São João do Vale Encantado', 15)).toBe('SAO JOAO DO VAL')
    expect(() => gerarPix({ ...dados, centavos: 0 })).toThrow()
    expect(() => gerarPix({ ...dados, txid: 'INV-1' })).toThrow()
  })

  it('rejeita alterações, códigos incompletos e campos duplicados com CRC recalculado', () => {
    const pix = gerarPix(dados)
    expect(() => validarPix(pix.replace('125.90', '125.91'))).toThrow('CRC16')
    expect(() => validarPix(pix.slice(0, -2))).toThrow('CRC16')
    const duplicado = '000201' + pix.slice(0, -4)
    expect(() => validarPix(duplicado + crc16(duplicado))).toThrow('Campo BR Code')
  })

  it('lê Pix dinâmico e preserva valor e chave ausentes', () => {
    const base = '00020101021226390014br.gov.bcb.pix2517pix.example/a12345204000053039865802BR5906OFICINA6008CAMPINAS62070503***6304'
      .replace('5906OFICINA', '5907OFICINA')
    expect(validarPix(base + crc16(base))).toMatchObject({
      centavos: null, chave: null, url: 'pix.example/a1234', txid: '***',
    })
  })
})
