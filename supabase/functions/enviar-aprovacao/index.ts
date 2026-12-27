import { createClient } from 'npm:@supabase/supabase-js@2.121.0'
import nodemailer from 'npm:nodemailer@11.4.0'
import { renderizarEmail } from './email.ts'

const app = 'https://brunnnodeveloper.github.io/OrcamentoWpp/'
const suporte = 'engineer@brunnodev.store'
const origem = new URL(app).origin
const headers = {
  'Access-Control-Allow-Origin': origem,
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
}

function resposta(status: number, mensagem: string) {
  return Response.json({ mensagem }, { status, headers })
}

function abrirSmtp(usuario: string, senha: string) {
  return nodemailer.createTransport({
    host: 'smtp.hostinger.com',
    port: 465,
    secure: true,
    auth: { user: usuario, pass: senha },
    connectionTimeout: 12000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  })
}

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
  if (request.method !== 'POST') return resposta(405, 'Método indisponível.')

  const token = request.headers.get('Authorization')?.match(/^Bearer ([^\s]+)$/i)?.[1]
  if (!token) return resposta(401, 'Sessão necessária.')
  const url = Deno.env.get('SUPABASE_URL')!
  const api = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: 'Bearer ' + token } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: autenticacao, error: erroAuth } = await api.auth.getUser(token)
  if (erroAuth || !autenticacao.user?.email_confirmed_at) return resposta(401, 'Sessão inválida.')
  const { data: autor } = await api.from('compradores').select('papel,status,email_confirmado')
    .eq('id', autenticacao.user.id).maybeSingle()
  if (autor?.papel !== 'administrador' || autor.status !== 'aprovado' || !autor.email_confirmado) {
    return resposta(403, 'Acesso exclusivo para administradores.')
  }

  const corpo = await request.json().catch(() => null)
  const senha = Deno.env.get('SMTP_PASSWORD')
  const usuario = Deno.env.get('SMTP_USERNAME')
  const remetente = Deno.env.get('SMTP_APPROVAL_FROM') || 'noreply@brunnodev.store'
  if (!senha || !usuario) return resposta(503, 'O envio por SMTP ainda precisa ser configurado.')

  if (corpo?.referencia !== undefined) {
    const codigo = corpo.referencia
    if (typeof codigo !== 'string' || !/^OW-[A-F0-9]{32}$/.test(codigo)) return resposta(400, 'Referência inválida.')
    const { data: destino, error } = await api.rpc('destino_referencia', { referencia: codigo })
    if (error || !destino) return resposta(409, 'A referência não está disponível para envio.')
    const transporte = abrirSmtp(usuario, senha)
    try {
      const envio = await transporte.sendMail({
        from: { name: 'Orçamento Whatsapp', address: remetente },
        to: { name: '', address: destino as string },
        replyTo: suporte,
        subject: 'Sua referência de compra do Orçamento Whatsapp',
        html: renderizarEmail({
          titulo: 'Sua referência de compra',
          texto: 'Use este código e o mesmo endereço de e-mail para criar sua conta. A referência vale por sete dias e pode ser usada uma única vez.',
          codigo,
          acao: 'Criar minha conta',
          url: app,
          rodape: 'Depois de confirmar seu e-mail, aguarde a liberação. Para ajuda, responda a esta mensagem.',
        }),
        text: 'Olá!\n\nSua referência de compra é: ' + codigo
          + '\n\nAbra ' + app + ' e selecione Criar conta.'
          + ' Use o mesmo e-mail que recebeu esta mensagem e informe a referência de compra.'
          + ' O código é válido por sete dias a partir da emissão e pode ser usado uma única vez.'
          + '\n\nConfirme seu e-mail e aguarde a aprovação do administrador. Para ajuda, escreva para ' + suporte + '.',
      })
      if (!envio.accepted?.length) return resposta(502, 'O servidor SMTP não aceitou o destinatário.')
      return resposta(200, 'Referência enviada ao comprador.')
    } catch {
      return resposta(502, 'Não foi possível confirmar o envio da referência.')
    } finally {
      transporte.close()
    }
  }

  const id = corpo?.comprador
  if (typeof id !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
    return resposta(400, 'Comprador inválido.')
  }

  const banco = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const agora = new Date().toISOString()
  const expirado = new Date(Date.now() - 5 * 60 * 1000).toISOString()
  const { data: comprador, error: erroReserva } = await banco.from('compradores')
    .update({ aviso_em_processamento: agora }).eq('id', id).eq('papel', 'comprador')
    .eq('status', 'aprovado').eq('email_confirmado', true).is('aviso_enviado_em', null)
    .or('aviso_em_processamento.is.null,aviso_em_processamento.lt.' + expirado)
    .select('email').maybeSingle()

  if (erroReserva) return resposta(503, 'Não foi possível reservar o envio.')
  if (!comprador) {
    const { data } = await api.from('compradores').select('aviso_enviado_em,status').eq('id', id).maybeSingle()
    return data?.status === 'aprovado' && data.aviso_enviado_em
      ? resposta(200, 'O aviso já foi enviado.')
      : resposta(409, 'O acesso não está aprovado ou há um envio em andamento.')
  }

  const transporte = abrirSmtp(usuario, senha)
  try {
    const envio = await transporte.sendMail({
      from: { name: 'Orçamento Whatsapp', address: remetente },
      to: { name: '', address: comprador.email },
      replyTo: suporte,
      subject: 'Seu acesso ao Orçamento Whatsapp foi aprovado',
      html: renderizarEmail({
        titulo: 'Seu acesso foi liberado',
        texto: 'Sua compra foi conferida. Entre com a conta cadastrada para criar seus orçamentos e recibos.',
        acao: 'Entrar no aplicativo',
        url: app,
        rodape: 'Esta é uma mensagem automática. Para ajuda, responda a esta mensagem.',
      }),
      text: 'Olá!\n\nSeu acesso ao Orçamento Whatsapp foi aprovado. Entre com a conta que você cadastrou:\n'
        + app + '\n\nEsta é uma mensagem automática. Se precisar de ajuda, escreva para ' + suporte + '.',
    })
    if (!envio.accepted?.length) throw new Error('O servidor SMTP não aceitou o destinatário.')
  } catch {
    await banco.from('compradores').update({ aviso_em_processamento: null })
      .eq('id', id).eq('aviso_em_processamento', agora)
    return resposta(502, 'Não foi possível entregar a mensagem ao servidor SMTP.')
  } finally {
    transporte.close()
  }

  const { error: erroRegistro } = await banco.from('compradores')
    .update({ aviso_em_processamento: null, aviso_enviado_em: new Date().toISOString() })
    .eq('id', id).eq('aviso_em_processamento', agora)
  if (erroRegistro) return resposta(503, 'O provedor aceitou o envio, mas o registro não foi confirmado.')
  return resposta(200, 'Aviso de aprovação enviado.')
})
