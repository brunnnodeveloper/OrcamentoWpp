# OrcamentoWpp
![OrcamentoWpp Preview](./docs/preview.png)

[Abrir o aplicativo no GitHub Pages](https://brunnnodeveloper.github.io/OrcamentoWpp/)

## Demonstração

O vídeo mostra a criação de um orçamento com desconto, a geração do PDF, a validação do Pix, a preparação da mensagem para o WhatsApp e a conversão em recibo. A gravação foi acelerada para 2×, com legendas em português e sem áudio.

[![Demonstração animada do OrcamentoWpp](./docs/demonstracao.gif)](https://brunnnodeveloper.github.io/OrcamentoWpp/demonstracao/)

[Assistir ao vídeo](https://brunnnodeveloper.github.io/OrcamentoWpp/demonstracao/) · [Baixar o MP4](./docs/demonstracao.mp4)

## Para que serve

O OrcamentoWpp ajuda eletricistas, mecânicos, técnicos e outros prestadores de serviço a registrar itens, calcular o valor a cobrar e enviar uma proposta sem montar uma planilha a cada atendimento. Quando o cliente paga, é possível converter a proposta em recibo e manter o orçamento original no histórico.

## Como usar

1. Abra **Minha Empresa** para trocar o perfil fictício pelos seus dados, adicionar a logo e configurar uma chave Pix já cadastrada no seu banco.
2. No **Editor**, escolha o tipo de documento. Preencha os dados do cliente, as datas, os itens e, se necessário, o desconto, o frete e a garantia.
3. Gere um **PDF A4** ou use **Abrir no WhatsApp** para preparar a mensagem com os itens, o total e o Pix Copia e Cola. O WhatsApp exige conexão e pede que você confirme o envio. Para mandar o PDF, anexe o arquivo baixado na conversa.
4. Use o **Histórico** para buscar por cliente, duplicar, excluir ou converter um orçamento em recibo após confirmar a quitação.
5. Em **Validar Pix**, cole um BR Code para conferir o CRC16 e os campos embutidos. Em códigos dinâmicos, chave e valor podem estar apenas na cobrança mantida pelo provedor. O aplicativo mostra o endereço informado pelo código e a checagem da cobrança continua no banco.

## Instalação e funcionamento offline

Abra o build publicado em HTTPS e use **Instalar aplicativo** ou **Adicionar à tela inicial** no menu do navegador compatível. Depois que o armazenamento offline estiver pronto, é possível reabrir o aplicativo, editar documentos, validar o Pix e exportar PDFs sem conexão. Para testar localmente, use o servidor de prévia do build.

O app guarda o perfil, o rascunho e o histórico no armazenamento local do navegador. Os documentos salvos preservam o perfil de empresa usado na emissão. Limpar os dados do site apaga o histórico local. Guarde os PDFs que precisar manter.

O Pix usa BR Code estático EMVCo com CRC-16/CCITT-FALSE. O CRC verifica a integridade do código. Confirme a titularidade da chave e o pagamento no banco. A chave fictícia do perfil de demonstração serve para testar o fluxo.

## Desenvolvimento

O aplicativo usa React, TypeScript, Vite, Tailwind CSS, vite-plugin-pwa, qrcode, jsPDF e Vitest. Tudo roda no navegador, sem conta, servidor de aplicação ou chaves de API.

Use Node.js 22.12 ou superior.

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
