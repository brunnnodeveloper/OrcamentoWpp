import { jsPDF } from 'jspdf'
import { codigo, dataBr, decimal, reais, totais, type Registro } from './dados'

export function baixarPdf(d: Registro, pix: string, qr: string) {
  const pdf = new jsPDF({ format: 'a4', unit: 'mm', compress: true })
  const resumo = totais(d)
  const empresa = d.empresa
  const margem = 16
  const largura = 178
  let y = 20

  function espaco(altura: number) {
    if (y + altura <= 278) return
    pdf.addPage()
    y = 20
  }

  function texto(conteudo: string, tamanho = 10, negrito = false) {
    pdf.setFont('helvetica', negrito ? 'bold' : 'normal')
    pdf.setFontSize(tamanho)
    const altura = tamanho * 0.45
    for (const linha of pdf.splitTextToSize(conteudo, largura) as string[]) {
      espaco(altura)
      pdf.text(linha, margem, y)
      y += altura
    }
  }

  pdf.setProperties({ title: d.tipo + ' ' + codigo(d.numero), author: empresa.nome })
  pdf.setTextColor(23, 39, 40)
  if (empresa.logo) {
    const imagem = pdf.getImageProperties(empresa.logo)
    const escala = Math.min(36 / imagem.width, 21 / imagem.height)
    pdf.addImage(empresa.logo, imagem.fileType, margem, y - 5, imagem.width * escala, imagem.height * escala)
    y += 22
  }
  texto(empresa.nome, 21, true)
  if (empresa.razao && empresa.razao !== empresa.nome) texto(empresa.razao)
  for (const linha of [empresa.documento, empresa.endereco, [empresa.telefone, empresa.email].filter(Boolean).join(' | ')]) {
    if (linha) texto(linha)
  }
  if (empresa.demonstracao) texto('DEMONSTRAÇÃO — SEM VALIDADE COMERCIAL', 9, true)
  y += 6
  texto(d.tipo + ' ' + codigo(d.numero), 19, true)
  texto('Emissão em ' + dataBr(d.emissao) + ' | ' + (d.tipo === 'Recibo' ? 'Quitação em ' : 'Válido até ') + dataBr(d.prazo))
  texto('Cliente: ' + [d.cliente, d.fiscal, d.telefone].filter(Boolean).join(' | '))
  if (d.tipo === 'Recibo') texto('Declaramos o recebimento de ' + reais(resumo.total) + ' pelos serviços abaixo.')
  y += 8

  function cabecalho() {
    pdf.setFillColor(234, 240, 237)
    pdf.rect(margem, y - 5, largura, 8, 'F')
    pdf.setFont('helvetica', 'bold').setFontSize(9)
    pdf.text('Descrição', margem + 2, y)
    pdf.text('Qtd.', 119, y, { align: 'right' })
    pdf.text('Unitário', 155, y, { align: 'right' })
    pdf.text('Total', 191, y, { align: 'right' })
    y += 8
  }

  espaco(18)
  cabecalho()
  d.itens.forEach((item, i) => {
    pdf.setFont('helvetica', 'normal').setFontSize(9)
    const linhas = pdf.splitTextToSize(item.descricao, 85) as string[]
    if (y + linhas.length * 4.5 + 3 > 278) {
      pdf.addPage()
      y = 20
      cabecalho()
      pdf.setFont('helvetica', 'normal').setFontSize(9)
    }
    pdf.text(linhas, margem + 2, y, { lineHeightFactor: 1.36 })
    pdf.text(item.quantidade, 119, y, { align: 'right' })
    pdf.text(reais(Math.round(decimal(item.unitario, 2, 9999999999) * 100)), 155, y, { align: 'right' })
    pdf.text(reais(resumo.linhas[i]), 191, y, { align: 'right' })
    y += linhas.length * 4.5 + 4
  })

  espaco(38)
  y += 4
  texto('Subtotal: ' + reais(resumo.subtotal))
  texto('Desconto: ' + reais(resumo.desconto))
  texto('Acréscimo ou frete: ' + reais(resumo.acrescimo))
  texto('Total: ' + reais(resumo.total), 16, true)
  if (d.observacoes.trim()) {
    y += 6
    espaco(14)
    texto('Observações e garantia', 11, true)
    texto(d.observacoes)
  }
  if (pix && qr) {
    y += 7
    espaco(68)
    texto(d.tipo === 'Recibo' ? 'Referência Pix. Valor já quitado.' : 'Pagamento via Pix', 12, true)
    if (empresa.demonstracao) texto('Chave fictícia. Não efetue pagamentos.', 9)
    pdf.addImage(qr, 'PNG', margem, y, 34, 34)
    y += 39
    texto('Pix Copia e Cola', 9, true)
    texto(pix, 8)
  }
  const paginas = pdf.getNumberOfPages()
  for (let pagina = 1; pagina <= paginas; pagina++) {
    pdf.setPage(pagina).setFontSize(8).setFont('helvetica', 'normal')
    pdf.text(pagina + ' / ' + paginas, 194, 288, { align: 'right' })
  }
  pdf.save((d.tipo === 'Recibo' ? 'recibo-' : 'orcamento-') + codigo(d.numero) + '.pdf')
}
