"use strict";

const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { onCall, HttpsError } = require("firebase-functions/v2/https");

initializeApp();

const db = getFirestore();

const REGION = "southamerica-east1";
const MAX_PUBLIC_PRODUCTS = 200;
const MAX_ORDER_ITEMS = 30;
const MAX_ITEM_QUANTITY = 20;

function fail(code, message) {
  throw new HttpsError(code, message);
}

function requiredText(value, label, maxLength) {
  if (typeof value !== "string") fail("invalid-argument", label + " é obrigatório.");
  const clean = value.trim();
  if (!clean || clean.length > maxLength) {
    fail("invalid-argument", label + " está vazio ou excede o limite permitido.");
  }
  return clean;
}

function optionalText(value, maxLength) {
  if (value == null) return "";
  if (typeof value !== "string" || value.length > maxLength) {
    fail("invalid-argument", "Um campo de texto excedeu o limite permitido.");
  }
  return value.trim();
}

function requireAuth(request) {
  if (!request.auth) fail("unauthenticated", "Entre na sua conta para continuar.");
  return request.auth.uid;
}

function requireAppCheck(request) {
  if (!request.app) {
    fail("failed-precondition", "A verificação de segurança do aplicativo não foi concluída.");
  }
}

async function getMembership(restaurantId, uid) {
  const ref = db.doc("restaurants/" + restaurantId + "/members/" + uid);
  const snap = await ref.get();
  if (!snap.exists || snap.data().active !== true) {
    fail("permission-denied", "Você não tem acesso a este restaurante.");
  }
  return snap.data();
}

function validSlug(value) {
  return typeof value === "string"
    && value.length >= 3
    && value.length <= 48
    && /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(value);
}

function validMoney(value) {
  return Number.isSafeInteger(value) && value >= 0 && value <= 100000000;
}

exports.createRestaurant = onCall(
  { region: REGION, enforceAppCheck: true, maxInstances: 3 },
  async (request) => {
    const uid = requireAuth(request);
    requireAppCheck(request);
    if (request.auth.token.platformAdmin !== true) {
      fail("permission-denied", "Somente o administrador da MesaFlow pode criar ambientes de restaurantes.");
    }

    const data = request.data || {};
    const name = requiredText(data.name, "Nome do restaurante", 100);
    const ownerUid = requiredText(data.ownerUid, "Usuário responsável", 128);
    try {
      await getAuth().getUser(ownerUid);
    } catch (error) {
      fail("not-found", "O usuário responsável ainda não existe no Firebase Authentication.");
    }

    const restaurantRef = db.collection("restaurants").doc();
    const now = FieldValue.serverTimestamp();

    await db.runTransaction(async (transaction) => {
      transaction.create(restaurantRef, {
        name,
        ownerUid,
        status: "pilot",
        createdAt: now,
        updatedAt: now
      });
      transaction.create(restaurantRef.collection("members").doc(ownerUid), {
        uid: ownerUid,
        role: "owner",
        active: true,
        createdAt: now
      });
      if (uid !== ownerUid) {
        transaction.create(restaurantRef.collection("members").doc(uid), {
          uid,
          role: "manager",
          active: true,
          platformSupport: true,
          createdAt: now
        });
      }
    });

    return { restaurantId: restaurantRef.id };
  }
);

