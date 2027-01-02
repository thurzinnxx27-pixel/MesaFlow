import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { initializeAppCheck, ReCaptchaEnterpriseProvider, getToken } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app-check.js";
import { getFirestore, doc, getDoc, collection, getDocs } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
import { firebaseConfig, appCheckSiteKey, firebaseConfigured } from "./firebase-config.js";

const API_URL = "https://mesaflow-api.thurzinnxx27.workers.dev";
const $ = (selector) => document.querySelector(selector);
const money = (cents) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format((Number(cents) || 0) / 100);
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[ch]));
const slug = new URLSearchParams(location.search).get("loja") || "";
const cart = new Map();
let menu = null;
let products = [];
let selectedCategory = "Todas";
let appCheck = null;

function showStatus(message, isError = false) {
  const node = $("#status");
  node.hidden = false;
  node.classList.toggle("error", isError);
  node.textContent = message;
  $("#menuLayout").hidden = true;
}
function hideStatus() {
  $("#status").hidden = true;
  $("#menuLayout").hidden = false;
}
function showToast(message) {
  let node = $(".toast");
  if (!node) {
    node = document.createElement("div");
    node.className = "toast";
    node.setAttribute("role", "status");
    document.body.appendChild(node);
  }
  node.textContent = message;
  node.hidden = false;
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => { node.hidden = true; }, 2600);
}
function categoryList() {
  return ["Todas", ...new Set(products.map((p) => p.category).filter(Boolean).sort((a, b) => a.localeCompare(b, "pt-BR")))];
}
function renderCategories() {
  $("#categories").innerHTML = categoryList().map((category) =>
    '<button type="button" class="category ' + (category === selectedCategory ? "active" : "")
      + '" data-category="' + escapeHtml(category) + '">' + escapeHtml(category) + "</button>"
  ).join("");
}
function renderProducts() {
  const query = $("#search").value.trim().toLocaleLowerCase("pt-BR");
  const filtered = products.filter((product) => {
    const matchesCategory = selectedCategory === "Todas" || product.category === selectedCategory;
    const matchesQuery = (product.name + " " + (product.description || "")).toLocaleLowerCase("pt-BR").includes(query);
    return matchesCategory && matchesQuery;
  });
  $("#products").innerHTML = filtered.map((product) => {
    const image = typeof product.imageUrl === "string" && /^https:\/\//i.test(product.imageUrl)
      ? '<img loading="lazy" src="' + escapeHtml(product.imageUrl) + '" alt="' + escapeHtml(product.name) + '">'
      : '<div class="placeholder" aria-hidden="true">M</div>';
    const button = menu.acceptingOrders === true
      ? '<button type="button" class="add" data-add="' + escapeHtml(product.id) + '">Adicionar</button>'
      : '<button type="button" class="add" disabled>Pedidos fechados</button>';
    return '<article class="product">' + image
      + '<h3>' + escapeHtml(product.name) + '</h3>'
      + '<p>' + escapeHtml(product.description || product.category || "Preparado pelo estabelecimento.") + '</p>'
      + '<div class="product-bottom"><span class="price">' + money(product.priceCents) + '</span>' + button + '</div></article>';
  }).join("") || '<p class="fine">Nenhum produto encontrado nesta busca.</p>';
}
function selectedChannel() {
  return document.querySelector('input[name="channel"]:checked')?.value || (menu.deliveryEnabled ? "delivery" : "pickup");
}
function getTotals(channel = selectedChannel()) {
  const subtotal = [...cart.values()].reduce((sum, item) => sum + item.product.priceCents * item.quantity, 0);
  const deliveryFee = channel === "delivery" ? Number(menu.deliveryFeeCents || 0) : 0;
  return { subtotal, deliveryFee, total: subtotal + deliveryFee };
}
function renderCart() {
  const totalItems = [...cart.values()].reduce((sum, item) => sum + item.quantity, 0);
  $("#cartCount").textContent = totalItems + (totalItems === 1 ? " item" : " itens");
  $("#cartEmpty").hidden = cart.size > 0;
  $("#cartList").innerHTML = [...cart.entries()].map(([id, item]) =>
    '<div class="cart-item" data-cart-item="' + escapeHtml(id) + '"><div class="cart-item-top"><strong>'
    + escapeHtml(item.product.name) + '</strong><small>' + money(item.product.priceCents * item.quantity)
    + '</small></div><div class="cart-actions"><button type="button" class="step" data-step="-1" aria-label="Diminuir">−</button>'
    + '<span class="qty">' + item.quantity + '</span><button type="button" class="step" data-step="1" aria-label="Aumentar">+</button>'
    + '<button type="button" class="remove" data-remove="' + escapeHtml(id) + '">Remover</button></div>'
    + '<input data-note="' + escapeHtml(id) + '" aria-label="Observação para ' + escapeHtml(item.product.name)
    + '" maxlength="160" placeholder="Observação deste item (opcional)" style="width:100%;margin-top:8px;border:1px solid var(--line);background:#142232;color:var(--text);border-radius:9px;padding:8px 9px;font-size:11px">'
    + '</div>'
  ).join("");
  for (const [id, item] of cart) {
    const field = document.querySelector('[data-note="' + CSS.escape(id) + '"]');
    if (field) field.value = item.note;
  }
  updateSummary();
  $("#openCheckout").disabled = cart.size === 0;
}
function updateSummary() {
  const channel = selectedChannel();
  const totals = getTotals(channel);
  $("#subtotal").textContent = money(totals.subtotal);
  $("#fee").textContent = money(totals.deliveryFee);
  $("#feeRow").hidden = channel !== "delivery";
  $("#total").textContent = money(totals.total);
  $("#checkoutSummary").innerHTML = '<div class="summary-row"><span>Subtotal</span><strong>' + money(totals.subtotal)
    + '</strong></div><div class="summary-row"><span>Taxa de entrega</span><strong>' + money(totals.deliveryFee)
    + '</strong></div><div class="summary-row total"><span>Total</span><strong>' + money(totals.total) + '</strong></div>';
}
function setupMethods() {
  const methods = [];
  if (menu.deliveryEnabled) methods.push(["delivery", "Entrega"]);
  if (menu.pickupEnabled) methods.push(["pickup", "Retirada no local"]);
  $("#methodOptions").innerHTML = methods.map(([value, label], index) => {
    const description = value === "delivery" ? "Receba seu pedido no endereço informado." : "Retire diretamente no estabelecimento.";
    return '<label class="method-option' + (index === 0 ? ' selected' : '') + '">'
      + '<input type="radio" name="channel" value="' + value + '" ' + (index === 0 ? "checked" : "") + '>'
      + '<span class="method-option-copy"><strong>' + label + '</strong><small>' + description + '</small></span>'
      + '<span class="method-indicator" aria-hidden="true"></span></label>';
  }).join("");
  $("#addressField").hidden = selectedChannel() !== "delivery";
  $("#address").required = selectedChannel() === "delivery";
}
function addToCart(productId) {
  const product = products.find((item) => item.id === productId);
  if (!product) return;
  if (!cart.has(productId) && cart.size >= 30) return showToast("O pedido pode ter no máximo 30 produtos diferentes.");
  const current = cart.get(productId) || { product, quantity: 0, note: "" };
  if (current.quantity >= 20) return showToast("Limite de 20 unidades por produto.");
  current.quantity += 1;
  cart.set(productId, current);
  renderCart();
  showToast("Produto adicionado ao pedido.");
}
async function submitOrder(event) {
  event.preventDefault();
  if (!cart.size) return;
  const form = $("#checkoutForm");
  if (!form.reportValidity()) return;
  const button = $("#submitOrder");
  const feedback = $("#checkoutFeedback");
  button.disabled = true;
  button.textContent = "Enviando pedido...";
  feedback.textContent = "Validando segurança e enviando seu pedido...";
  try {
    const tokenResult = await getToken(appCheck, false);
    if (!tokenResult?.token) throw new Error("Não foi possível validar a segurança. Atualize a página.");
    const channel = selectedChannel();
    const payload = {
      slug,
      customerName: $("#customerName").value.trim(),
      phone: $("#phone").value.trim(),
      channel,
      address: channel === "delivery" ? $("#address").value.trim() : "",
      note: $("#orderNote").value.trim(),
      items: [...cart.entries()].map(([productId, item]) => ({
        productId,
        quantity: item.quantity,
        note: item.note
      }))
    };
    const response = await fetch(API_URL + "/orders", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Firebase-AppCheck": tokenResult.token
      },
      body: JSON.stringify(payload)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.ok !== true) throw new Error(result.error || "Não foi possível enviar o pedido.");
    $("#checkoutDialog").close();
    cart.clear();
    renderCart();
    form.reset();
    setupMethods();
    updateSummary();
    const receipt = "Pedido recebido com sucesso! Número: " + result.orderId;
    showToast("Pedido enviado ao restaurante!");
    showStatus(receipt + " — Total: " + money(result.totalCents) + ". O pagamento será combinado diretamente com o estabelecimento.", false);
  } catch (error) {
    console.error(error);
    feedback.textContent = error.message || "Falha ao enviar o pedido. Tente novamente.";
    feedback.style.color = "var(--danger)";
  } finally {
    button.disabled = false;
    button.textContent = "Enviar pedido";
  }
}
async function start() {
  if (!slug || !/^[a-z0-9-]{3,48}$/.test(slug)) {
    showStatus("Este link de cardápio está incompleto ou inválido.", true);
    return;
  }
  if (!firebaseConfigured) {
    showStatus("O cardápio ainda não foi conectado ao Firebase.", true);
    return;
  }
  try {
    const app = initializeApp(firebaseConfig);
    appCheck = initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(appCheckSiteKey),
      isTokenAutoRefreshEnabled: true
    });
    const firestore = getFirestore(app);
    const menuSnap = await getDoc(doc(firestore, "publicMenus", slug));
    if (!menuSnap.exists() || menuSnap.data().isPublished !== true) {
      showStatus("Este cardápio não está publicado ou não foi encontrado.", true);
      return;
    }
    menu = menuSnap.data();
    const productsSnap = await getDocs(collection(firestore, "publicMenus", slug, "products"));
    products = productsSnap.docs.map((snapshot) => ({ id: snapshot.id, ...snapshot.data() }))
      .filter((product) => product.active === true && Number.isSafeInteger(product.priceCents) && product.priceCents > 0)
      .sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0));
    if (!products.length) {
      showStatus("O estabelecimento ainda não publicou produtos neste cardápio.", true);
      return;
    }
    $("#restaurantName").textContent = menu.restaurantName || "Cardápio";
    $("#restaurantSubtitle").textContent = menu.acceptingOrders === true
      ? "Escolha seus produtos, adicione ao carrinho e envie seu pedido."
      : "Este estabelecimento está com os pedidos online fechados no momento.";
    document.title = (menu.restaurantName || "Cardápio") + " | MesaFlow";
    setupMethods();
    document.querySelector(".cart").hidden = menu.acceptingOrders !== true;
    document.querySelector(".menu-layout").style.gridTemplateColumns = menu.acceptingOrders === true ? "" : "1fr";
    renderCategories();
    renderProducts();
    renderCart();
    hideStatus();
  } catch (error) {
    console.error(error);
    showStatus("Não foi possível carregar este cardápio agora. Tente novamente mais tarde.", true);
  }
}

