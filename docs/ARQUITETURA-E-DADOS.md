# MesaFlow — arquitetura e modelo de dados

## Objetivo

Cada restaurante é um tenant isolado. O identificador do restaurante deve fazer parte do caminho de todos os dados operacionais. Nunca confiar em um restaurantId enviado pelo navegador sem verificar a associação do usuário.

## Estrutura principal

    restaurants/{restaurantId}
      members/{uid}
      products/{productId}
      categories/{categoryId}
      tables/{tableId}
      orders/{orderId}
      orderContacts/{orderId}
      customers/{customerId}
      settings/{settingId}
      cashSessions/{sessionId}
      inventoryMovements/{movementId}
      auditLogs/{logId}

    publicMenus/{slug}
      products/{productId}

## Contratos mínimos

### restaurants/{restaurantId}
- name: string
- ownerUid: string
- status: pilot, active ou suspended
- createdAt, updatedAt: timestamp

### members/{uid}
- uid: string
- role: owner, manager, waiter, kitchen, cashier ou driver
- active: boolean
- createdAt: timestamp

A criação do primeiro restaurante e do proprietário é feita pela função createRestaurant. Não permitir que o navegador crie membros diretamente.

### products/{productId}
- name: string
- description: string opcional
- category: string
- priceCents: integer positivo
- active: boolean
- visibleOnline: boolean
- imageUrl: URL HTTPS opcional
- sortOrder: integer
- trackStock: boolean opcional
- stockQuantity: integer opcional; baixado automaticamente nos pedidos públicos quando trackStock=true

**Dinheiro sempre em centavos inteiros** no banco. Não usar ponto flutuante para valores financeiros.

### publicMenus/{slug}
- slug: string
- restaurantId: string
- restaurantName: string
- isPublished: boolean
- acceptingOrders: boolean
- deliveryEnabled: boolean
- pickupEnabled: boolean
- deliveryFeeCents: integer
- updatedAt: timestamp

### publicMenus/{slug}/products/{productId}
Snapshot público e somente leitura de nome, descrição, categoria, imagem, preço em centavos e posição do produto. O navegador não pode alterar esse snapshot.

### orderContacts/{orderId}
- orderId: string
- phone: string
- address: string (vazio para retirada)
- createdAt: timestamp

Telefone e endereço são dados privados e só podem ser lidos por proprietário, gerente ou entregador. A cozinha lê somente a fila operacional sem esses campos.

### orders/{orderId}
- source: publicMenu ou origem interna identificada
- channel: delivery ou pickup para pedidos públicos
- customer: nome, telefone e endereço (quando entrega)
- items: productId, nome, preço unitário em centavos, quantidade, observação e total da linha
- subtotalCents, deliveryFeeCents, totalCents
- status: received, preparing, ready, out_for_delivery, delivered ou cancelled
- paymentStatus: unpaid, paid ou refunded
- createdAt, updatedAt, lastUpdatedBy

Os pedidos públicos são calculados e gravados por função de servidor. O cliente não envia preço unitário, taxa nem total confiáveis. Quando `trackStock=true`, a função valida e baixa o estoque do produto na mesma transação. Esta baixa se aplica somente aos pedidos públicos do cardápio; pedidos internos do salão ainda não estão integrados ao estoque.

## Regras essenciais

1. Toda leitura operacional exige autenticação e associação ativa ao restaurante.
2. O papel do usuário controla o acesso à operação.
3. Não há acesso direto de cliente a dados de outro restaurante.
4. Telefone e endereço do pedido ficam separados dos dados da fila da cozinha; somente proprietário, gerente e entregador podem ler `orderContacts`.
4. Pedidos e alterações de status passam por funções que validam dados.
5. O cardápio público expõe apenas o snapshot publicado.
6. Dados privados, membros, clientes, caixa, estoque e auditoria nunca são públicos.
7. Imagens não devem conter dados pessoais ou documentos.
8. Fazer backup e testar a restauração antes de armazenar dados reais.

## Limitações desta primeira base

- As funções cobrem criação do restaurante, publicação do cardápio, entrada de pedido público e transições básicas de status.
- Ainda faltam autenticação visual do painel, convite de funcionários, caixa completo, fichas técnicas, estoque por ingrediente, pagamentos, exportação e trilha de auditoria automatizada.
- A demonstração demo.html continua local e não usa este banco.
- O frontend precisa ser integrado a estas funções e ao Firebase antes de qualquer piloto real.
