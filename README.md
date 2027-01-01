# MesaFlow

Plataforma de gestão para restaurantes. Este repositório contém o site comercial, uma demonstração local e a primeira base de backend Firebase.

## Acesso rápido

- Site comercial: https://thurzinnxx27-pixel.github.io/MesaFlow/
- Demonstração local: https://thurzinnxx27-pixel.github.io/MesaFlow/demo.html

## Estado real do projeto em 1º de janeiro de 2027

### Disponível no repositório
- Página comercial com planos de lançamento planejados e avisos sobre disponibilidade.
- Página pública cardapio.html com busca, categorias, carrinho e checkout para entrega/retirada; fica bloqueada até receber a configuração Firebase e App Check.
- Demonstração interativa com dados fictícios salvos apenas no navegador.
- Regras Firestore iniciais com isolamento por restaurante e acesso negado por padrão.
- Funções Cloud Functions para criar restaurante, publicar snapshot de cardápio público, receber pedido público com preço calculado no servidor e atualizar status de pedido.
- Documentação de escopo, dados, configuração, privacidade e preparação comercial.

### Ainda não disponível para uso real
- Projeto Firebase criado e vinculado.
- Configuração do Firebase Web e App Check no frontend.
- Login, criação de conta e painel conectados ao backend.
- Convite e gerenciamento de funcionários.
- Fluxo administrativo para publicar o cardápio usando a função publishPublicMenu (a tela de gestão ainda falta).
- Sincronização real entre salão, cozinha, caixa e delivery.
- Caixa, pagamentos, estoque por ingredientes, fichas técnicas e relatórios de produção.
- Backup/restauração testados, política de privacidade definitiva e termos comerciais.
- Testes de segurança em emulador e piloto de restaurante.

**Não vender nem colocar dados de clientes reais na versão atual.** A demonstração não se conecta às funções Firebase.

## Estrutura

- index.html — site comercial.
- demo.html — demonstração local.
- firestore.rules — regras iniciais de segurança multi-restaurante.
- firebase.json — configuração do Firebase CLI e emuladores.
- functions/index.js — funções de servidor.
- docs/ — documentos internos e instruções.

## Próximo passo técnico

Siga docs/CONFIGURAR-FIREBASE.md para criar um projeto Firebase exclusivo, habilitar Authentication, Firestore e App Check, configurar faturamento para Cloud Functions e executar os testes locais. Não publicar as funções sem configurar App Check.

Nunca publicar chaves privadas, service accounts, senhas ou tokens.
