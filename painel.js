import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app-check.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, sendPasswordResetEmail, getIdTokenResult } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore, doc, getDoc, getDocs, collection, addDoc, updateDoc, deleteDoc, serverTimestamp, query, orderBy, limit, onSnapshot, writeBatch } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-functions.js";
import { firebaseConfig, appCheckSiteKey, firebaseConfigured } from "./firebase-config.js";

const $ = (selector) => document.querySelector(selector);
const money = (cents) => new Intl.NumberFormat("pt-BR", { style:"currency", currency:"BRL" }).format((Number(cents)||0)/100);
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[ch]));
const roleNames = { owner:"Proprietário", manager:"Gerente", waiter:"Garçom", kitchen:"Cozinha", cashier:"Caixa", driver:"Entregador" };
const statusNames = { received:"Recebido", preparing:"Em preparo", ready:"Pronto", out_for_delivery:"Saiu para entrega", delivered:"Entregue", cancelled:"Cancelado" };
let app, auth, db, functions, currentUser, currentRestaurantId, currentMembership, isPlatformAdmin=false;
let stopProducts=null, stopOrders=null, stopContacts=null, stopLeads=null, currentProducts=[], currentOrders=[], currentLeads=[], orderContacts={};

function notice(message,kind="info"){
 const el=$("#globalNotice");el.hidden=!message;el.className="note "+kind;el.textContent=message;
}
function setFeedback(selector,message){$(selector).textContent=message;}
function requireConfig(){
 if(!firebaseConfigured){
  notice("O painel está preparado, mas ainda falta configurar firebase-config.js e ativar o App Check no Firebase. Siga docs/CONFIGURAR-FIREBASE.md. Nenhum dado foi enviado.","error");
  return false;
 }
 try{
  app=initializeApp(firebaseConfig);
  initializeAppCheck(app,{provider:new ReCaptchaEnterpriseProvider(appCheckSiteKey),isTokenAutoRefreshEnabled:true});
  auth=getAuth(app);db=getFirestore(app);functions=getFunctions(app,"southamerica-east1");
  return true;
 }catch(error){notice("Falha ao iniciar o Firebase: "+error.message,"error");return false;}
}
function clearListeners(){
 if(stopProducts){stopProducts();stopProducts=null;}
 if(stopOrders){stopOrders();stopOrders=null;}
 if(stopContacts){stopContacts();stopContacts=null;}
}

