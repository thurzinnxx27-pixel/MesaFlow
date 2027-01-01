// Configuração pública do app Web Firebase. Não inserir segredos.
export const firebaseConfig = {
  apiKey: "AIzaSyCmSyCNSMphdnECdlJAmnOWZZ8YehGOIIU",
  authDomain: "mesaflow-83d83.firebaseapp.com",
  projectId: "mesaflow-83d83",
  appId: "1:263716075086:web:81997ff5bbda02bad3351f"
};

// Cadastre o domínio do site no App Check e informe a chave reCAPTCHA Enterprise (Fraud Defense).
export const appCheckSiteKey = "6LfrllYuAAAAANnzhqeHrlrEGjXRAdNNUWNpud9l";

export const firebaseConfigured =
  Boolean(firebaseConfig.apiKey && firebaseConfig.authDomain
    && firebaseConfig.projectId && firebaseConfig.appId
    && appCheckSiteKey);
