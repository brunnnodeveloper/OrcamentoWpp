import { expect, it } from 'vitest'
import { novoDocumento, novoItem, totais } from './dados'

it('arredonda meio centavo para cima antes do desconto percentual', () => {
  const documento = novoDocumento()
  documento.itens = [
    { ...novoItem(), quantidade: '1,005', unitario: '1,00' },
    { ...novoItem(), quantidade: '1', unitario: '0,04' },
  ]
  documento.desconto = '50'
  documento.descontoTipo = '%'
  documento.acrescimo = '0,10'
  expect(totais(documento)).toEqual({
    linhas: [101, 4], subtotal: 105, desconto: 53, acrescimo: 10, total: 62, valido: true,
  })
})
