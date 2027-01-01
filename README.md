# MesaFlow

Plataforma de gestão para restaurantes. Este repositório contém o site comercial, uma demonstração local e a primeira base de backend Firebase.

## Acesso rápido

- Site comercial: https://thurzinnxx27-pixel.github.io/MesaFlow/
- Demonstração local: https://thurzinnxx27-pixel.github.io/MesaFlow/demo.html
- Painel inicial (bloqueado até conectar Firebase): https://thurzinnxx27-pixel.github.io/MesaFlow/painel.html
- Modelo do cardápio público (bloqueado até conectar Firebase): https://thurzinnxx27-pixel.github.io/MesaFlow/cardapio.html?loja=SEU_SLUG

## Estado real do projeto em 1º de janeiro de 2027

### Disponível no repositório
- Página comercial com planos de lançamento planejados e avisos sobre disponibilidade.
- Página pública cardapio.html com busca, categorias, carrinho e checkout para entrega/retirada; fica bloqueada até receber a configuração Firebase e App Check.
- Painel painel.html com login, provisionamento de restaurantes para platformAdmin, catálogo, publicação do cardápio e acompanhamento em tempo real dos pedidos.
- Demonstração interativa com dados fictícios salvos apenas no navegador.
- Regras Firestore iniciais com isolamento por restaurante e acesso negado por padrão; dados de contato da entrega separados dos pedidos exibidos à cozinha.
- Funções Cloud Functions para criar restaurante, publicar snapshot de cardápio público, receber pedido público com preço calculado no servidor e atualizar status de pedido.
- Documentação de escopo, dados, configuração, privacidade, preparação comercial e testes de aceitação.

### Ainda não disponível para uso real
- Projeto Firebase criado e vinculado.
- Configuração do Firebase Web e App Check no frontend.
- Fluxo de criação de contas de usuários e convite de funcionários (as contas são criadas manualmente no Firebase Authentication; não existe cadastro público).
- O painel inicial publica o cardápio usando publishPublicMenu; ainda faltam ferramentas administrativas completas e gestão de áreas não cobertas pelo MVP.
- Sincronização real entre salão, cozinha, caixa e delivery.
- Caixa real, integração com pagamentos, gestão de estoque por ingrediente/fichas técnicas e relatórios operacionais completos.
- Geração automática de QR Code do cardápio.
- Cobrança recorrente dos planos MesaFlow.
- Envio automático do formulário comercial (hoje ele apenas prepara uma mensagem para copiar; falta definir o WhatsApp/e-mail oficial).
- Backup/restauração testados, política de privacidade definitiva e termos comerciais.
- Testes de segurança em emulador e piloto de restaurante.

**Não vender nem colocar dados de clientes reais na versão atual.** A demonstração não se conecta às funções Firebase.

## Estrutura

- index.html — site comercial.
- demo.html — demonstração local.
- painel.html e painel.js — painel inicial de acesso, produtos, publicação do cardápio e pedidos.
- cardapio.html e cardapio.js — cardápio público e checkout.
- firebase-config.js — modelo de configuração pública do app Web.
- firestore.rules — regras iniciais de segurança multi-restaurante.
- firebase.json — configuração do Firebase CLI e emuladores.
- functions/index.js — funções de servidor.
- docs/ — documentos internos, instruções e roteiro de testes de aceitação.

## Próximo passo técnico

Siga docs/CONFIGURAR-FIREBASE.md para criar um projeto Firebase exclusivo, habilitar Authentication, Firestore e App Check, configurar faturamento para Cloud Functions e executar os testes locais. Não publicar as funções sem configurar App Check.

Nunca publicar chaves privadas, service accounts, senhas ou tokens.