exports.publishPublicMenu = onCall(
  { region: REGION, enforceAppCheck: true, maxInstances: 3 },
  async (request) => {
    const uid = requireAuth(request);
    requireAppCheck(request);
    const data = request.data || {};
    const restaurantId = requiredText(data.restaurantId, "Restaurante", 128);
    const slug = data.slug;

    if (!validSlug(slug)) {
      fail("invalid-argument", "Use um endereço entre 3 e 48 caracteres, com letras minúsculas, números e hífens.");
    }

    const membership = await getMembership(restaurantId, uid);
    if (!["owner", "manager"].includes(membership.role)) {
      fail("permission-denied", "Somente o proprietário ou gerente pode publicar o cardápio.");
    }

    const restaurantRef = db.doc("restaurants/" + restaurantId);
    const restaurantSnap = await restaurantRef.get();
    if (!restaurantSnap.exists) fail("not-found", "Restaurante não encontrado.");

    const menuRef = db.doc("publicMenus/" + slug);
    const currentMenu = await menuRef.get();
    if (currentMenu.exists && currentMenu.data().restaurantId !== restaurantId) {
      fail("already-exists", "Este endereço de cardápio já está sendo utilizado.");
    }

    const productsSnap = await restaurantRef.collection("products")
      .where("active", "==", true)
      .where("visibleOnline", "==", true)
      .limit(MAX_PUBLIC_PRODUCTS + 1)
      .get();

    if (productsSnap.empty) {
      fail("failed-precondition", "Cadastre e marque como visível pelo menos um produto antes de publicar.");
    }
    if (productsSnap.size > MAX_PUBLIC_PRODUCTS) {
      fail("resource-exhausted", "O limite é de " + MAX_PUBLIC_PRODUCTS + " produtos por cardápio público.");
    }

    const deliveryEnabled = data.deliveryEnabled === true;
    const pickupEnabled = data.pickupEnabled === true;
    if (!deliveryEnabled && !pickupEnabled) {
      fail("invalid-argument", "Ative entrega, retirada ou as duas opções.");
    }

    const deliveryFeeCents = data.deliveryFeeCents == null ? 0 : data.deliveryFeeCents;
    if (!validMoney(deliveryFeeCents)) {
      fail("invalid-argument", "A taxa de entrega deve ser informada em centavos.");
    }

    const existingProducts = await menuRef.collection("products").get();
    const newProductIds = new Set(productsSnap.docs.map((productDoc) => productDoc.id));
    const productsToDelete = existingProducts.docs.filter((productDoc) => !newProductIds.has(productDoc.id));
    if (productsToDelete.length + productsSnap.size + 1 > 500) {
      fail("resource-exhausted", "O cardápio excedeu o limite seguro de publicação. Reduza a quantidade de produtos.");
    }

    // Claim the slug transactionally to prevent two restaurants from publishing to it.
    await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(menuRef);
      if (snapshot.exists && snapshot.data().restaurantId !== restaurantId) {
        fail("already-exists", "Este endereço de cardápio já está sendo utilizado.");
      }
      if (!snapshot.exists) {
        transaction.create(menuRef, {
          slug,
          restaurantId,
          isPublished: false,
          createdAt: FieldValue.serverTimestamp()
        });
      }
    });

    const batch = db.batch();
    productsToDelete.forEach((doc) => batch.delete(doc.ref));

    productsSnap.docs.forEach((productDoc) => {
      const product = productDoc.data();
      if (!product.name || !validMoney(product.priceCents) || product.priceCents <= 0) {
        fail("failed-precondition", "Revise nome e preço dos produtos antes de publicar o cardápio.");
      }

      batch.set(menuRef.collection("products").doc(productDoc.id), {
        name: requiredText(product.name, "Nome do produto", 100),
        description: optionalText(product.description, 500),
        category: optionalText(product.category, 60),
        imageUrl: optionalText(product.imageUrl, 1000),
        priceCents: product.priceCents,
        active: true,
        sortOrder: Number.isFinite(product.sortOrder) ? product.sortOrder : 0
      });
    });

    batch.set(menuRef, {
      slug,
      restaurantId,
      restaurantName: restaurantSnap.data().name,
      isPublished: true,
      acceptingOrders: data.acceptingOrders !== false,
      deliveryEnabled,
      pickupEnabled,
      deliveryFeeCents,
      updatedAt: FieldValue.serverTimestamp()
    });

    await batch.commit();

    return {
      slug,
      productCount: productsSnap.size,
      urlPath: "/cardapio.html?loja=" + encodeURIComponent(slug)
    };
  }
);

