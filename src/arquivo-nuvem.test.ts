import { expect, it } from 'vitest'
import { combinarArquivos } from './arquivo-nuvem'
import { novoArquivo, novoDocumento, type Registro } from './dados'

it('preserva documentos de dispositivos diferentes e mantém a numeração sem duplicatas', () => {
  const remoto = novoArquivo()
  const local = novoArquivo()
  const primeiro: Registro = { ...novoDocumento(), empresa: remoto.empresa, numero: 1 }
  const segundo: Registro = { ...novoDocumento(), empresa: local.empresa, numero: 1 }
  remoto.registros.push(primeiro)
  local.registros.push(segundo)
  remoto.proximo = 2
  local.proximo = 2
  remoto.rascunho = primeiro
  local.rascunho = segundo

  const combinado = combinarArquivos(remoto, local)
  expect(combinado.registros.map(d => d.numero)).toEqual([1, 2])
  expect(combinado.proximo).toBe(3)
  expect(combinado.rascunhosRecuperados?.[0]).toMatchObject({ id: segundo.id, numero: 2 })
  expect(combinarArquivos(combinado, local).registros).toHaveLength(2)
})