function stopPlatformLeadListener(){
 if(stopLeads){stopLeads();stopLeads=null;}
}
function renderPlatformLeads(){
 const count=currentLeads.length;
 $("#leadCount").textContent=count+" "+(count===1?"solicitação":"solicitações");
 if(!count){
  $("#leadList").innerHTML='<div class="empty">Nenhuma solicitação recebida ainda. Quando alguém preencher o formulário do site, ela aparecerá aqui.</div>';
  return;
 }
 $("#leadList").innerHTML=currentLeads.map((lead)=>{
  const created=lead.createdAt?.toDate?lead.createdAt.toDate().toLocaleString("pt-BR"):"Data não disponível";
  const digits=String(lead.phone||"").replace(/\D/g,"");
  const whatsapp=digits?(digits.startsWith("55")?digits:"55"+digits):"";
  const contact=[];
  if(lead.phone&&whatsapp)contact.push('<a href="https://wa.me/'+escapeHtml(whatsapp)+'" target="_blank" rel="noopener">WhatsApp: '+escapeHtml(lead.phone)+'</a>');
  if(lead.email)contact.push('<a href="mailto:'+escapeHtml(lead.email)+'">E-mail: '+escapeHtml(lead.email)+'</a>');
  return '<article class="lead-card">'
   +'<div class="lead-card-head"><div><span class="lead-status">Nova solicitação</span><h3>'+escapeHtml(lead.name||"Sem nome")+'</h3><div class="muted" style="font-size:12px">'+escapeHtml(lead.businessName||"Estabelecimento não informado")+'</div></div>'
   +'<time class="lead-time">'+escapeHtml(created)+'</time></div>'
   +'<div class="lead-meta"><span>Plano: <strong>'+escapeHtml(lead.plan||"Não informado")+'</strong></span><span>Segmento: <strong>'+escapeHtml(lead.businessType==="Outro"?(lead.otherBusinessType||"Outro"):lead.businessType||"Não informado")+'</strong></span>'
   +(contact.length?contact.join(""):"<span>Sem contato informado</span>")+'</div>'
   +(lead.needs?'<div class="lead-needs">'+escapeHtml(lead.needs)+'</div>':"")
   +'<div style="margin-top:12px"><button type="button" class="button danger" data-delete-lead="'+escapeHtml(lead.id)+'">Excluir solicitação</button></div></article>';
 }).join("");
}
function attachPlatformLeadListener(){
 stopPlatformLeadListener();
 $("#leadList").innerHTML='<div class="empty">Buscando solicitações...</div>';
 const leadsQuery=query(collection(db,"platformLeads"),orderBy("createdAt","desc"),limit(100));
 stopLeads=onSnapshot(leadsQuery,(snapshot)=>{
  currentLeads=snapshot.docs.map((item)=>({id:item.id,...item.data()}));
  renderPlatformLeads();
 },(error)=>{
  currentLeads=[];
  $("#leadCount").textContent="—";
  const permissionError=error.code==="permission-denied";
  const message=permissionError
   ?"Sua conta não recebeu a permissão de administrador para consultar as solicitações. Confirme que as regras novas foram publicadas e entre novamente na conta."
   :"Não foi possível carregar as solicitações agora. ("+error.message+")";
  $("#leadList").innerHTML='<div class="empty">'+escapeHtml(message)+'</div>';
 });
}