function formatBrazilianPhone(value){
  const digits=String(value||"").replace(/\D/g,"").slice(0,11);
  if(!digits)return "";
  if(digits.length<=2)return "(" + digits;
  const area=digits.slice(0,2);
  const local=digits.slice(2);
  if(!local)return "(" + area + ") ";
  const splitAt=digits.length>10?5:4;
  const left=local.slice(0,splitAt);
  const right=local.slice(splitAt);
  return "(" + area + ") " + left + (right?"-"+right:"");
}
$("#phone").addEventListener("input",()=>{
  const field=$("#phone");
  const before=field.value.slice(0,field.selectionStart||0).replace(/\D/g,"").length;
  const formatted=formatBrazilianPhone(field.value);
  field.value=formatted;
  let position=0,count=0;
  while(position<formatted.length&&count<before){
    if(/\d/.test(formatted[position]))count++;
    position++;
  }
  if(document.activeElement===field)field.setSelectionRange(position,position);
});
$("#search").addEventListener("input", renderProducts);
$("#categories").addEventListener("click", (event) => {
  const button = event.target.closest("[data-category]");
  if (!button) return;
  selectedCategory = button.dataset.category;
  renderCategories();
  renderProducts();
});
$("#products").addEventListener("click", (event) => {
  const button = event.target.closest("[data-add]");
  if (button && !button.disabled) addToCart(button.dataset.add);
});
$("#cartList").addEventListener("click", (event) => {
  const row = event.target.closest("[data-cart-item]");
  if (!row) return;
  const id = row.dataset.cartItem;
  const item = cart.get(id);
  if (!item) return;
  if (event.target.matches("[data-remove]")) cart.delete(id);
  if (event.target.matches("[data-step]")) {
    item.quantity += Number(event.target.dataset.step);
    if (item.quantity <= 0) cart.delete(id);
    else if (item.quantity > 20) item.quantity = 20;
  }
  renderCart();
});
$("#cartList").addEventListener("input", (event) => {
  const id = event.target.dataset.note;
  if (id && cart.has(id)) cart.get(id).note = event.target.value;
});
$("#openCheckout").addEventListener("click", () => {
  if (!cart.size) return;
  $("#checkoutFeedback").textContent = "";
  $("#checkoutFeedback").style.color = "";
  $("#checkoutDialog").showModal();
});
$("#closeCheckout").addEventListener("click", () => $("#checkoutDialog").close());
$("#methodOptions").addEventListener("change", () => {
  $("#methodOptions").querySelectorAll(".method-option").forEach((option) => {
    option.classList.toggle("selected", option.querySelector('input[type="radio"]')?.checked === true);
  });
  $("#addressField").hidden = selectedChannel() !== "delivery";
  $("#address").required = selectedChannel() === "delivery";
  updateSummary();
});
$("#checkoutForm").addEventListener("submit", submitOrder);
start();
