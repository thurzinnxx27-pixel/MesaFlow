const ALLOWED_ORIGIN = "https://thurzinnxx27-pixel.github.io";
const EXPECTED_APP_ID = "1:263716075086:web:81997ff5bbda02bad3351f";
const MAX_ITEMS = 30;
const MAX_QUANTITY = 20;
const MAX_MONEY = 100000000;

let tokenCache = "";
let tokenExpiry = 0;
let importedKey = null;

function response(data, status = 200, origin = ALLOWED_ORIGIN) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, X-Firebase-AppCheck",
      "Vary": "Origin",
      "Cache-Control": "no-store"
    }
  });
}

function b64url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function json64(value) {
  return b64url(new TextEncoder().encode(JSON.stringify(value)));
}
function pemBuffer(pem) {
  const clean = pem.replace(/-----BEGIN PRIVATE KEY-----/g, "").replace(/-----END PRIVATE KEY-----/g, "").replace(/\s/g, "");
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}
function fail(status, message) {
  const error = new Error(message);
  error.status = status;
  throw error;
}
function text(value, label, max) {
  if (typeof value !== "string") fail(400, label + " é obrigatório.");
  const clean = value.trim();
  if (!clean || clean.length > max) fail(400, label + " está vazio ou excede o limite.");
  return clean;
}
function optionalText(value, max) {
  if (value == null) return "";
  if (typeof value !== "string" || value.length > max) fail(400, "Um texto do pedido excedeu o limite.");
  return value.trim();
}
function validMoney(value) {
  return Number.isSafeInteger(value) && value >= 0 && value <= MAX_MONEY;
}
function validSlug(value) {
  return typeof value === "string" && value.length >= 3 && value.length <= 48
    && /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(value);
}
function randomId() {
  return crypto.randomUUID().replace(/-/g, "");
}

async function googleAccessToken(env) {
  if (tokenCache && Date.now() < tokenExpiry) return tokenCache;
  let account;
  try { account = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT); }
  catch { fail(500, "Configuração da conta de serviço inválida."); }
  if (!account.client_email || !account.private_key) fail(500, "Conta de serviço incompleta.");
  if (!importedKey) {
    importedKey = await crypto.subtle.importKey(
      "pkcs8", pemBuffer(account.private_key.replace(/\\n/g, "\n")),
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]
    );
  }
  const now = Math.floor(Date.now() / 1000);
  const unsigned = json64({ alg: "RS256", typ: "JWT" }) + "." + json64({
    iss: account.client_email,
    scope: "https://www.googleapis.com/auth/cloud-platform",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600
  });
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", importedKey, new TextEncoder().encode(unsigned));
  const assertion = unsigned + "." + b64url(new Uint8Array(signature));
  const result = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion
    })
  });
  const data = await result.json();
  if (!result.ok || !data.access_token) fail(502, "Falha na autenticação segura com o Google.");
  tokenCache = data.access_token;
  tokenExpiry = Date.now() + ((data.expires_in || 3600) - 90) * 1000;
  return tokenCache;
}

async function verifyAppCheck(request, env) {
  const appCheckToken = request.headers.get("X-Firebase-AppCheck");
  if (!appCheckToken || appCheckToken.length > 10000) fail(401, "Verificação de segurança ausente. Atualize a página.");
  const accessToken = await googleAccessToken(env);
  const result = await fetch(
    "https://firebaseappcheck.googleapis.com/v1beta/projects/" + encodeURIComponent(env.FIREBASE_PROJECT_ID) + ":verifyAppCheckToken",
    {
      method: "POST",
      headers: { Authorization: "Bearer " + accessToken, "Content-Type": "application/json" },
      body: JSON.stringify({ appCheckToken })
    }
  );
  const claims = await result.json();
  if (!result.ok) fail(401, "A verificação de segurança falhou. Atualize a página e tente novamente.");
  if (claims.appId && claims.appId !== EXPECTED_APP_ID) fail(401, "Aplicativo não autorizado.");
}