exports.createPublicOrder = onCall(
  { region: REGION, enforceAppCheck: true, maxInstances: 10 },
  async (request) => {
    requireAppCheck(request);
    const data = request.data || {};
    const slug = data.slug;
    if (!validSlug(slug)) fail("invalid-argument", "Cardápio inválido.");

    const customerName = requiredText(data.customerName, "Nome", 80);
    const phone = requiredText(data.phone, "Telefone", 25);
    const phoneDigits = phone.replace(/\D/g, "");
    if (phoneDigits.length < 10 || phoneDigits.length > 13) {
      fail("invalid-argument", "Informe um telefone válido com DDD.");
    }

    const channel = data.channel;
    if (!["delivery", "pickup"].includes(channel)) {
      fail("invalid-argument", "Escolha entrega ou retirada.");
    }

    const address = channel === "delivery"
      ? requiredText(data.address, "Endereço de entrega", 250)
      : "";

    const customerNote = optionalText(data.note, 500);
    if (!Array.isArray(data.items) || data.items.length < 1 || data.items.length > MAX_ORDER_ITEMS) {
      fail("invalid-argument", "O pedido deve conter entre 1 e " + MAX_ORDER_ITEMS + " produtos.");
    }

    const seen = new Set();
    const requestedItems = data.items.map((item) => {
      if (!item || typeof item.productId !== "string" || item.productId.length > 128) {
        fail("invalid-argument", "Um produto do pedido é inválido.");
      }
      if (seen.has(item.productId)) fail("invalid-argument", "Remova produtos duplicados do pedido.");
      seen.add(item.productId);

      if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > MAX_ITEM_QUANTITY) {
        fail("invalid-argument", "A quantidade de um produto está fora do limite.");
      }

      return {
        productId: item.productId,
        quantity: item.quantity,
        note: optionalText(item.note, 160)
      };
    });

    const menuRef = db.doc("publicMenus/" + slug);
    const menuSnap = await menuRef.get();
    if (!menuSnap.exists) fail("not-found", "Este cardápio não foi encontrado.");

    const menu = menuSnap.data();
    if (menu.isPublished !== true || menu.acceptingOrders !== true) {
      fail("failed-precondition", "Este estabelecimento não está recebendo pedidos agora.");
    }
    if (channel === "delivery" && menu.deliveryEnabled !== true) {
      fail("failed-precondition", "A entrega não está disponível neste cardápio.");
    }
    if (channel === "pickup" && menu.pickupEnabled !== true) {
      fail("failed-precondition", "A retirada não está disponível neste cardápio.");
    }

    const publishedProductRefs = requestedItems.map((item) => menuRef.collection("products").doc(item.productId));
    const privateProductRefs = requestedItems.map((item) => db.doc("restaurants/" + menu.restaurantId + "/products/" + item.productId));
    const orderRef = db.collection("restaurants").doc(menu.restaurantId).collection("orders").doc();

    const result = await db.runTransaction(async (transaction) => {
      const freshMenuSnap = await transaction.get(menuRef);
      if (!freshMenuSnap.exists) fail("not-found", "Este cardápio não foi encontrado.");
      const freshMenu = freshMenuSnap.data();
      if (freshMenu.isPublished !== true || freshMenu.acceptingOrders !== true || freshMenu.restaurantId !== menu.restaurantId) {
        fail("failed-precondition", "Este estabelecimento pausou ou alterou o cardápio. Atualize a página.");
      }
      if (channel === "delivery" && freshMenu.deliveryEnabled !== true) fail("failed-precondition", "A entrega não está disponível neste cardápio.");
      if (channel === "pickup" && freshMenu.pickupEnabled !== true) fail("failed-precondition", "A retirada não está disponível neste cardápio.");
      const productSnaps = await transaction.getAll(...publishedProductRefs, ...privateProductRefs);
      let subtotalCents = 0;
      const stockUpdates = [];

      const orderItems = requestedItems.map((requested, index) => {
        const publishedSnap = productSnaps[index];
        const privateSnap = productSnaps[index + requestedItems.length];
        if (!publishedSnap.exists || !privateSnap.exists) {
          fail("not-found", "Um produto foi removido do catálogo. Atualize o cardápio.");
        }

        const publishedProduct = publishedSnap.data();
        const product = privateSnap.data();
        if (product.active !== true || product.visibleOnline !== true
          || publishedProduct.active !== true
          || !validMoney(product.priceCents) || product.priceCents <= 0) {
          fail("failed-precondition", "Um produto não está mais disponível. Atualize o cardápio.");
        }
        if (publishedProduct.priceCents !== product.priceCents
          || publishedProduct.name !== product.name
          || (publishedProduct.category || "") !== (product.category || "")
          || (publishedProduct.description || "") !== (product.description || "")) {
          fail("failed-precondition", "Um produto foi alterado. O restaurante precisa republicar o cardápio antes de receber este pedido.");
        }

        if (product.trackStock === true) {
          if (!Number.isInteger(product.stockQuantity) || product.stockQuantity < requested.quantity) {
            fail("failed-precondition", "Estoque insuficiente para " + product.name + ".");
          }
          stockUpdates.push({ ref: privateProductRefs[index], productId: requested.productId, before: product.stockQuantity, quantity: product.stockQuantity - requested.quantity });
        }

        const lineTotal = product.priceCents * requested.quantity;
        if (!Number.isSafeInteger(lineTotal)) fail("invalid-argument", "O valor do pedido excedeu o limite.");
        subtotalCents += lineTotal;

        return {
          productId: requested.productId,
          name: product.name,
          unitPriceCents: product.priceCents,
          quantity: requested.quantity,
          note: requested.note,
          lineTotalCents: lineTotal
        };
      });

      if (!Number.isSafeInteger(subtotalCents) || subtotalCents <= 0) {
        fail("invalid-argument", "O total do pedido é inválido.");
      }

      const deliveryFeeCents = channel === "delivery" ? Number(freshMenu.deliveryFeeCents || 0) : 0;
      if (!validMoney(deliveryFeeCents)) fail("failed-precondition", "A taxa de entrega deste cardápio está inválida.");

      const totalCents = subtotalCents + deliveryFeeCents;
      if (!Number.isSafeInteger(totalCents)) fail("invalid-argument", "O total do pedido excedeu o limite.");

      const contactRef = db.doc("restaurants/" + menu.restaurantId + "/orderContacts/" + orderRef.id);
      stockUpdates.forEach((stock) => {
        transaction.update(stock.ref, { stockQuantity: stock.quantity, updatedAt: FieldValue.serverTimestamp() });
        const movementRef = db.collection("restaurants").doc(menu.restaurantId).collection("inventoryMovements").doc();
        transaction.create(movementRef, {
          productId: stock.productId,
          orderId: orderRef.id,
          source: "publicMenu",
          delta: stock.quantity - stock.before,
          quantityBefore: stock.before,
          quantityAfter: stock.quantity,
          createdAt: FieldValue.serverTimestamp()
        });
      });

      transaction.create(orderRef, {
        source: "publicMenu",
        channel: channel === "delivery" ? "delivery" : "pickup",
        customer: { name: customerName },
        items: orderItems,
        note: customerNote,
        subtotalCents,
        deliveryFeeCents,
        totalCents,
        status: "received",
        paymentStatus: "unpaid",
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp()
      });
      transaction.create(contactRef, {
        orderId: orderRef.id,
        phone,
        address,
        createdAt: FieldValue.serverTimestamp()
      });

      return { subtotalCents, deliveryFeeCents, totalCents };
    });

    return { orderId: orderRef.id, restaurantName: menu.restaurantName, ...result };
  }
);