function renderProducts(){
 $("#productCount").textContent=currentProducts.length+" produtos";
 if(!currentProducts.length){
  $("#productList").innerHTML='<div class="empty">Nenhum produto cadastrado. Adicione os primeiros produtos acima.</div>';
  return;
 }
 $("#productList").innerHTML=currentProducts.map((p)=>{
  return '<article class="product" data-product="'+escapeHtml(p.id)+'">'
   +'<div class="productgrid">'
   +'<div class="field"><label>Nome</label><input data-field="name" maxlength="100" value="'+escapeHtml(p.name)+'"></div>'
   +'<div class="field"><label>Preço (R$)</label><input data-field="price" type="number" min=".01" step=".01" value="'+(Number(p.priceCents)/100).toFixed(2)+'"></div>'
   +'<div class="field"><label>Categoria</label><input data-field="category" maxlength="60" value="'+escapeHtml(p.category||"")+'"></div>'
   +'</div><div class="field"><label>Descrição</label><input data-field="description" maxlength="500" value="'+escapeHtml(p.description||"")+'"></div>'
   +'<div class="productgrid"><div class="field"><label>Unidades disponíveis</label><input data-field="stockQuantity" type="number" min="0" max="1000000" step="1" value="'+(Number.isInteger(p.stockQuantity)?p.stockQuantity:0)+'"></div><div class="checks"><label><input type="checkbox" data-field="trackStock" '+(p.trackStock?"checked":"")+'> Controlar estoque online</label></div></div>'
   +'<div class="field"><label>Imagem HTTPS</label><input data-field="imageUrl" type="url" maxlength="1000" value="'+escapeHtml(p.imageUrl||"")+'"></div>'
   +'<div class="product-actions"><div class="checks"><label><input type="checkbox" data-field="active" '+(p.active?"checked":"")+'> Ativo</label><label><input type="checkbox" data-field="visibleOnline" '+(p.visibleOnline?"checked":"")+'> No cardápio</label></div>'
   +'<div class="row"><button class="button" data-save-product>Salvar</button><button class="button danger" data-delete-product>Excluir</button></div></div></article>';
 }).join("");
}
function availableActions(order){
 const flow={
  received:[["preparing","Iniciar preparo"],["cancelled","Cancelar"]],
  preparing:[["ready","Marcar como pronto"],["cancelled","Cancelar"]],
  ready:order.channel==="delivery"?[["out_for_delivery","Saiu para entrega"],["delivered","Entregue"]]:[["delivered","Entregue"]],
  out_for_delivery:[["delivered","Confirmar entrega"]],
  delivered:[],cancelled:[]
 };
 const role=currentMembership?.role;
 return (flow[order.status]||[]).filter(([status])=>{
  if(role==="owner"||role==="manager")return true;
  if(role==="kitchen")return ["preparing","ready"].includes(status);
  if(role==="waiter")return ["preparing","delivered"].includes(status);
  if(role==="cashier")return ["delivered","cancelled"].includes(status);
  if(role==="driver")return ["out_for_delivery","delivered"].includes(status);
  return false;
 });
}
function renderOrders(orders){
 if(!orders.length){
  $("#orderList").innerHTML='<div class="empty">Nenhum pedido online recebido ainda. Os novos pedidos aparecerão aqui automaticamente.</div>';
  return;
 }
 $("#orderList").innerHTML=orders.map((order)=>{
  const customer=order.customer||{};
  const contact=orderContacts[order.id]||{};
  const lines=(order.items||[]).map((item)=>{
   return '<div class="order-item"><span>'+(Number(item.quantity)||0)+' × '+escapeHtml(item.name)+(item.note?" · "+escapeHtml(item.note):"")+'</span><strong>'+money(item.lineTotalCents)+'</strong></div>';
  }).join("");
  const actions=availableActions(order).map(([status,label])=>{
   return '<button class="button '+(status==="cancelled"?"danger":"primary")+'" data-order-status="'+status+'" data-order-id="'+escapeHtml(order.id)+'">'+label+'</button>';
  }).join("");
  const timestamp=order.createdAt?.toDate?order.createdAt.toDate().toLocaleString("pt-BR"):"Agora";
  return '<article class="order"><div class="order-top"><div><h3>Pedido #'+escapeHtml(order.id.slice(-6))+' · '+(order.channel==="delivery"?"Entrega":"Retirada")+'</h3>'
   +'<small>'+escapeHtml(customer.name||"Cliente")+' · '+escapeHtml(timestamp)+'</small></div><span class="tag">'+escapeHtml(statusNames[order.status]||order.status||"Sem status")+'</span></div>'
   +'<div class="muted" style="font-size:11px;margin-top:6px">'+escapeHtml(contact.phone||"")+(contact.address?" · "+escapeHtml(contact.address):"")+'</div>'
   +'<div class="order-items">'+(lines||'<small>Sem itens registrados.</small>')+'</div>'
   +(order.note?'<div class="order-note">Observação: '+escapeHtml(order.note)+'</div>':"")
   +'<div class="order-bottom"><strong class="amount">'+money(order.totalCents)+'</strong><div class="row">'+actions+'</div></div></article>';
 }).join("");
}
function attachWorkspaceListeners(){
 clearListeners();
 stopProducts=onSnapshot(collection(db,"restaurants",currentRestaurantId,"products"),(snapshot)=>{
  currentProducts=snapshot.docs.map((item)=>({id:item.id,...item.data()}))
   .sort((a,b)=>(a.category||"").localeCompare(b.category||"","pt-BR")||(a.name||"").localeCompare(b.name||"","pt-BR"));
  renderProducts();$("#connectionStatus").textContent="Conectado";$("#connectionStatus").style.color="var(--mint)";
 },(error)=>notice("Erro ao carregar produtos: "+error.message,"error"));
 if(["owner","manager","driver"].includes(currentMembership?.role)){
  stopContacts=onSnapshot(query(collection(db,"restaurants",currentRestaurantId,"orderContacts"),orderBy("createdAt","desc"),limit(50)),(snapshot)=>{
   orderContacts=Object.fromEntries(snapshot.docs.map((item)=>[item.id,item.data()]));
   renderOrders(currentOrders);
  },(error)=>notice("Erro ao carregar dados privados de entrega: "+error.message,"error"));
 } else { orderContacts={}; }
 stopOrders=onSnapshot(query(collection(db,"restaurants",currentRestaurantId,"orders"),orderBy("createdAt","desc"),limit(50)),(snapshot)=>{
  currentOrders=snapshot.docs.map((item)=>({id:item.id,...item.data()}));
  renderOrders(currentOrders);
  $("#connectionStatus").textContent="Pedidos sincronizados";$("#connectionStatus").style.color="var(--mint)";
 },(error)=>notice("Erro ao carregar pedidos: "+error.message,"error"));
}
async function connectRestaurant(id){
 const restaurantId=String(id||"").trim();
 if(!restaurantId)return;
 clearListeners();currentRestaurantId=restaurantId;orderContacts={};currentOrders=[];
 setFeedback("#connectFeedback","Verificando acesso...");
 $("#workspace").hidden=true;
 try{
  const memberSnap=await getDoc(doc(db,"restaurants",restaurantId,"members",currentUser.uid));
  if(!memberSnap.exists()||memberSnap.data().active!==true)throw new Error("Esta conta não possui acesso ativo a esse restaurante.");
  const restaurantSnap=await getDoc(doc(db,"restaurants",restaurantId));
  if(!restaurantSnap.exists())throw new Error("Restaurante não encontrado.");
  currentMembership=memberSnap.data();
  $("#restaurantTitle").textContent=restaurantSnap.data().name||"Restaurante";
  $("#roleLabel").textContent=roleNames[currentMembership.role]||"Membro";
  $("#workspace").hidden=false;
  $("#restaurantId").value=restaurantId;
  localStorage.setItem("mesaflow-active-restaurant",restaurantId);
  const manager=["owner","manager"].includes(currentMembership.role);
  $("#publishCard").hidden=!manager;
  $("#newProductCard").hidden=!manager;
  attachWorkspaceListeners();
  setFeedback("#connectFeedback","Acesso confirmado.");
 }catch(error){
  $("#workspace").hidden=true;clearListeners();setFeedback("#connectFeedback",error.message);
 }
}