const databaseRoot = (project) => "https://firestore.googleapis.com/v1/projects/" + encodeURIComponent(project) + "/databases/(default)";
function fromFirestoreValue(value) {
  if ("stringValue" in value) return value.stringValue;
  if ("integerValue" in value) return Number(value.integerValue);
  if ("doubleValue" in value) return Number(value.doubleValue);
  if ("booleanValue" in value) return value.booleanValue;
  if ("nullValue" in value) return null;
  if ("timestampValue" in value) return value.timestampValue;
  if ("arrayValue" in value) return (value.arrayValue.values || []).map(fromFirestoreValue);
  if ("mapValue" in value) return fromFirestoreFields(value.mapValue.fields || {});
  return null;
}
function fromFirestoreFields(fields = {}) {
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, fromFirestoreValue(value)]));
}
function toFirestoreValue(value) {
  if (value === null) return { nullValue: null };
  if (typeof value === "string") return { stringValue: value };
  if (typeof value === "boolean") return { booleanValue: value };
  if (Number.isSafeInteger(value)) return { integerValue: String(value) };
  if (typeof value === "number" && Number.isFinite(value)) return { doubleValue: value };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(toFirestoreValue) } };
  if (typeof value === "object") return { mapValue: { fields: toFirestoreFields(value) } };
  fail(500, "Tipo de dado não suportado.");
}
function toFirestoreFields(data) {
  return Object.fromEntries(Object.entries(data).map(([key, value]) => [key, toFirestoreValue(value)]));
}
async function firestoreFetch(path, accessToken, options = {}) {
  const result = await fetch(databaseRoot(options.project) + path, {
    ...options,
    headers: { Authorization: "Bearer " + accessToken, "Content-Type": "application/json", ...(options.headers || {}) }
  });
  const data = result.status === 204 ? null : await result.json().catch(() => ({}));
  if (!result.ok) {
    const error = new Error(data?.error?.message || "Erro ao acessar o banco de dados.");
    error.status = result.status === 409 || result.status === 412 ? 409 : 502;
    throw error;
  }
  return data;
}
function docPath(project, path) {
  return "/documents/" + path.split("/").map(encodeURIComponent).join("/");
}
async function beginTransaction(project, accessToken) {
  return firestoreFetch("/documents:beginTransaction", accessToken, {
    project,
    method: "POST",
    body: JSON.stringify({ options: { readWrite: {} } })
  });
}
async function transactionRead(project, accessToken, transaction, paths) {
  const root = "projects/" + project + "/databases/(default)/documents/";
  const result = await fetch(databaseRoot(project) + "/documents:batchGet", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + accessToken,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      documents: paths.map(path => root + path),
      transaction
    })
  });

  const raw = await result.text();
  if (!result.ok) {
    let message = "Erro ao ler documentos do Firestore.";
    try {
      const data = JSON.parse(raw);
      message = data?.error?.message || message;
    } catch {}
    const error = new Error(message);
    error.status = result.status === 409 || result.status === 412 ? 409 : 502;
    throw error;
  }

  const body = raw.trim();
  if (!body) return [];
  if (body.startsWith("[")) {
    const parsed = JSON.parse(body);
    return Array.isArray(parsed) ? parsed : [parsed];
  }

  try {
    return [JSON.parse(body)];
  } catch {
    return body.split(/\\r?\\n/)
      .map(line => line.trim())
      .filter(Boolean)
      .map(line => JSON.parse(line));
  }
}
function docFromBatchEntry(entry) {
  if (entry.found) return {
    exists: true,
    fields: fromFirestoreFields(entry.found.fields || {}),
    updateTime: entry.found.updateTime,
    name: entry.found.name
  };
  return { exists: false, fields: {}, missing: entry.missing };
}
function createWrite(project, path, fields, transforms = []) {
  const write = {
    update: {
      name: "projects/" + project + "/databases/(default)/documents/" + path,
      fields: toFirestoreFields(fields)
    },
    currentDocument: { exists: false }
  };
  if (transforms.length) write.updateTransforms = transforms.map(fieldPath => ({ fieldPath, setToServerValue: "REQUEST_TIME" }));
  return write;
}
function updateWrite(project, path, fields, updateTime, transforms = []) {
  const write = {
    update: {
      name: "projects/" + project + "/databases/(default)/documents/" + path,
      fields: toFirestoreFields(fields)
    },
    updateMask: { fieldPaths: Object.keys(fields) },
    currentDocument: { updateTime }
  };
  if (transforms.length) write.updateTransforms = transforms.map(fieldPath => ({ fieldPath, setToServerValue: "REQUEST_TIME" }));
  return write;
}
async function commitTransaction(project, accessToken, transaction, writes) {
  return firestoreFetch("/documents:commit", accessToken, {
    project,
    method: "POST",
    body: JSON.stringify({ writes, transaction })
  });
}

