# Configurar o Firebase do MesaFlow

O repositório agora contém regras e funções de backend, mas **não está conectado a um projeto Firebase**. Não existe project ID ou configuração web neste repositório.

## 1. Criar projeto separado

1. Abra https://console.firebase.google.com/.
2. Crie um projeto exclusivo para MesaFlow, sem reutilizar projetos de outras aplicações.
3. Registre um aplicativo Web nas configurações do projeto.
4. Habilite Authentication por e-mail e senha.
5. Crie o banco Cloud Firestore em modo de produção.
6. Escolha a região do banco com cuidado: a localização do Firestore não pode ser trocada depois da criação.
7. Ative App Check para o aplicativo Web e configure reCAPTCHA v3 antes de liberar as funções. Copie apiKey, authDomain, projectId e appId para firebase-config.js e informe a chave pública do reCAPTCHA v3 em appCheckSiteKey.

Não habilite leitura ou gravação pública no Firestore.

## 2. Configurar o repositório

1. Copie .firebaserc.example para .firebaserc.
2. Substitua SUBSTITUA_PELO_PROJECT_ID pelo ID do projeto recém-criado.
3. Instale Node.js 22 e o Firebase CLI. O runtime Node.js 22 está configurado no repositório; confirme a compatibilidade atual no dia da implantação e atualize quando a documentação do Firebase liberar o runtime sucessor.
4. Na raiz do repositório, execute npm install -g firebase-tools.
5. Entre na conta com firebase login.
6. Na pasta functions, execute npm install.
7. Faça primeiro os testes locais; só depois publique.

Comandos úteis:

    firebase use --add
    firebase emulators:start
    firebase deploy --only firestore:rules
    firebase deploy --only functions

## 3. Faturamento e limites

Authentication por e-mail/senha e quotas gratuitas do Firestore podem permitir desenvolvimento inicial com custo baixo. Porém, Cloud Functions for Firebase exige o plano Blaze (pagamento por uso). A base de backend adicionada usa funções para criar restaurantes, publicar cardápios e validar pedidos. Portanto, implantar essas funções exige vincular uma conta de faturamento.

Antes de ativar o Blaze:
- Configure alertas de orçamento no Google Cloud.
- Monitore leituras, gravações, armazenamento, execução e tráfego.
- Teste com dados fictícios.
- Não coloque dados reais até validar regras, App Check e isolamento entre tenants.

O plano Blaze não significa custo fixo zero garantido. Há quotas sem custo, mas o excedente é cobrado por uso. Alertas de orçamento notificam; não devem ser tratados como um bloqueio automático de gastos.

## 4. Configuração do aplicativo Web

A página cardapio.html usa o SDK modular Firebase JavaScript 13.5.1 via CDN. A configuração web do Firebase (apiKey, authDomain, projectId, appId) identifica o aplicativo e pode estar no frontend. Ela não substitui regras de segurança. Nunca publicar:
- Chave privada de service account.
- Arquivo JSON de service account.
- Senhas ou tokens administrativos.
- Segredos de API de terceiros.

As funções usam a identidade de serviço do Firebase Admin SDK no ambiente do Google Cloud. Não enviar credenciais privadas ao GitHub.

## 5. Antes da primeira publicação

- Testar acesso de proprietário, gerente, cozinha, caixa, garçom e usuário sem vínculo.
- Testar que um usuário do Restaurante A não lê nem altera o Restaurante B.
- Testar cardápio publicado, despublicado e pausa de pedidos.
- Testar preço alterado no navegador: o servidor deve continuar usando o preço oficial publicado.
- Testar quantidade inválida, produto inexistente e entrega desativada.
- Testar App Check com tokens válidos e inválidos.
- Simular pedidos em dois dispositivos e conferir a fila da cozinha.
- Configurar backup e testar restauração.

## Referências oficiais

- Configuração Web: https://firebase.google.com/docs/web/setup
- Regras do Firestore: https://firebase.google.com/docs/firestore/security/get-started
- Planos e faturamento: https://firebase.google.com/docs/projects/billing/firebase-pricing-plans
- Cloud Functions: https://firebase.google.com/docs/functions/get-started
