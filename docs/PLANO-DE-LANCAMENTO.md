# MesaFlow — plano de lançamento e preços

**Documento interno de planejamento.** Os valores abaixo são hipóteses de preço para validar com restaurantes-piloto. Não são uma oferta de contratação enquanto a plataforma não estiver implantada, testada e com suporte operacional definido.

## Preços propostos para teste

| Plano | Mensalidade inicial planejada | Público |
|---|---:|---|
| Básico | R$ 79,90 | Operações pequenas que precisam organizar salão, pedidos, cozinha e caixa |
| Profissional | R$ 129,90 | Restaurantes que também precisam de cardápio público e pedidos diretos |
| Completo | R$ 179,90 | Operações que precisam de gestão de estoque, equipe e indicadores mais amplos |
| Personalizado | Sob proposta | Fluxos especiais, unidades adicionais ou integrações específicas |

Os valores devem ser revistos depois dos pilotos. Não oferecer plano anual, desconto vitalício ou promessa de funcionalidades ainda não entregues.

## Escopo planejado por plano

### Básico — R$ 79,90/mês
- Cadastro de produtos e categorias para uso interno.
- Mesas e pedidos do salão.
- Painel de produção/cozinha.
- Caixa básico e fechamento de contas.
- Histórico operacional básico.

### Profissional — R$ 129,90/mês
- Tudo do Básico.
- Cardápio digital público com endereço próprio.
- Pedidos online de retirada e entrega própria.
- Pedidos recebidos automaticamente na fila da cozinha.
- Taxa de entrega configurável.
- Controle simples de estoque por produto nos pedidos feitos pelo cardápio online.
- Baixa automática desse estoque nos pedidos online de entrega e retirada.
- Relatórios operacionais básicos.

### Completo — R$ 179,90/mês
- Tudo do Profissional.
- Fichas técnicas e estoque por ingrediente.
- Gestão de clientes.
- Perfis e permissões de funcionários.
- Indicadores gerenciais e relatórios avançados.

### Personalizado — sob proposta
- Necessidades não previstas nos planos padrão.
- Mais de uma unidade.
- Integrações externas, quando tecnicamente disponíveis.
- Regras específicas de operação.

**Importante:** integração fiscal, emissão de NFC-e/NF-e, integração nativa com iFood/Rappi, pagamentos online, roteirização de entregadores, funcionamento offline, aplicativo nativo e suporte 24 horas não fazem parte da promessa de lançamento. Só poderão ser anunciados quando forem implementados, homologados e suportados.

A geração automática de QR Code ainda não foi adicionada ao painel. Enquanto isso, o endereço público pode ser copiado; não divulgar a função de QR Code como incluída até implementar e testar a geração/ impressão.

## Condições comerciais que precisam ser fechadas

Antes de receber pagamentos, definir por escrito:
1. Se existe taxa de implantação e o que ela cobre.
2. Quantidade de unidades, usuários, dispositivos e pedidos incluídos.
3. Horário e canal de suporte.
4. Prazo de resposta e processo para incidentes.
5. Forma de cobrança, vencimento, cancelamento e reembolso.
6. Política de backup, exportação e retenção de dados.
7. Regras para reajuste e mudança de plano.

O estoque simples desta etapa só baixa produtos vendidos pelo cardápio online. Ainda não há baixa integrada com pedidos lançados no salão. O estoque por ficha técnica/ingrediente permanece evolução futura, não uma função disponível no piloto.

A implantação inicial pode exigir configuração do cardápio, mesas, categorias, produtos e treinamento. Não prometer configuração ilimitada dentro de uma mensalidade baixa. Orçar separadamente qualquer trabalho fora do escopo padrão.

## Como validar se os preços dão lucro

Para cada restaurante-piloto, registrar mensalmente:
- Receita recorrente recebida.
- Custo real de Firebase/Google Cloud, hospedagem, imagens e tráfego.
- Taxas do meio de pagamento e custos fiscais.
- Horas gastas com implantação, treinamento, suporte e correções.
- Quantidade de pedidos, usuários ativos, produtos e imagens.

Cálculo mínimo:

Margem de contribuição = mensalidade recebida - custos variáveis do cliente.

O preço final só deve ser aprovado depois de medir o custo operacional e o tempo de suporte. O preço de R$ 79,90 não pode exigir horas frequentes de atendimento manual sem uma cobrança de implantação compatível.

## Referência de mercado consultada em 1º de janeiro de 2027

- Deli: Inicial R$ 83,90, Avançado R$ 125,90 e Pro R$ 178,90/mês.
- Consumer: planos anunciados a partir de R$ 59,90/mês.
- Saipos: planos anunciados a partir de R$ 240,79/mês.

Essas empresas oferecem combinações diferentes de módulos, suporte, fiscal e integrações. Os preços servem apenas como referência competitiva; não provam que os escopos são equivalentes.

## Critério de abertura comercial

Começar com poucos restaurantes-piloto, acompanhados diretamente. Só abrir contratações regulares depois de validar:
- Pedidos chegando corretamente em dispositivos diferentes.
- Nenhuma mistura de dados entre restaurantes.
- Recuperação de dados e backup.
- Operação durante um expediente real, incluindo falhas de internet e retomada.
- Caixa e relatórios conciliados com as vendas reais.
- Fluxo de suporte que possa ser mantido pelo responsável pelo produto.