async function createOrder(request, env) {
  await verifyAppCheck(request, env);
  let data;
  try { data = await request.json(); } catch { fail(400, "Envie os dados do pedido em formato JSON."); }
  if (!data || typeof data !== "object" || Array.isArray(data)) fail(400, "Pedido inválido.");
  if (!validSlug(data.slug)) fail(400, "Cardápio inválido.");

  const customerName = text(data.customerName, "Nome", 80);
  const phone = text(data.phone, "Telefone", 25);
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 13) fail(400, "Informe um telefone válido com DDD.");
  const channel = data.channel;
  if (!["delivery", "pickup"].includes(channel)) fail(400, "Escolha entrega ou retirada.");
  const address = channel === "delivery" ? text(data.address, "Endereço", 250) : "";
  const note = optionalText(data.note, 500);
  if (!Array.isArray(data.items) || data.items.length < 1 || data.items.length > MAX_ITEMS) fail(400, "O pedido deve conter de 1 a 30 produtos.");
  const seen = new Set();
  const requested = data.items.map(item => {
    if (!item || typeof item.productId !== "string" || !item.productId || item.productId.length > 128) fail(400, "Produto inválido.");
    if (seen.has(item.productId)) fail(400, "Há produtos repetidos no pedido.");
    seen.add(item.productId);
    if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > MAX_QUANTITY) fail(400, "Quantidade inválida.");
    return { productId: item.productId, quantity: item.quantity, note: optionalText(item.note, 160) };
  });

  const project = env.FIREBASE_PROJECT_ID;
  const accessToken = await googleAccessToken(env);
  const menuPath = "publicMenus/" + data.slug;
  const orderId = randomId();
  const orderPath = "restaurants/PLACEHOLDER/orders/" + orderId;
  const contactPath = "restaurants/PLACEHOLDER/orderContacts/" + orderId;
  const transactionInfo = await beginTransaction(project, accessToken);
  if (!transactionInfo.transaction) fail(502, "Não foi possível iniciar a gravação segura do pedido.");
  const transaction = transactionInfo.transaction;

  try {
    const firstEntries = await transactionRead(project, accessToken, transaction, [menuPath]);
    const menuEntry = firstEntries[0];
    if (!menuEntry || !menuEntry.found) fail(404, "Cardápio não encontrado.");
    const menuDoc = docFromBatchEntry(menuEntry);
    const menu = menuDoc.fields;
    if (menu.isPublished !== true || menu.acceptingOrders !== true) fail(409, "Este estabelecimento não está recebendo pedidos agora.");
    if (channel === "delivery" && menu.deliveryEnabled !== true) fail(409, "Entrega não disponível neste cardápio.");
    if (channel === "pickup" && menu.pickupEnabled !== true) fail(409, "Retirada não disponível neste cardápio.");
    const restaurantId = menu.restaurantId;
    if (typeof restaurantId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(restaurantId)) fail(409, "Restaurante inválido no cardápio.");

    const paths = [];
    for (const item of requested) {
      paths.push("publicMenus/" + data.slug + "/products/" + item.productId);
      paths.push("restaurants/" + restaurantId + "/products/" + item.productId);
    }
    const entries = await transactionRead(project, accessToken, transaction, paths);
    const byPath = new Map();
    for (const entry of entries) {
      const fullName = entry.found?.name || entry.missing;
      if (fullName) byPath.set(fullName.split("/documents/")[1], docFromBatchEntry(entry));
    }
    const readDoc = (path) => {
      const doc = byPath.get(path);
      if (!doc) fail(502, "Resposta inesperada do Firestore.");
      return doc;
    };

    let subtotalCents = 0;
    const orderItems = [];
    const writes = [];
    const stockUpdates = [];
    for (const item of requested) {
      const pubPath = "publicMenus/" + data.slug + "/products/" + item.productId;
      const privatePath = "restaurants/" + restaurantId + "/products/" + item.productId;
      const published = readDoc(pubPath);
      const privateProduct = readDoc(privatePath);
      if (!published.exists || !privateProduct.exists) fail(409, "Um produto foi removido. Atualize o cardápio.");
      const p = privateProduct.fields;
      const pub = published.fields;
      if (p.active !== true || p.visibleOnline !== true || pub.active !== true || !validMoney(p.priceCents) || p.priceCents <= 0) {
        fail(409, "Um produto não está mais disponível. Atualize o cardápio.");
      }
      if (pub.priceCents !== p.priceCents || pub.name !== p.name
        || (pub.category || "") !== (p.category || "") || (pub.description || "") !== (p.description || "")) {
        fail(409, "Um produto foi alterado. O restaurante precisa republicar o cardápio.");
      }
      if (p.trackStock === true) {
        if (!Number.isInteger(p.stockQuantity) || p.stockQuantity < item.quantity) fail(409, "Estoque insuficiente para " + p.name + ".");
        stockUpdates.push({ path: privatePath, updateTime: privateProduct.updateTime, before: p.stockQuantity, after: p.stockQuantity - item.quantity, productId: item.productId });
      }
      const lineTotalCents = p.priceCents * item.quantity;
      if (!Number.isSafeInteger(lineTotalCents)) fail(400, "Valor do item inválido.");
      subtotalCents += lineTotalCents;
      orderItems.push({
        productId: item.productId,
        name: p.name,
        unitPriceCents: p.priceCents,
        quantity: item.quantity,
        note: item.note,
        lineTotalCents
      });
    }
    if (!Number.isSafeInteger(subtotalCents) || subtotalCents <= 0) fail(400, "Subtotal inválido.");
    const deliveryFeeCents = channel === "delivery" ? Number(menu.deliveryFeeCents || 0) : 0;
    if (!validMoney(deliveryFeeCents)) fail(409, "Taxa de entrega inválida no cardápio.");
    const totalCents = subtotalCents + deliveryFeeCents;
    if (!Number.isSafeInteger(totalCents)) fail(400, "Total inválido.");

    for (const stock of stockUpdates) {
      writes.push(updateWrite(project, stock.path, { stockQuantity: stock.after }, stock.updateTime, ["updatedAt"]));
      writes.push(createWrite(project,
        "restaurants/" + restaurantId + "/inventoryMovements/" + randomId(),
        {
          productId: stock.productId,
          orderId,
          source: "publicMenu",
          delta: stock.after - stock.before,
          quantityBefore: stock.before,
          quantityAfter: stock.after
        },
        ["createdAt"]
      ));
    }
    writes.push(createWrite(project, "restaurants/" + restaurantId + "/orders/" + orderId, {
      source: "publicMenu",
      channel,
      customer: { name: customerName },
      items: orderItems,
      note,
      subtotalCents,
      deliveryFeeCents,
      totalCents,
      status: "received",
      paymentStatus: "unpaid"
    }, ["createdAt", "updatedAt"]));
    writes.push(createWrite(project, "restaurants/" + restaurantId + "/orderContacts/" + orderId, {
      orderId,
      phone,
      address
    }, ["createdAt"]));

    await commitTransaction(project, accessToken, transaction, writes);
    return { orderId, restaurantName: menu.restaurantName || "Restaurante", subtotalCents, deliveryFeeCents, totalCents };
  } catch (error) {
    try {
      await firestoreFetch("/documents:rollback", accessToken, { project, method: "POST", body: JSON.stringify({ transaction }) });
    } catch {}
    throw error;
  }
}


