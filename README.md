# Run Training

[Acessar o aplicativo](https://gabrielrosa-dev.github.io/sistema-pedidos/)

## Disponibilidade dos produtos

O painel administrativo permite buscar produtos, editar seu nome e alternar entre “Disponível” e “Indisponível”. Para produtos sem preço, informe o preço no painel; ao salvar, o produto é ativado. O nome, o preço e o status são compartilhados com o catálogo pela aba `Disponibilidade`. Não há quantidades, movimentações ou controle de estoque. Os cabeçalhos `Preço`, `Preço promocional`, `Descrição` e `Nome personalizado` são adicionados automaticamente ao formato já existente da aba.

Para ativar a função, copie o conteúdo atualizado de `google-apps-script/Code.gs` para o projeto Apps Script conectado à planilha e publique uma nova versão do Web App. O catálogo de produtos é carregado pelo painel admin e a aba `Disponibilidade` será criada automaticamente. Se existir a aba antiga `Produtos`, ela será renomeada para `Disponibilidade` para preservar os status já salvos.

## Condições de pagamento

Pedidos que atingirem o mínimo de R$ 300,00 podem selecionar pagamento em até 42 dias. As opções parceladas também incluem combinações com vencimento final em 42 dias, respeitando o número de boletos permitido pelo valor do pedido.

## Promoções no catálogo

O banner destaca a imagem, o nome e o preço final promocional por unidade, informando a quantidade mínima quando necessária. Clique no produto para abrir seus detalhes, escolher as opções e a quantidade e adicioná-lo ao pedido. O botão abaixo do banner exibe todas as promoções do mês e permanece no topo ao rolar a página.

## Importar catálogo em PDF

No painel administrativo, use **Importar lista de produtos em PDF** para selecionar a lista de preços digital (PDF com texto selecionável). A prévia mostra os produtos reconhecidos, nomes/preços alterados, novos itens e os produtos que serão removidos. A importação só acontece depois da confirmação explícita; itens ausentes no PDF são excluídos do catálogo. A correspondência é pelo nome atual normalizado: se o nome editado não estiver no PDF, o item será removido e poderá ser reconhecido como novo. Os nomes do PDF substituem os nomes anteriores. Produtos novos recebem uma imagem genérica e os produtos correspondentes mantêm a disponibilidade atual (itens sem preço que passam a ter preço são ativados). As promoções atuais também são mantidas até nova orientação; os preços promocionais existentes continuam aplicados aos produtos correspondentes.

Esta operação torna o catálogo importado a fonte oficial compartilhada com todos os clientes. Antes de usar, atualize `google-apps-script/Code.gs` no projeto Apps Script e publique uma nova versão do Web App. PDF protegido, digitalização sem texto ou lista incompleta é rejeitado sem atualizar a planilha.

## Pedidos, clientes e catálogo (painel admin)

- **Envio pelo WhatsApp:** no Android e no iPhone/iPad, o catálogo tenta abrir o aplicativo WhatsApp diretamente; no computador, abre o WhatsApp Web em outra janela. O navegador pode solicitar autorização para abrir o aplicativo ou bloquear janelas pop-up. Se o aplicativo não abrir, confira a instalação e as permissões de abertura de links do aparelho.
- **Perfil de envio:** abra o catálogo com `?destino=gabriel` ou `?destino=vanderson` antes de instalar o aplicativo. O perfil é salvo no aparelho e continua valendo quando o catálogo abre sem o parâmetro; um novo link com outro perfil atualiza o destino.
- **Histórico por período:** por padrão, os períodos vão do dia 11 ao dia 10 do mês seguinte e são identificados pelo mês de encerramento. Selecione um mês e use **Salvar período** para alterar suas datas; o encerramento deve estar no mês selecionado e o dia anterior ao início deve estar no mês anterior. Os períodos vizinhos são ajustados automaticamente, sem lacunas ou sobreposição, para ambos os administradores. Os cartões de totais e a comissão acompanham o período e os filtros de data e cliente. Datas e períodos usam o horário de São Paulo.
- **Espelho do histórico:** selecione um período, aplique os filtros desejados e clique em **Gerar espelho do histórico**. A lista inclui todos os pedidos correspondentes, mesmo de outras páginas, com data, nome, CNPJ, valor e comissão de cada venda, além dos totais. Na janela aberta, é possível imprimir ou salvar como PDF. Atualize e publique o Apps Script para habilitar a consulta completa.
- **Comissões:** as vendas dos CNPJs informados para Marschell, Adriana Olsemann, Sello e Popadiuk, Marqueza e Cantele recebem 4%; as demais recebem 5%, para ambos os administradores. O CNPJ da Cadmiel ainda precisa ser informado para incluí-la na regra. As vendas anteriores desses clientes são recalculadas na primeira consulta do histórico após a atualização do Apps Script, inclusive na planilha.
- **Editar pedido enviado:** o botão *Editar pedido* abre um editor para alterar quantidades e valores, remover ou adicionar itens; o total e a comissão correspondente ao cliente são recalculados (mínimo R$ 300,00).
- **Razão social obrigatória:** o botão de envio só é liberado depois que a razão social for carregada para o CNPJ informado. O Apps Script também valida esse requisito antes de registrar qualquer pedido. O histórico exibe a razão social (coluna `Razão social`, criada automaticamente na aba `Vendas`; pedidos antigos são preenchidos ao serem listados) e é paginado de 10 em 10.
- **Consulta da razão social:** se a integração aparecer como incompatível, confirme primeiro qual é o projeto Apps Script conectado à planilha e faça um backup do código existente. No projeto correto, atualize `Code.gs` com o conteúdo de `google-apps-script/Code.gs` e reimplante o Web App, executando como proprietário e permitindo acesso aos clientes. Autorize as permissões solicitadas e confira se `assets/js/sheets-config.js` aponta para a URL dessa implantação. Depois, use **Tentar consultar novamente** no catálogo.
- **Notificações no celular do Gabriel:** as vendas enviadas pelo Gabriel podem gerar uma notificação push com a razão social e o valor. Para ativar:
  1. Crie um projeto no Firebase, adicione um app Web e habilite o Firebase Cloud Messaging (API HTTP v1).
  2. Copie `apiKey`, `projectId`, `messagingSenderId` e `appId` para `firebase` em `assets/js/sheets-config.js`. Gere uma chave Web Push (VAPID) nas configurações do Cloud Messaging e copie a chave pública para `vapidKey`.
  3. Crie uma conta de serviço com permissão para enviar mensagens FCM. Nas **Propriedades do script** do Apps Script, configure `FCM_PROJECT_ID`, `FCM_SERVICE_ACCOUNT_EMAIL` e `FCM_SERVICE_ACCOUNT_PRIVATE_KEY` com os dados do projeto. Mantenha a chave privada somente no Apps Script; não a coloque no repositório nem no navegador.
  4. Atualize `google-apps-script/Code.gs` no Apps Script, reimplante o Web App e autorize o acesso externo solicitado.
  5. No celular privado, abra o painel administrativo por HTTPS, entre como Gabriel e toque uma vez em **Ativar notificações**. Permita as notificações no navegador. Depois disso, o painel atualiza o registro automaticamente sempre que Gabriel entrar nele; não é preciso repetir a ativação enquanto a permissão continuar concedida. Esse aparelho fica registrado como destino; registrar outro aparelho substitui o anterior. Em iPhone, instale o painel na Tela de Início antes de ativar, se o navegador exigir.

  A permissão inicial precisa ser concedida pelo usuário e pode ser revogada nas configurações do navegador. O número de telefone não é usado para push: o destino é o aparelho autorizado no painel. Se a notificação falhar, o pedido continua registrado e o catálogo informa que o push não foi enviado.
- **Catálogo:** é possível adicionar produtos, editar o preço de qualquer item e colocar/remover promoções (coluna `Preço promocional` da aba `Disponibilidade`).
- Reimplante o `google-apps-script/Code.gs` e publique uma nova versão do Web App; autorize a nova permissão de acesso externo (`UrlFetchApp`).
