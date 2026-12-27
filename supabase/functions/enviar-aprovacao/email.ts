function escapar(texto: string) {
  return texto.replace(/[&<>"']/g, caractere => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[caractere] ?? caractere))
}

function monograma(tamanho: 40 | 52) {
  return '<table role="presentation" cellpadding="0" cellspacing="0"><tr>'
    + '<td width="' + tamanho + '" height="' + tamanho + '" align="center" valign="middle" bgcolor="#171716"'
    + ' style="width:' + tamanho + 'px;height:' + tamanho + 'px;border:1px solid #776343;border-radius:8px;'
    + 'background:#171716;color:#e2c18b;font-family:Georgia,serif;font-size:' + (tamanho === 40 ? 22 : 27) + 'px;line-height:1;white-space:nowrap">'
    + 'B<span style="font-size:70%">j</span></td></tr></table>'
}

export function assinaturaEmail() {
  return '<table role="presentation" cellpadding="0" cellspacing="0" style="font-family:Arial,sans-serif;line-height:1.5;color:#3e3429"><tr>'
    + '<td style="padding-right:14px;vertical-align:middle">' + monograma(52) + '</td>'
    + '<td style="border-left:2px solid #b99158;padding-left:14px;vertical-align:middle">'
    + '<strong style="font-size:16px;color:#664718">brunnojob</strong><br>'
    + '<span style="font-size:13px">Engenharia de software</span><br>'
    + '<a href="https://brunnojob.tech/" style="color:#76521e;font-size:13px;font-weight:bold">brunnojob.tech</a></td></tr></table>'
}

export function renderizarEmail(dados: {
  titulo: string
  texto: string
  acao: string
  url: string
  rodape: string
  codigo?: string
}) {
  const codigo = dados.codigo ? '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0"><tr>'
    + '<td style="background:#f5ebdb;border:1px solid #dfcaab;border-radius:8px;padding:14px;text-align:center;">'
    + '<strong style="font-family:monospace;color:#4b3219;font-size:16px;word-break:break-all">' + escapar(dados.codigo) + '</strong></td></tr></table>' : ''
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
    + '<title>' + escapar(dados.titulo) + '</title></head>'
    + '<body style="margin:0;padding:0;background:#f5f1ea;font-family:Arial,sans-serif;color:#27221c">'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f1ea"><tr><td align="center" style="padding:26px 12px">'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border:1px solid #e1d8cc;border-radius:12px">'
    + '<tr><td style="background:#171716;color:#fff7eb;border-radius:11px 11px 0 0;border-bottom:2px solid #b99158;padding:17px 22px">'
    + '<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="padding-right:12px">' + monograma(40) + '</td>'
    + '<td style="font-size:16px;font-weight:bold;color:#fff7eb">Orçamento Whatsapp</td></tr></table></td></tr>'
    + '<tr><td style="padding:26px 22px"><h1 style="margin:0 0 12px;font-size:25px;line-height:1.25;color:#27221c">'
    + escapar(dados.titulo) + '</h1><p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#51463b">' + escapar(dados.texto) + '</p>'
    + codigo + '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 17px"><tr><td bgcolor="#e2c18b" style="border-radius:8px">'
    + '<a href="' + escapar(dados.url) + '" style="display:inline-block;padding:12px 17px;color:#282015;text-decoration:none;font-weight:bold;font-size:14px">'
    + escapar(dados.acao) + '</a></td></tr></table>'
    + '<p style="margin:0;font-size:13px;line-height:1.55;color:#655b50">' + escapar(dados.rodape) + '</p></td></tr>'
    + '<tr><td style="padding:17px 22px 20px;border-top:1px solid #e1d8cc;background:#faf7f1;border-radius:0 0 11px 11px">'
    + assinaturaEmail() + '</td></tr></table></td></tr></table></body></html>\n'
}