async function createLead(request, env) {
  await verifyAppCheck(request, env);
  let data;
  try { data = await request.json(); }
  catch { fail(400, "Envie os dados em formato JSON."); }
  if (!data || typeof data !== "object" || Array.isArray(data)) fail(400, "Solicitação inválida.");
  if (typeof data.website === "string" && data.website.trim()) fail(400, "Solicitação inválida.");

  const name = text(data.name, "Nome", 100);
  const businessName = text(data.businessName, "Estabelecimento", 120);
  const phone = text(data.phone, "WhatsApp", 25);
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 13) fail(400, "Informe um WhatsApp válido com DDD.");
  const email = optionalText(data.email, 160);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, "Informe um e-mail válido.");
  const plan = text(data.plan, "Plano", 40);
  const businessType = text(data.businessType, "Tipo de negócio", 60);
  const otherBusinessType = optionalText(data.otherBusinessType, 120);
  const needs = optionalText(data.needs, 1200);
  if (!["Ainda não definido", "Básico", "Profissional", "Completo", "Personalizado"].includes(plan)) {
    fail(400, "Plano de interesse inválido.");
  }
  if (!["Restaurante", "Pizzaria", "Lanchonete", "Bar ou café", "Outro"].includes(businessType)) {
    fail(400, "Tipo de negócio inválido.");
  }
  if (businessType === "Outro" && !otherBusinessType) fail(400, "Informe qual é o tipo de estabelecimento.");

  const leadId = randomId();
  const accessToken = await googleAccessToken(env);
  const fields = {
    name,
    businessName,
    phone,
    email,
    plan,
    businessType,
    otherBusinessType,
    needs,
    source: "website",
    status: "new"
  };
  await firestoreFetch("/documents:commit", accessToken, {
    project: env.FIREBASE_PROJECT_ID,
    method: "POST",
    body: JSON.stringify({
      writes: [createWrite(env.FIREBASE_PROJECT_ID, "platformLeads/" + leadId, fields, ["createdAt"])]
    })
  });
  return { leadId };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (origin && origin !== ALLOWED_ORIGIN) return response({ error: "Origem não permitida." }, 403);
    if (request.method === "OPTIONS") return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, X-Firebase-AppCheck",
        "Access-Control-Max-Age": "86400",
        "Vary": "Origin"
      }
    });
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/health") {
      return response({ ok: true, service: "MesaFlow API", configured: Boolean(env.FIREBASE_SERVICE_ACCOUNT && env.FIREBASE_PROJECT_ID) });
    }
    if (request.method === "POST" && url.pathname === "/verify-app-check") {
      try {
        await verifyAppCheck(request, env);
        return response({ ok: true, appCheck: "verified" });
      } catch (error) {
        return response({ error: error.message || "Falha na validação." }, error.status || 401);
      }
    }
    if (request.method === "POST" && url.pathname === "/orders") {
      try {
        if (!env.FIREBASE_SERVICE_ACCOUNT || !env.FIREBASE_PROJECT_ID) fail(500, "Configuração do servidor incompleta.");
        const result = await createOrder(request, env);
        return response({ ok: true, ...result }, 201);
      } catch (error) {
        const status = error.status || 500;
        const safeMessage = status >= 500 ? "Não foi possível registrar o pedido agora. Tente novamente." : error.message;
        return response({ error: safeMessage }, status);
      }
    }
    if (request.method === "POST" && url.pathname === "/leads") {
      try {
        if (!env.FIREBASE_SERVICE_ACCOUNT || !env.FIREBASE_PROJECT_ID) fail(500, "Configuração do servidor incompleta.");
        const result = await createLead(request, env);
        return response({ ok: true, ...result }, 201);
      } catch (error) {
        const status = error.status || 500;
        const safeMessage = status >= 500 ? "Não foi possível enviar sua solicitação agora. Tente novamente." : error.message;
        return response({ error: safeMessage }, status);
      }
    }
    return response({ error: "Rota não encontrada." }, 404);
  }
};
