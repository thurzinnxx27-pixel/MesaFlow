# MesaFlow — testes de aceitação antes do piloto

**Não executar com dados reais até revisar as regras, configurar App Check e concluir a implantação.** Os testes devem usar dois restaurantes fictícios, contas de teste e dispositivos/navegadores separados.

## 1. Identidade e isolamento

1. Criar uma conta de administrador da plataforma e atribuir o custom claim platformAdmin.
2. Criar duas contas de proprietário no Firebase Authentication.
3. Entrar como administrador em painel.html e provisionar os restaurantes A e B.
4. Confirmar que o administrador da plataforma recebe perfil manager em cada ambiente e cada proprietário recebe perfil owner.
5. Entrar como proprietário A, abrir o ID do restaurante B e confirmar acesso negado.
6. Tentar ler restaurants/{B}/products, orders, members, customers e settings com o usuário A. Todas as leituras devem falhar.
7. Tentar criar ou alterar documentos de members pelo SDK cliente. A operação deve falhar.
8. Confirmar que não existe cadastro público de restaurante ou atribuição pública de perfil.

## 2. Perfis e dados privados

1. Criar usuários de teste com papéis kitchen, cashier, waiter e driver.
2. Entrar como kitchen: visualizar a fila operacional e itens do pedido; confirmar que telefone e endereço não aparecem.
3. Tentar ler orderContacts/{orderId} com kitchen e waiter: deve falhar.
4. Entrar como driver: ler endereço e telefone dos pedidos e atualizar apenas os estados permitidos.
5. Entrar como cashier: conferir que não pode alterar produtos ou publicar cardápio.
6. Confirmar que somente owner/manager conseguem publicar cardápio e gerenciar produtos.

## 3. Produtos, preços e publicação

1. Cadastrar produto com preço em centavos, categoria, descrição e imagem HTTPS.
2. Marcar produto como ativo e visível online; publicar cardápio com slug exclusivo.
3. Abrir o link público em janela anônima e confirmar que apenas produtos publicados aparecem.
4. Alterar o preço do produto sem republicar. Tentar comprar pelo cardápio antigo: o servidor deve recusar por preço desatualizado.
5. Republicar e confirmar que o preço novo aparece.
6. Desativar ou ocultar o produto sem republicar. Tentar comprá-lo pelo cardápio antigo: o servidor deve recusar.
7. Tentar publicar o mesmo slug para outro restaurante: deve ser recusado.
8. Tentar publicar mais de 200 produtos: deve ser recusado sem publicar uma lista parcial.
9. Desmarcar “Aceitando pedidos online” e confirmar que novos pedidos são recusados.

## 4. Pedidos e estoque online

1. Fazer pedido de entrega com vários itens, observações individuais, telefone e endereço.
2. Confirmar que o servidor recalcula subtotal, taxa e total usando o preço publicado e o catálogo privado; alterar valores no navegador não deve alterar o total do servidor.
3. Fazer pedido de retirada e confirmar que endereço não é exigido nem gravado.
4. Ativar trackStock em um produto com poucas unidades e comprar a quantidade disponível.
5. Confirmar que a quantidade é baixada uma única vez e é criado registro em inventoryMovements.
6. Tentar comprar acima do estoque ou repetir pedido simultâneo em dois dispositivos: não pode haver estoque negativo.
7. Atualizar o produto e confirmar que a baixa do estoque não altera preço nem descrição do cardápio.
8. Confirmar que o estoque nesta versão é aplicado aos pedidos públicos; vendas lançadas no salão ainda não fazem baixa integrada.
9. Testar pedido com zero itens, mais de 30 produtos diferentes, quantidade maior que 20, telefone inválido e endereço ausente para entrega: todos devem ser recusados.

## 5. Fluxo operacional

1. Abrir o painel do mesmo restaurante em dois dispositivos.
2. Fazer pedido pelo cardápio público no terceiro dispositivo.
3. Confirmar que aparece nos dois painéis.
4. Avançar o pedido: recebido → em preparo → pronto → saiu para entrega (quando delivery) → entregue.
5. Confirmar que transições inválidas ou proibidas por perfil são recusadas.
6. Pausar pedidos e confirmar que o cardápio não recebe novas encomendas.
7. Testar queda de internet, reconexão e atualização da fila.

## 6. Segurança e operação

- App Check ativo para o domínio publicado e com enforcement nas quatro callable functions.
- Testar chamadas sem App Check e com token inválido.
- Conferir regras Firestore no Emulator Suite e nos casos negativos acima.
- Configurar alertas de orçamento e monitorar Blaze/Cloud Functions.
- Configurar backup automático e executar uma restauração em projeto de teste.
- Revisar logs para evitar incluir senha, token, endereço ou telefone em mensagens.
- Verificar que os dados dos restaurantes A e B nunca aparecem cruzados.

## Critério de aprovação

Só iniciar um piloto acompanhado quando todos os testes críticos de isolamento, preço, estoque, pedidos e permissões passarem. Não receber mensalidade nem cadastrar dados reais antes de aprovar o teste e definir suporte, privacidade, termos, implantação e cobrança.