function setupEvents(){
 $("#leadList").addEventListener("click",async e=>{
 const b=e.target.closest("[data-delete-lead]");if(!b||!isPlatformAdmin||!confirm("Excluir definitivamente esta solicitação?"))return;
 b.disabled=true;try{await deleteDoc(doc(db,"platformLeads",b.dataset.deleteLead));notice("Solicitação excluída.");}catch(error){notice("Não foi possível excluir a solicitação.","error");}finally{b.disabled=false;}
 });
 $("#togglePassword").addEventListener("click",()=>{const p=$("#password");p.type=p.type==="password"?"text":"password";$("#togglePassword").textContent=p.type==="password"?"Mostrar":"Ocultar";});
 $("#resetPassword").addEventListener("click",async()=>{const email=$("#email").value.trim();if(!email||!$("#email").checkValidity()){setFeedback("#loginFeedback","Informe um e-mail válido.");return;}try{await sendPasswordResetEmail(auth,email);setFeedback("#loginFeedback","Se a conta existir, você receberá um e-mail de recuperação.");}catch(e){setFeedback("#loginFeedback","Não foi possível solicitar a recuperação agora.");}});

 $("#loginForm").addEventListener("submit",async(event)=>{
  event.preventDefault();setFeedback("#loginFeedback","Entrando...");
  const form=new FormData(event.currentTarget);
  try{await signInWithEmailAndPassword(auth,String(form.get("email")).trim(),String(form.get("password")));}
  catch(error){setFeedback("#loginFeedback","Não foi possível entrar. Confira seu e-mail e senha.");}
 });
 $("#logout").addEventListener("click",async()=>{clearListeners();await signOut(auth);});
 $("#connectForm").addEventListener("submit",async(event)=>{
  event.preventDefault();await connectRestaurant(new FormData(event.currentTarget).get("restaurantId"));
 });
 $("#createRestaurantForm").addEventListener("submit",async(event)=>{
  event.preventDefault();setFeedback("#provisionFeedback","Preparando ambiente...");
  const form=new FormData(event.currentTarget);
  const name=String(form.get("name")||"").trim();
  const ownerUid=String(form.get("ownerUid")||"").trim();
  if(!isPlatformAdmin){setFeedback("#provisionFeedback","Somente o administrador da plataforma pode criar restaurantes.");return;}
  if(!name||name.length>100){setFeedback("#provisionFeedback","Informe um nome de até 100 caracteres.");return;}
  if(!ownerUid||ownerUid.length>128){setFeedback("#provisionFeedback","Informe um UID válido do Firebase Authentication.");return;}
  try{
   const restaurantRef=doc(collection(db,"restaurants"));
   const batch=writeBatch(db);
   const now=serverTimestamp();
   batch.set(restaurantRef,{
    name,ownerUid,status:"pilot",createdAt:now,updatedAt:now
   });
   batch.set(doc(db,"restaurants",restaurantRef.id,"members",ownerUid),{
    uid:ownerUid,role:"owner",active:true,createdAt:now
   });
   if(currentUser.uid!==ownerUid){
    batch.set(doc(db,"restaurants",restaurantRef.id,"members",currentUser.uid),{
     uid:currentUser.uid,role:"manager",active:true,platformSupport:true,createdAt:now
    });
   }
   await batch.commit();
   $("#restaurantId").value=restaurantRef.id;
   setFeedback("#provisionFeedback","Restaurante criado. ID: "+restaurantRef.id+". Agora conecte esse ambiente para administrá-lo.");
  }catch(error){
   setFeedback("#provisionFeedback","Não foi possível criar o restaurante: "+(error.message||"verifique as regras do Firestore."));
  }
 });
 $("#productForm").addEventListener("submit",async(event)=>{
  event.preventDefault();setFeedback("#productFeedback","Salvando produto...");
  const formElement=event.currentTarget;
  const form=new FormData(formElement),price=Number(form.get("price")),stockQuantity=Number(form.get("stockQuantity")||0),trackStock=form.has("trackStock");
  if(!Number.isFinite(price)||price<=0||price>1000000){setFeedback("#productFeedback","Informe um preço válido.");return;}
  if(!Number.isInteger(stockQuantity)||stockQuantity<0||stockQuantity>1000000){setFeedback("#productFeedback","Informe um estoque inteiro entre 0 e 1.000.000.");return;}
  const imageUrl=String(form.get("imageUrl")||"").trim();
  if(imageUrl&&!/^https:\/\//i.test(imageUrl)){setFeedback("#productFeedback","A imagem precisa usar um endereço HTTPS.");return;}
  try{
   await addDoc(collection(db,"restaurants",currentRestaurantId,"products"),{
    name:String(form.get("name")).trim(),priceCents:Math.round(price*100),
    category:String(form.get("category")||"").trim(),description:String(form.get("description")||"").trim(),
    imageUrl,active:form.has("active"),visibleOnline:form.has("visibleOnline"),trackStock,stockQuantity,
    sortOrder:currentProducts.length,createdAt:serverTimestamp(),updatedAt:serverTimestamp()
   });
   formElement.reset();$("#productForm").elements.active.checked=true;$("#productForm").elements.visibleOnline.checked=true;
   setFeedback("#productFeedback","Produto cadastrado.");
  }catch(error){setFeedback("#productFeedback",error.message||"Falha ao salvar produto.");}
 });
 $("#productList").addEventListener("click",async(event)=>{
  const card=event.target.closest("[data-product]");if(!card)return;
  const id=card.dataset.product,ref=doc(db,"restaurants",currentRestaurantId,"products",id);
  if(event.target.closest("[data-save-product]")){
   const val=(name)=>card.querySelector('[data-field="'+name+'"]');
   const price=Number(val("price").value),name=val("name").value.trim(),imageUrl=val("imageUrl").value.trim(),stockQuantity=Number(val("stockQuantity").value),trackStock=val("trackStock").checked;
   if(!name||!Number.isFinite(price)||price<=0||price>1000000){notice("Confira nome e preço do produto.","error");return;}
   if(!Number.isInteger(stockQuantity)||stockQuantity<0||stockQuantity>1000000){notice("O estoque precisa ser um número inteiro entre 0 e 1.000.000.","error");return;}
   if(imageUrl&&!/^https:\/\//i.test(imageUrl)){notice("A imagem precisa usar HTTPS.","error");return;}
   try{
    await updateDoc(ref,{
     name,priceCents:Math.round(price*100),category:val("category").value.trim(),
     description:val("description").value.trim(),imageUrl,active:val("active").checked,
     visibleOnline:val("visibleOnline").checked,trackStock,stockQuantity,updatedAt:serverTimestamp()
    });notice("Produto atualizado.");
   }catch(error){notice("Não foi possível atualizar o produto: "+error.message,"error");}
  }
  if(event.target.closest("[data-delete-product]")){
   if(!confirm("Excluir este produto do catálogo? Os pedidos antigos permanecem registrados."))return;
   try{await deleteDoc(ref);notice("Produto excluído.");}
   catch(error){notice("Não foi possível excluir o produto: "+error.message,"error");}
  }
 });
 $("#publishForm").addEventListener("submit",async(event)=>{
  event.preventDefault();setFeedback("#publishFeedback","Publicando cardápio...");
  const form=new FormData(event.currentTarget),delivery=Number(form.get("deliveryFee")||0);
  const slug=String(form.get("slug")||"").trim().toLowerCase();
  if(!/^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$/.test(slug)){setFeedback("#publishFeedback","Use de 3 a 48 caracteres: letras minúsculas, números e hífens.");return;}
  if(!form.has("deliveryEnabled")&&!form.has("pickupEnabled")){setFeedback("#publishFeedback","Ative entrega, retirada ou as duas opções.");return;}
  if(!Number.isFinite(delivery)||delivery<0||delivery>1000000){setFeedback("#publishFeedback","Taxa de entrega inválida.");return;}
  try{
   const restaurantSnap=await getDoc(doc(db,"restaurants",currentRestaurantId));
   if(!restaurantSnap.exists())throw new Error("Restaurante não encontrado.");
   const menuRef=doc(db,"publicMenus",slug);
   const menuSnap=await getDoc(menuRef);
   if(menuSnap.exists()&&menuSnap.data().restaurantId!==currentRestaurantId){
    throw new Error("Este endereço já está sendo usado por outro restaurante. Escolha outro.");
   }
   const sourceSnap=await getDocs(collection(db,"restaurants",currentRestaurantId,"products"));
   const publishable=sourceSnap.docs
    .map(snapshot=>({id:snapshot.id,...snapshot.data()}))
    .filter(product=>product.active===true&&product.visibleOnline===true);
   if(!publishable.length)throw new Error("Cadastre e marque como visível pelo menos um produto antes de publicar.");
   if(publishable.length>100)throw new Error("O limite atual é de 100 produtos por cardápio.");
   for(const product of publishable){
    if(!product.name||!Number.isSafeInteger(product.priceCents)||product.priceCents<=0){
     throw new Error("Revise o nome e o preço dos produtos antes de publicar.");
    }
   }
   const publicProductsRef=collection(db,"publicMenus",slug,"products");
   const existingSnap=await getDocs(publicProductsRef);
   const publishIds=new Set(publishable.map(product=>product.id));
   const batch=writeBatch(db);
   const now=serverTimestamp();
   batch.set(menuRef,{
    slug,restaurantId:currentRestaurantId,restaurantName:restaurantSnap.data().name,
    isPublished:true,acceptingOrders:form.has("acceptingOrders"),
    deliveryEnabled:form.has("deliveryEnabled"),pickupEnabled:form.has("pickupEnabled"),
    deliveryFeeCents:Math.round(delivery*100),
    createdAt:menuSnap.exists()?menuSnap.data().createdAt:now,updatedAt:now
   });
   for(const product of publishable){
    batch.set(doc(db,"publicMenus",slug,"products",product.id),{
     name:String(product.name).slice(0,100),
     description:String(product.description||"").slice(0,500),
     category:String(product.category||"").slice(0,60),
     imageUrl:/^https:\/\//i.test(String(product.imageUrl||""))?String(product.imageUrl).slice(0,1000):"",
     priceCents:product.priceCents,active:true,
     sortOrder:Number.isFinite(product.sortOrder)?product.sortOrder:0
    });
   }
   for(const oldProduct of existingSnap.docs){
    if(!publishIds.has(oldProduct.id))batch.delete(oldProduct.ref);
   }
   if(1+publishable.length+existingSnap.docs.filter(item=>!publishIds.has(item.id)).length>450){
    throw new Error("O cardápio excedeu o limite seguro de publicação. Reduza a quantidade de produtos.");
   }
   await batch.commit();
   const url=new URL("./cardapio.html?loja="+encodeURIComponent(slug),location.href).href;
   $("#publishedLink").innerHTML='<div class="linkbox"><a href="'+escapeHtml(url)+'" target="_blank" rel="noopener">Abrir cardápio público ↗</a><br><small>'+escapeHtml(url)+'</small><br><button class="button" type="button" id="copyMenuLink">Copiar link</button></div>';
   $("#copyMenuLink").addEventListener("click",async()=>{
    try{await navigator.clipboard.writeText(url);setFeedback("#publishFeedback","Link copiado.");}
    catch{setFeedback("#publishFeedback","Copie o endereço exibido acima.");}
   });
   setFeedback("#publishFeedback",publishable.length+" produtos publicados.");
  }catch(error){setFeedback("#publishFeedback",error.message||"Não foi possível publicar o cardápio.");}
 });
 $("#orderList").addEventListener("click",async(event)=>{
  const button=event.target.closest("[data-order-status]");if(!button)return;
  button.disabled=true;
  try{
   const change=httpsCallable(functions,"updateOrderStatus");
   await change({restaurantId:currentRestaurantId,orderId:button.dataset.orderId,status:button.dataset.orderStatus});
   notice("Status do pedido atualizado.");
  }catch(error){notice(error.message||"Não foi possível atualizar o pedido.","error");}
  finally{button.disabled=false;}
 });
}

if(requireConfig()){
 setupEvents();
 onAuthStateChanged(auth,async(user)=>{
  currentUser=user||null;clearListeners();stopPlatformLeadListener();currentLeads=[];
  isPlatformAdmin=false;$("#appView").hidden=true;$("#platformAdminPanel").hidden=true;$("#platformLeadsPanel").hidden=true;$("#workspace").hidden=true;$("#leadList").textContent="";$("#loginView").hidden=!!user;
  if(!user){$("#workspace").hidden=true;notice("Entre com a conta criada pelo administrador do MesaFlow.");return;}
  try{
   const token=await getIdTokenResult(user,true);
   if(auth.currentUser?.uid!==user.uid)return;
   isPlatformAdmin=token.claims.platformAdmin===true;$("#appView").hidden=false;
   $("#platformAdminPanel").hidden=!isPlatformAdmin;
   $("#platformLeadsPanel").hidden=!isPlatformAdmin;
   if(isPlatformAdmin)attachPlatformLeadListener();
   $("#welcome").textContent="Olá, "+(user.displayName||user.email||"");
   $("#accountMeta").textContent=user.email||"Conta autenticada";
   $("#restaurantId").value=localStorage.getItem("mesaflow-active-restaurant")||"";
   notice(isPlatformAdmin?"Acesso de administrador da plataforma confirmado.":"Conta autenticada. Informe o ID do restaurante para continuar.");
   if($("#restaurantId").value)await connectRestaurant($("#restaurantId").value);
  }catch(error){notice("Não foi possível validar sua sessão: "+error.message,"error");}
 });
}
