// Copie os valores do app Web no Firebase Console.
// Estes dados identificam o app; não coloque service account ou segredos aqui.
export const firebaseConfig = {
  apiKey: "",
  authDomain: "",
  projectId: "",
  appId: ""
};

// Cadastre o domínio do site no App Check e informe a chave reCAPTCHA v3.
export const appCheckSiteKey = "";

export const firebaseConfigured =
  Boolean(firebaseConfig.apiKey && firebaseConfig.authDomain
    && firebaseConfig.projectId && firebaseConfig.appId
    && appCheckSiteKey);
