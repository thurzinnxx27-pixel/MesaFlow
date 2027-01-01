"use strict";

// Execute this script only in a trusted local environment or Cloud Shell.
// Never commit a service-account JSON file to the repository.
const { applicationDefault, initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");

const uid = process.argv[2];
const projectId = process.env.GCLOUD_PROJECT || process.env.FIREBASE_PROJECT_ID;

if (!uid || !projectId) {
  console.error("Uso: GCLOUD_PROJECT=seu-project-id node scripts/set-platform-admin.js UID");
  process.exit(1);
}

initializeApp({
  credential: applicationDefault(),
  projectId
});

async function main() {
  const user = await getAuth().getUser(uid);
  const currentClaims = user.customClaims || {};
  await getAuth().setCustomUserClaims(uid, {
    ...currentClaims,
    platformAdmin: true
  });
  console.log("Permissão platformAdmin concedida ao UID informado.");
  console.log("Faça logout/login novamente para renovar o token de autenticação.");
}

main().catch((error) => {
  console.error("Não foi possível conceder a permissão:", error.message);
  process.exitCode = 1;
});