exports.updateOrderStatus = onCall(
  { region: REGION, enforceAppCheck: true, maxInstances: 5 },
  async (request) => {
    const uid = requireAuth(request);
    requireAppCheck(request);

    const data = request.data || {};
    const restaurantId = requiredText(data.restaurantId, "Restaurante", 128);
    const orderId = requiredText(data.orderId, "Pedido", 128);
    const nextStatus = data.status;

    const allowedStatuses = ["received", "preparing", "ready", "out_for_delivery", "delivered", "cancelled"];
    if (!allowedStatuses.includes(nextStatus)) fail("invalid-argument", "Status inválido.");

    const membership = await getMembership(restaurantId, uid);
    if (!["owner", "manager", "kitchen", "cashier", "waiter", "driver"].includes(membership.role)) {
      fail("permission-denied", "Seu perfil não pode atualizar pedidos.");
    }

    const roleTransitions = {
      owner: allowedStatuses,
      manager: allowedStatuses,
      kitchen: ["preparing", "ready"],
      waiter: ["preparing", "delivered"],
      cashier: ["delivered", "cancelled"],
      driver: ["out_for_delivery", "delivered"]
    };
    if (!(roleTransitions[membership.role] || []).includes(nextStatus)) {
      fail("permission-denied", "Seu perfil não pode executar esta mudança de status.");
    }

    const orderRef = db.doc("restaurants/" + restaurantId + "/orders/" + orderId);

    await db.runTransaction(async (transaction) => {
      const orderSnap = await transaction.get(orderRef);
      if (!orderSnap.exists) fail("not-found", "Pedido não encontrado.");

      const order = orderSnap.data();
      const transitions = {
        received: ["preparing", "cancelled"],
        preparing: ["ready", "cancelled"],
        ready: order.channel === "delivery" ? ["out_for_delivery", "delivered"] : ["delivered"],
        out_for_delivery: ["delivered"],
        delivered: [],
        cancelled: []
      };

      if (!(transitions[order.status] || []).includes(nextStatus)) {
        fail("failed-precondition", "Esta mudança de status não é permitida.");
      }

      transaction.update(orderRef, {
        status: nextStatus,
        updatedAt: FieldValue.serverTimestamp(),
        lastUpdatedBy: uid
      });
    });

    return { orderId, status: nextStatus };
  }
);
