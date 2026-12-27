# OrcamentoWpp
![OrcamentoWpp Preview](./docs/preview.png)

[Abrir o aplicativo no GitHub Pages](https://brunnnodeveloper.github.io/OrcamentoWpp/)

## Demonstração

Veja como o administrador gera a referência de compra e aprova o acesso do comprador. Na área de trabalho, a demonstração mostra a configuração da empresa, a emissão do orçamento em PDF, a validação do Pix, a preparação da mensagem para o WhatsApp e a conversão do orçamento em recibo. O vídeo tem 52 segundos, em 2×, com legendas em português e sem áudio. A gravação usa dados fictícios.

[![Demonstração animada do OrcamentoWpp](./docs/demonstracao.gif)](https://brunnnodeveloper.github.io/OrcamentoWpp/demonstracao/)

[Assistir ao vídeo](https://brunnnodeveloper.github.io/OrcamentoWpp/demonstracao/) · [Baixar o MP4](./docs/demonstracao.mp4)

## Para que serve

O OrcamentoWpp ajuda eletricistas, mecânicos, técnicos e outros prestadores de serviço a registrar itens, calcular o valor a cobrar e enviar uma proposta sem montar uma planilha a cada atendimento. Quando o cliente paga, é possível converter a proposta em recibo e manter o orçamento original no histórico.

## Como usar

1. Após combinar a compra com o administrador, use a referência recebida por e-mail para criar a conta, confirme seu endereço e aguarde a aprovação. Abra **Minha Empresa** para informar seus dados e configurar uma chave Pix cadastrada no seu banco.
2. No **Editor**, escolha o tipo de documento. Preencha os dados do cliente, as datas, os itens e, se necessário, o desconto, o frete e a garantia.
3. Gere um **PDF A4** ou use **Abrir no WhatsApp** para preparar a mensagem com os itens, o total e o Pix Copia e Cola. O WhatsApp exige conexão e pede que você confirme o envio. Para mandar o PDF, anexe o arquivo baixado na conversa.
4. Use o **Histórico** para buscar por cliente, duplicar, excluir ou converter um orçamento em recibo após confirmar a quitação.
5. Em **Validar Pix**, cole um BR Code para conferir o CRC16 e os campos embutidos. Em códigos dinâmicos, chave e valor podem estar apenas na cobrança mantida pelo provedor. O aplicativo mostra o endereço informado pelo código e a checagem da cobrança continua no banco.

## Instalação e armazenamento

Abra o build publicado em HTTPS e use **Instalar aplicativo** ou **Adicionar à tela inicial** no menu do navegador compatível. Use uma conexão para carregar a área de trabalho, gravar alterações e emitir documentos. Para testar localmente, use o servidor de prévia do build.

O Supabase guarda o perfil, os rascunhos e o histórico por conta. Os documentos salvos preservam o perfil de empresa usado na emissão. Ao abrir a área de trabalho, o app importa o arquivo da versão anterior associado àquela conta e remove a cópia local depois de salvar na nuvem. A exclusão da conta apaga seu arquivo no Supabase. PDFs baixados ficam onde foram salvos.

O Pix usa BR Code estático EMVCo com CRC-16/CCITT-FALSE. O CRC verifica a integridade do código. Confirme a titularidade da chave e o pagamento no banco.

## Desenvolvimento

O aplicativo usa React, TypeScript, Vite, Tailwind CSS, vite-plugin-pwa, qrcode, jsPDF e Vitest. O Supabase Auth gerencia contas e sessões. O banco autoriza o acesso ao painel, e o Supabase guarda os documentos de cada comprador. Veja a [configuração de contas e e-mails](./docs/contas-e-email.md).

Use Node.js 22.12 ou superior. Para rodar localmente, copie os valores públicos de .env.production para .env.local e autorize o endereço do servidor de desenvolvimento nos redirecionamentos do Supabase.

```sh
npm ci
npm run dev
```

Para rodar os testes do Pix, gerar os arquivos de produção e abrir a prévia local:

```sh
npm test
npm run build
npm run preview
```

Publique o diretório `dist/` em um servidor estático com HTTPS para distribuir a versão instalável.
