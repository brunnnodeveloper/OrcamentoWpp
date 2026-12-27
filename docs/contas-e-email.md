# Acesso e e-mail do OrcamentoWpp

## Fluxo de compra

1. Após combinar a compra, o administrador informa nome completo e e-mail em **Referência da compra** e clica em **Gerar e enviar referência**.
2. O comprador recebe o código por e-mail e usa o mesmo endereço para criar a conta. O código vale por sete dias e serve para um único cadastro. Emitir outro para o mesmo endereço substitui o código anterior enquanto não houver cadastro.
3. O Supabase envia a confirmação do e-mail. Após confirmar, o comprador continua pendente até o administrador conferir a compra e aprovar o acesso.
4. O painel solicita o envio do aviso de aprovação. Se o SMTP falhar, a aprovação permanece registrada e o painel oferece **Enviar aviso**.
5. O comprador entra no aplicativo. Para abrir uma nova sessão, é necessária conexão. Se a conexão cair durante o uso, o editor já aberto continua disponível e a autorização é consultada quando a rede volta.

A busca no painel localiza as referências emitidas por nome ou e-mail. Se o e-mail com o código falhar, tente novamente ou copie o código enquanto ele estiver na tela. Depois de fechar a tela, emita um novo código para reenviar. O código em si não é armazenado em texto aberto no banco.

O cadastro não processa pagamentos. Confirme o pagamento no canal de venda antes de emitir a referência. Os documentos ficam no navegador, separados por conta. Os dados da versão anterior ainda ficam no armazenamento antigo deste navegador e não são copiados automaticamente para nenhuma conta.

## Configuração do Supabase Auth

Em **Authentication → URL Configuration**, configure **Site URL** e adicione a mesma URL à lista de redirecionamentos.

https://brunnnodeveloper.github.io/OrcamentoWpp/

Em **Authentication → Sign In / Providers → Email**, mantenha o cadastro habilitado e exija confirmação do e-mail. Configure o mínimo de senha em 12 caracteres.

Em **Authentication → Emails → SMTP Settings**, use as configurações do Hostinger Email.

| Campo | Valor |
| --- | --- |
| Sender email address | engineer@brunnodev.store |
| Sender name | OrcamentoWpp |
| Host | smtp.hostinger.com |
| Port | 465 |
| Username | engineer@brunnodev.store |
| Password | Senha SMTP da caixa, inserida diretamente no painel |

Em **Emails**, configure os modelos com os arquivos [Confirmação de cadastro](../supabase/templates/confirmacao.html) e [Recuperação de senha](../supabase/templates/recuperacao.html). Use os assuntos “Confirme seu e-mail no OrcamentoWpp” e “Redefina sua senha no OrcamentoWpp”.

## Referência de compra e aviso de aprovação

Crie um alias de envio autorizado ou uma caixa dedicada para noreply@brunnodev.store no Hostinger. Se for uma caixa separada, use o usuário e a senha dessa caixa. Se for um alias, confirme que o provedor permite que a conta autenticada use o alias como remetente.

Em **Edge Functions → Secrets**, adicione os seguintes valores diretamente no Supabase.

| Segredo | Valor |
| --- | --- |
| SMTP_USERNAME | Conta Hostinger autorizada a enviar como noreply@brunnodev.store |
| SMTP_PASSWORD | Senha SMTP dessa conta |
| SMTP_APPROVAL_FROM | noreply@brunnodev.store |

A função consulta o usuário autenticado e sua permissão no banco antes de enviar. O SMTP usa TLS na porta 465. As respostas às mensagens automáticas são encaminhadas para engineer@brunnodev.store.

## Primeiro administrador

Use engineer@brunnodev.store e uma senha nova. Para uma conta já cadastrada, confirme a caixa de e-mail e escolha **Esqueci minha senha** para definir a senha sem compartilhá-la. Para cadastrar outro administrador, emita uma referência para o e-mail dele e conclua a confirmação do e-mail antes de conceder o papel.

O administrador é concedido no banco, por um operador do projeto. Após confirmar a identidade, promova o UUID correto da conta e confira a linha retornada:

    update public.compradores
    set papel = 'administrador', status = 'aprovado'
    where id = '<UUID verificado em Authentication → Users>'
      and email = 'engineer@brunnodev.store'
      and email_confirmado
    returning id, email, papel, status;

A URL do projeto e a chave publishable podem ficar no aplicativo. A senha do banco, a senha SMTP e a chave service_role ficam fora do Git e do frontend.
