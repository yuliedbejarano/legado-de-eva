/* LEGADO DE EVA — Catálogo público conectado a Supabase. Sin pagos. */
'use strict';
/* ==========================================================================
   CONFIGURACIÓN DE SUPABASE
   ========================================================================== */

const SUPABASE_URL = 'https://tvfbsuzqnnnsbclnakmn.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_tsJ7IERGlg1nJtibDmbgRQ_mhM07sbD';

const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);
const SITE = {
  // WhatsApp de atención: Colombia (+57).
  whatsapp: '573180754999',

  // Destino del botón “Quiero ser parte”.
  communityUrl:
    'https://whatsapp.com/channel/0029Vb6emE3AzNbrJyFwpU1P',

  // Redes oficiales proporcionadas por la marca.
  socials: {
    instagram:
      'https://www.instagram.com/legadodeeva',

    facebook:
      'https://www.facebook.com/share/1AFzsc5mzs/?mibextid=wwXIfr',

    tiktok:
      'https://www.tiktok.com/@legadodeeva'
  },

  // Completar cuando existan los documentos revisados.
  legal: {
    privacy: 'https://yuliedbejarano.github.io/legado-de-eva/politicas/privacidad.html',
    terms: 'https://yuliedbejarano.github.io/legado-de-eva/politicas/terminos.html',
    shipping: 'https://yuliedbejarano.github.io/legado-de-eva/politicas/envios.html'
  },

  catalogReady: true
};

// Única fuente del catálogo: productos publicados en Supabase.
const PRODUCTS = [];
let catalogState = 'loading';
let catalogError = '';
let catalogLoading = false;
let updateCarouselControls = () => { };

const $ = (selector, root = document) => root.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const money = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 2 }).format(value) : 'Precio por consultar';
const normalize = value => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const dialogTriggers = new WeakMap();
/* ==========================================================================
   CARRITO
   ========================================================================== */

const cart = [];

const cartDrawer = $('#cart-drawer');
const cartOverlay = $('#cart-overlay');
const cartCount = $('#cart-count');
const cartItems = $('#cart-items');
const cartSubtotal = $('#cart-subtotal');
const checkoutButton = $('#checkout-button');

function getCartProduct(productId) {
  return PRODUCTS.find(product => product.id === productId);
}

function isProductPurchasable(product) {
  return Boolean(
    product &&
    product.price !== null &&
    Number(product.stock) > 0
  );
}

function addToCart(productId) {
  const product = getCartProduct(productId);

  if (!isProductPurchasable(product)) {
    showNotice(
      'Producto no disponible',
      'Este producto todavía no tiene precio o stock disponible para agregarlo al carrito.'
    );
    return;
  }

  const existingItem = cart.find(item => item.id === product.id);

  if (existingItem) {
    if (existingItem.quantity >= Number(product.stock)) {
      showNotice(
        'Stock limitado',
        `Solo hay ${product.stock} unidades disponibles de ${product.name}.`
      );
      return;
    }

    existingItem.quantity += 1;
  } else {
    cart.push({
      id: product.id,
      name: product.name,
      price: product.price,
      quantity: 1,
      stock: Number(product.stock)
    });
  }

  renderCart();
  openCart();
}

function changeCartQuantity(productId, change) {
  const item = cart.find(entry => entry.id === productId);
  const product = getCartProduct(productId);

  if (!item || !product) return;

  const newQuantity = item.quantity + change;

  if (newQuantity <= 0) {
    removeFromCart(productId);
    return;
  }

  if (newQuantity > Number(product.stock)) {
    showNotice(
      'Stock limitado',
      `Solo hay ${product.stock} unidades disponibles de ${product.name}.`
    );
    return;
  }

  item.quantity = newQuantity;
  renderCart();
}

function removeFromCart(productId) {
  const index = cart.findIndex(item => item.id === productId);

  if (index !== -1) {
    cart.splice(index, 1);
  }

  renderCart();
}

function getCartSubtotal() {
  return cart.reduce(
    (total, item) => total + item.price * item.quantity,
    0
  );
}

function renderCart() {
  const totalItems = cart.reduce(
    (total, item) => total + item.quantity,
    0
  );

  cartCount.textContent = totalItems;
  cartCount.hidden = totalItems === 0;

  if (!cart.length) {
    cartItems.innerHTML = `
      <p class="cart-empty">
        Tu carrito está vacío.
        <br>
        Explora el catálogo y agrega lo que te interese.
      </p>
    `;

    cartSubtotal.textContent = money(0);
    checkoutButton.disabled = true;
    return;
  }

  cartItems.innerHTML = cart.map(item => `
    <article class="cart-item">
      <div class="cart-item-info">
        <h3>${esc(item.name)}</h3>
        <p>${money(item.price)} cada uno</p>
      </div>

      <div class="cart-item-actions">
        <button
          type="button"
          class="cart-quantity-button"
          data-cart-decrease="${esc(item.id)}"
          aria-label="Disminuir cantidad de ${esc(item.name)}"
        >−</button>

        <span class="cart-quantity">${item.quantity}</span>

        <button
          type="button"
          class="cart-quantity-button"
          data-cart-increase="${esc(item.id)}"
          aria-label="Aumentar cantidad de ${esc(item.name)}"
        >+</button>

        <button
          type="button"
          class="cart-remove"
          data-cart-remove="${esc(item.id)}"
          aria-label="Eliminar ${esc(item.name)} del carrito"
        >Eliminar</button>
      </div>

      <p class="cart-item-total">
        ${money(item.price * item.quantity)}
      </p>
    </article>
  `).join('');

  cartSubtotal.textContent = money(getCartSubtotal());
  checkoutButton.disabled = false;
}

function openCart() {
  cartDrawer.classList.add('is-open');
  cartDrawer.setAttribute('aria-hidden', 'false');
  cartOverlay.hidden = false;
  document.body.classList.add('cart-open');
}

function closeCart() {
  cartDrawer.classList.remove('is-open');
  cartDrawer.setAttribute('aria-hidden', 'true');
  cartOverlay.hidden = true;
  document.body.classList.remove('cart-open');
}
/* ==========================================================================
   SOLICITUD DE PEDIDO CONTRAENTREGA
   ========================================================================== */

const checkoutDialog = $('#checkout-dialog');
const checkoutForm = $('#checkout-form');
const checkoutStatus = $('#checkout-status');
const checkoutSubtotal = $('#checkout-subtotal');

function generateOrderNumber() {
  const now = new Date();
  const random = Math.random().toString(36).slice(2, 6).toUpperCase();

  return `EVA-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${random}`;
}

function openCheckout() {
  if (!cart.length) {
    showNotice(
      'Carrito vacío',
      'Agrega al menos un producto antes de solicitar un pedido.'
    );
    return;
  }
  checkoutSubtotal.textContent = money(getCartSubtotal());
  checkoutStatus.textContent = '';

  const submitButton = $('#submit-order');
  submitButton.disabled = false;
  submitButton.textContent = 'Crear solicitud y continuar a WhatsApp';

  openDialog(checkoutDialog);
}

function validateCheckoutForm() {
  const requiredFields = [
    '#customer-name',
    '#customer-phone',
    '#customer-department',
    '#customer-city',
    '#customer-neighborhood',
    '#customer-address'
  ];

  for (const selector of requiredFields) {
    const field = $(selector);

    if (!field.value.trim()) {
      field.focus();
      checkoutStatus.textContent = 'Completa todos los campos marcados con *.';
      return false;
    }
  }

  const phone = $('#customer-phone').value.replace(/\D/g, '');

  if (phone.length < 7) {
    $('#customer-phone').focus();
    checkoutStatus.textContent = 'Escribe un número de celular válido.';
    return false;
  }

  return true;
}

function buildWhatsAppMessage(orderNumber, order, items = cart) {
  const productsText = items.map(item =>
    `• ${item.name} × ${item.quantity} — ${money(item.price * item.quantity)}`
  ).join('\n');

  return [
    'Hola, quiero solicitar un pedido contraentrega.',
    '',
    `PEDIDO: ${orderNumber}`,
    '',
    'PRODUCTOS',
    productsText,
    '',
    `Subtotal de productos: ${money(order.products_subtotal)}`,
    'Costo de envío: gratis',
    `Total final: ${money(order.products_subtotal)}`,
    '',
    'DATOS DE ENTREGA',
    `Nombre: ${order.customer_name}`,
    `Celular: ${order.customer_phone}`,
    `Departamento: ${order.department}`,
    `Ciudad o municipio: ${order.city}`,
    `Barrio, vereda o sector: ${order.neighborhood}`,
    `Dirección: ${order.address}`,
    order.address_details ? `Apartamento, casa o unidad: ${order.address_details}` : '',
    order.recipient_name ? `Persona que recibe: ${order.recipient_name}` : '',
    order.delivery_notes ? `Referencias: ${order.delivery_notes}` : '',
    '',
    'Por favor, confírmenme disponibilidad para confirmar mi pedido.'
  ].filter(Boolean).join('\n');
}
/* Identificar reintentos sin guardar la dirección ni el teléfono
   en el almacenamiento del navegador. */
async function getOrderRequest(customer, items) {
  const payload = JSON.stringify({
    customer,
    items
  });

  const buffer = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(payload)
  );

  const fingerprint = Array.from(
    new Uint8Array(buffer),
    byte => byte.toString(16).padStart(2, '0')
  ).join('');

  const storageKey = `eva-order-request-v1:${fingerprint}`;

  let requestId;

  try {
    requestId = sessionStorage.getItem(storageKey);

    if (!requestId) {
      requestId = crypto.randomUUID();
      sessionStorage.setItem(storageKey, requestId);
    }
  } catch {
    throw new Error(
      'El navegador no permite guardar el identificador del intento. ' +
      'Habilita el almacenamiento del sitio antes de continuar.'
    );
  }

  return {
    id: requestId,
    storageKey
  };
}
async function createOrder() {
  const submitButton = $('#submit-order');

  // Evitar envíos repetidos mientras se procesa la solicitud
  // o después de que se haya creado correctamente.
  if (submitButton.disabled) return;
  if (!validateCheckoutForm()) return;

  if (!cart.length) {
    checkoutStatus.textContent = 'El carrito está vacío.';
    return;
  }

  const customer = {
    customer_name: $('#customer-name').value.trim(),
    customer_phone: $('#customer-phone').value.trim(),
    department: $('#customer-department').value.trim(),
    city: $('#customer-city').value.trim(),
    neighborhood: $('#customer-neighborhood').value.trim(),
    address: $('#customer-address').value.trim(),
    address_details: $('#customer-address-details').value.trim(),
    delivery_notes: $('#delivery-notes').value.trim(),
    recipient_name: $('#recipient-name').value.trim()
  };

  const requestedItems = cart.map(item => ({
    product_id: item.id,
    quantity: item.quantity
  }));

  submitButton.disabled = true;
  checkoutStatus.textContent = 'Validando productos y creando tu solicitud…';

  let saved = false;

  try {
    const request = await getOrderRequest(
      customer,
      requestedItems
    );

    const { data, error } = await supabaseClient.rpc(
      'submit_eva_order',
      {
        p_request_id: request.id,
        p_customer: customer,
        p_items: requestedItems
      }
    );

    if (error) throw error;

    if (
      !data?.id ||
      !data?.order_number ||
      !Array.isArray(data.items)
    ) {
      throw new Error(
        'La respuesta no pudo verificarse. Revisa el pedido antes de repetirlo.'
      );
    }

    saved = true;
    // El servidor confirmó el pedido.
    // Una compra posterior podrá iniciar un intento nuevo.
    try {
      sessionStorage.removeItem(request.storageKey);
    } catch {
      console.warn(
        '[Legado de Eva] No se pudo limpiar el identificador del intento.'
      );
    }
    const confirmedItems = data.items.map(item => ({
      id: String(item.id),
      name: item.name,
      quantity: Number(item.quantity),
      price: Number(item.price)
    }));

    const orderSummary = {
      ...customer,
      products_subtotal: Number(data.products_subtotal)
    };

    const message = buildWhatsAppMessage(
      data.order_number,
      orderSummary,
      confirmedItems
    );

    const phone = String(SITE.whatsapp).replace(/\D/g, '');
    const whatsappUrl =
      `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;

    // Vaciar el carrito solo después de recibir la confirmación
    // de que Supabase guardó la solicitud completa.
    cart.splice(0, cart.length);
    renderCart();
    closeCart();

    checkoutSubtotal.textContent = money(
      orderSummary.products_subtotal
    );

    submitButton.textContent = 'Solicitud creada';

    // Mantener un enlace visible por si el navegador bloquea
    // la apertura automática de WhatsApp.
    checkoutStatus.replaceChildren();

    const confirmation = document.createElement('span');
    confirmation.textContent =
      `Solicitud ${data.order_number} guardada. ` +
      'Si WhatsApp no se abrió, utiliza este enlace: ';

    const link = document.createElement('a');
    link.href = whatsappUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'Abrir mi pedido en WhatsApp';

    checkoutStatus.append(confirmation, link);

    // El formulario permanece abierto para conservar el enlace.
    openExternal(whatsappUrl);

  } catch (error) {
    console.error(
      '[Legado de Eva] No se pudo completar la solicitud:',
      error
    );

    checkoutStatus.textContent =
      'No pudimos confirmar el resultado de la solicitud. ' +
      (error.message || 'Revisa la conexión.') +
      ' Si hubo un corte de conexión, comprueba en el administrador ' +
      'si se guardó antes de volver a enviarla.';

  } finally {
    // Si ya se guardó, no permitir crear el mismo pedido de nuevo
    // pulsando otra vez el botón.
    if (!saved) {
      submitButton.disabled = false;
    }
  }
}

function initCheckout() {
  checkoutButton.addEventListener('click', openCheckout);

  checkoutForm.addEventListener('submit', event => {
    event.preventDefault();
    createOrder();
  });
}
function initCart() {
  $('#cart-toggle').addEventListener('click', openCart);
  $('#cart-close').addEventListener('click', closeCart);
  cartOverlay.addEventListener('click', closeCart);

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && cartDrawer.classList.contains('is-open')) {
      closeCart();
    }
  });
}
function safeUrl(value) {
  if (!value) return null;
  try { const url = new URL(value); return url.protocol === 'https:' ? url.href : null; }
  catch { return null; }
}
function openExternal(url) {
  const valid = safeUrl(url);
  if (valid) window.open(valid, '_blank', 'noopener,noreferrer');
}
function openDialog(dialog, trigger = document.activeElement) {
  if (dialog.open) return;
  dialogTriggers.set(dialog, trigger);
  dialog.showModal();
  document.body.classList.add('modal-open');
}
function showNotice(title, text) {
  $('#notice-title').textContent = title;
  $('#notice-content').textContent = text;
  openDialog($('#notice-dialog'));
}
function contact(message) {
  const phone = String(SITE.whatsapp).replace(/\D/g, '');
  if (!/^\d{8,15}$/.test(phone)) {
    showNotice('Estamos preparando este canal', 'El WhatsApp oficial todavía no está configurado en esta versión. No se ha enviado ningún mensaje.');
    return;
  }
  openExternal(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`);
}
function placeholder() {
  return '<div class="image-placeholder"><span aria-hidden="true">Eva</span><span>Fotografía pendiente</span></div>';
}
function mediaMarkup(product) {
  return `<div class="product-media">${product.image ? `<img src="${esc(product.image)}" alt="${esc(product.imageAlt || product.name)}" loading="lazy" width="600" height="600">` : placeholder()}</div>`;
}
function prepareImages(root) {
  root.querySelectorAll('.product-media img').forEach(img => {
    const fallback = () => { if (img.parentElement) img.parentElement.innerHTML = placeholder(); };
    img.addEventListener('error', fallback, { once: true });
    if (img.complete && img.naturalWidth === 0) fallback();
  });
}
function cardMarkup(product, index) {
  const canAdd = isProductPurchasable(product);

  return `<article class="product-card" aria-label="${esc(product.name)}${index != null ? `, ${index + 1} de ${PRODUCTS.length}` : ''}">
    ${mediaMarkup(product)}
    <div class="product-body">
      <p class="product-category">${esc(product.category)}</p>
      <h3 class="product-title">${esc(product.name)}</h3>
      <p class="product-description">${esc(product.description)}</p>
      <p class="product-price">${esc(money(product.price))}</p>
      <div class="product-actions">
        <button type="button" class="button button-outline" data-product="${esc(product.id)}" aria-label="Ver detalles de ${esc(product.name)}">Ver detalles <span aria-hidden="true">↗</span></button>
        <button type="button" class="button add-to-cart-btn" data-add-to-cart="${esc(product.id)}" ${canAdd ? '' : 'disabled'} aria-label="Agregar ${esc(product.name)} al carrito">Agregar al carrito</button>
      </div>
    </div>
  </article>`;
}
function showProduct(id, trigger) {
  const product = PRODUCTS.find(item => item.id === id);
  if (!product) return;
  $('#product-detail').innerHTML = `<div class="detail-layout">${mediaMarkup(product)}<div class="detail-copy"><p class="eyebrow">${esc(product.category)}</p><h2 id="detail-title">${esc(product.name)}</h2><p>${esc(product.description)}</p>${product.details ? `<p>${esc(product.details)}</p>` : ''}<p class="product-price">${esc(money(product.price))}</p><p>${esc(product.availability)}</p><div class="product-actions">
  <button type="button" class="button add-to-cart-btn" data-add-to-cart="${esc(product.id)}" ${isProductPurchasable(product) ? '' : 'disabled'}>Agregar al carrito</button>
  <button type="button" class="button button-outline" data-inquire="${esc(product.id)}">Consultar este producto ↗</button>
</div><p class="fine-print">Confirma disponibilidad, precio total, envío y condiciones antes de realizar un pago.</p></div></div>`;
  prepareImages($('#product-detail'));
  openDialog($('#product-dialog'), trigger);
}
function renderCatalog() {
  const ready = catalogState === 'ready';
  const query = normalize($('#catalog-search').value.trim());
  const category = $('#catalog-category').value;
  const filtered = PRODUCTS.filter(p => (!category || p.category === category) && normalize(`${p.name} ${p.description} ${p.category}`).includes(query));
  $('#catalog-grid').innerHTML = ready ? filtered.map(p => cardMarkup(p)).join('') : '';
  $('#catalog-count').textContent = ready ? `${filtered.length} ${filtered.length === 1 ? 'referencia' : 'referencias'}` : '';
  const empty = $('#catalog-empty');
  if (catalogState === 'loading') empty.textContent = 'Cargando el catálogo…';
  else if (catalogState === 'error') empty.textContent = 'No pudimos cargar el catálogo. Cierra esta ventana y pulsa “Reintentar” en la sección de productos.';
  else if (!PRODUCTS.length) empty.textContent = 'Estamos preparando nuestra selección. Pronto encontrarás productos aquí.';
  else empty.textContent = 'No encontramos resultados. Prueba otra búsqueda.';
  empty.hidden = ready && filtered.length > 0;
  $('#catalog-search').disabled = !ready || !PRODUCTS.length;
  $('#catalog-category').disabled = !ready || !PRODUCTS.length;
  prepareImages($('#catalog-grid'));
}
function renderCarousel() {
  const track = $('#product-track');
  track.innerHTML = PRODUCTS.map((p, index) => cardMarkup(p, index)).join('');
  track.scrollLeft = 0;
  track.hidden = !PRODUCTS.length;
  prepareImages(track);
  updateCarouselControls();
}
function initCarousel() {
  const track = $('#product-track');
  const previous = $('#previous-product');
  const next = $('#next-product');
  function update() {
    previous.disabled = !PRODUCTS.length || track.scrollLeft <= 2;
    next.disabled = !PRODUCTS.length || track.scrollLeft + track.clientWidth >= track.scrollWidth - 3;
  }
  updateCarouselControls = update;
  function move(direction) {
    const card = track.querySelector('.product-card');
    if (!card) return;
    const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
    track.scrollBy({ left: direction * (card.getBoundingClientRect().width + gap), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  previous.addEventListener('click', () => move(-1));
  next.addEventListener('click', () => move(1));
  track.addEventListener('keydown', event => {
    if (event.target !== track || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault(); move(event.key === 'ArrowRight' ? 1 : -1);
  });
  track.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  if ('ResizeObserver' in window) new ResizeObserver(update).observe(track);
  requestAnimationFrame(update);
}
function updateCategories() {
  const select = $('#catalog-category');
  const previous = select.value;
  select.replaceChildren(new Option('Todas las categorías', ''));
  [...new Set(PRODUCTS.map(p => p.category).filter(Boolean))].forEach(category => select.append(new Option(category, category)));
  if ([...select.options].some(option => option.value === previous)) select.value = previous;
}
function renderCatalogState() {
  const status = $('#catalog-status');
  const note = $('#catalog-status-text');
  const retry = $('#catalog-retry');
  const empty = catalogState === 'ready' && !PRODUCTS.length;
  status.hidden = catalogState === 'ready' && !empty;
  if (catalogState === 'loading') note.textContent = 'Estamos cargando tus próximos descubrimientos…';
  else if (catalogState === 'error') note.textContent = 'No pudimos cargar los productos. Comprueba tu conexión y vuelve a intentarlo.';
  else if (empty) note.textContent = 'Estamos preparando nuestra selección. Pronto encontrarás productos aquí.';
  retry.hidden = catalogState !== 'error';
  retry.disabled = catalogLoading;
  // La lista fija (para buscadores) se ve mientras carga o si falla; se oculta con el catálogo en vivo.
  const staticList = $('#catalog-static');
  if (staticList) staticList.hidden = catalogState === 'ready' && PRODUCTS.length > 0;
  $('#product-track').setAttribute('aria-busy', String(catalogState === 'loading'));
  $('#catalog-note').hidden = catalogState !== 'ready' || !PRODUCTS.length;
  $('.carousel-controls').hidden = catalogState !== 'ready' || !PRODUCTS.length;
}
function mapDatabaseProduct(row) {
  const config = window.EVA_PUBLIC_CONFIG;
  const numericPrice = row.price == null ? null : Number(row.price);
  // Una foto alojada en la propia página (https://…) se usa tal cual.
  const image = /^https:\/\//.test(String(row.image_path || '')) ? String(row.image_path) : row.image_path ? `${config.url.replace(/\/$/, '')}/storage/v1/object/public/${encodeURIComponent(config.bucket)}/${String(row.image_path).split('/').map(encodeURIComponent).join('/')}` : '';
  return {
    id: String(row.id), name: row.name || 'Referencia', category: row.category || '',
    description: row.description || '', details: row.details || '',
    price: numericPrice !== null && Number.isFinite(numericPrice) && numericPrice >= 0 ? numericPrice : null,
    image, imageAlt: row.image_alt || row.name || 'Fotografía del producto',
    availability: row.availability || 'Por confirmar',
    stock: Number(row.stock ?? 0)
  };
}
async function fetchPublishedProducts(signal) {
  const config = window.EVA_PUBLIC_CONFIG;
  if (!config?.url || !config?.publishableKey) throw new Error('Falta cargar js/catalog-config.js.');
  const rows = [];
  const pageSize = 100;
  // Paginación: no depender del máximo de filas de una sola respuesta.
  for (let offset = 0; ; offset += pageSize) {
    const url = new URL(`${config.url.replace(/\/$/, '')}/rest/v1/products`);
    url.searchParams.set('select', 'id,name,category,description,details,price,image_path,image_alt,availability,stock');
    url.searchParams.set('is_published', 'eq.true');
    url.searchParams.set('order', 'sort_order.asc,created_at.asc,id.asc');
    url.searchParams.set('limit', String(pageSize));
    url.searchParams.set('offset', String(offset));
    // Solo clave publicable: NO utiliza la sesión del administrador.
    const response = await fetch(url, {
      method: 'GET', headers: { apikey: config.publishableKey, Accept: 'application/json' },
      credentials: 'omit', cache: 'no-store', signal
    });
    if (!response.ok) {
      let detail = '';
      try { const body = await response.json(); detail = body.message || ''; } catch { }
      throw new Error(`Supabase respondió ${response.status}. ${detail}`);
    }
    const page = await response.json();
    if (!Array.isArray(page)) throw new Error('Respuesta de catálogo no válida.');
    rows.push(...page);
    if (page.length < pageSize) break;
  }
  return rows.map(mapDatabaseProduct);
}
async function loadPublishedProducts() {
  if (catalogLoading) return;
  catalogLoading = true;
  catalogState = 'loading';
  catalogError = '';
  PRODUCTS.splice(0);
  renderCarousel(); renderCatalogState(); renderCatalog();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const products = await fetchPublishedProducts(controller.signal);
    PRODUCTS.splice(0, PRODUCTS.length, ...products);
    catalogState = 'ready';
  } catch (error) {
    catalogState = 'error';
    catalogError = error.name === 'AbortError' ? 'Tiempo de espera agotado.' : error.message;
    console.error('[Legado de Eva] No se pudo cargar el catálogo:', catalogError);
  } finally {
    clearTimeout(timer); catalogLoading = false;
    updateCategories(); renderCarousel(); renderCatalogState(); renderCatalog();
  }
}
function initMenu() {
  const toggle = $('#menu-toggle');
  const nav = $('#navigation');
  function close() { toggle.setAttribute('aria-expanded', 'false'); toggle.setAttribute('aria-label', 'Abrir menú'); nav.classList.remove('is-open'); }
  toggle.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') !== 'true';
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
    nav.classList.toggle('is-open', open);
  });
  nav.addEventListener('click', e => { if (e.target.closest('a,button')) close(); });
  document.addEventListener('click', e => { if (!e.target.closest('.header')) close(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') { close(); toggle.focus(); } });
  matchMedia('(min-width:768px)').addEventListener('change', close);
}
function initDialogs() {
  document.querySelectorAll('dialog').forEach(dialog => {
    dialog.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => dialog.close()));
    dialog.addEventListener('click', e => {
      if (e.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) dialog.close();
    });
    dialog.addEventListener('close', () => {
      document.body.classList.toggle('modal-open', !!document.querySelector('dialog[open]'));
      const trigger = dialogTriggers.get(dialog);
      if (trigger?.isConnected) trigger.focus();
    });
  });
}
function initConfiguration() {
  $('#year').textContent = new Date().getFullYear();
  $('#catalog-note').hidden = true;
  const phone = String(SITE.whatsapp).replace(/\D/g, '');
  if (/^\d{8,15}$/.test(phone)) $('#contact-status').textContent = 'Antes de comprar, confirma las condiciones directamente con la marca.';
  const names = { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok' };
  Object.entries(SITE.socials).forEach(([key, value]) => {
    const url = safeUrl(value);
    if (!url) return;
    const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = names[key] || key;
    $('#social-links').append(a);
  });
  if (!$('#social-links').children.length) $('#social-links').textContent = 'Redes oficiales próximamente';
  const select = $('#catalog-category');
  select.addEventListener('change', renderCatalog);
  $('#catalog-search').addEventListener('input', renderCatalog);
}

document.addEventListener('click', event => {
  const target = event.target.closest('button');
  if (!target) return;
  if (target.matches('[data-contact]')) contact('Hola, vengo de la página de Legado de Eva y quisiera hacer una consulta.');
  if (target.matches('[data-community]')) {
    if (safeUrl(SITE.communityUrl)) openExternal(SITE.communityUrl);
    else contact('Hola, quisiera conocer cómo participar en el Círculo de Eva.');
  }
  if (target.dataset.product) showProduct(target.dataset.product, target);
  if (target.dataset.addToCart) addToCart(target.dataset.addToCart);
  if (target.dataset.cartIncrease) changeCartQuantity(target.dataset.cartIncrease, 1);
  if (target.dataset.cartDecrease) changeCartQuantity(target.dataset.cartDecrease, -1);
  if (target.dataset.cartRemove) removeFromCart(target.dataset.cartRemove);
  if (target.dataset.inquire) {
    const product = PRODUCTS.find(p => p.id === target.dataset.inquire);
    if (product) contact(`Hola, quisiera consultar por ${product.name} (referencia ${product.id}). ¿Me confirman disponibilidad, precio total, envío y medios de pago?`);
  }
  if (target.id === 'catalog-retry') loadPublishedProducts();
  if (target.id === 'open-catalog') { renderCatalog(); openDialog($('#catalog-dialog'), target); }
  if (target.dataset.legal) {
    const url = safeUrl(SITE.legal[target.dataset.legal]);
    if (url) openExternal(url);
    else showNotice('Documento pendiente', 'La marca todavía debe proporcionar y validar este documento. Esta versión no está lista para recibir compras.');
  }
});
initMenu();
initDialogs();
initConfiguration();
initCarousel();
loadPublishedProducts();
/* Conectar la sección destacada con SITE.socials */
function initFeaturedSocials() {
  const cards = document.querySelectorAll(
    '[data-social-profile]'
  );

  let availableProfiles = 0;

  cards.forEach((card) => {
    const platform = card.dataset.socialProfile;
    const url = safeUrl(SITE.socials[platform]);

    if (!url) {
      card.hidden = true;
      card.removeAttribute('href');
      return;
    }

    card.href = url;
    card.hidden = false;
    availableProfiles += 1;
  });

  const section = document.getElementById('redes');

  if (section) {
    section.hidden = availableProfiles === 0;
  }
}
initCart();
renderCart();
initCheckout();
initFeaturedSocials();
/* Tarjetas "Explora" editables desde Supabase.
   El texto se inserta con textContent: nunca se interpreta como HTML. */
// Imagen de cada tarjeta, por su id en site_blocks.
const PATH_CARD_IMAGES = {
  '7094db1a-ace6-4ecd-87cd-29afd2df861d': {
    src: 'assets/img/tarjeta-conocete.webp',
    alt: 'Ilustración de Legado de Eva en negro y rojo con una flor: Tu cuerpo, sin misterios. Bienestar íntimo sin tabú.'
  },
  '665c1c13-d433-4497-9e32-b019cbb4053c': {
    src: 'assets/img/tarjeta-escuchate.webp',
    alt: 'Ilustración de Legado de Eva en negro y rojo con un corazón y ondas: Lo que sientes importa. Bienestar íntimo sin tabú.'
  },
  '6721c0e4-0534-40d6-bc04-45ea6b781bdc': {
    src: 'assets/img/tarjeta-disfrutate.webp',
    alt: 'Ilustración de Legado de Eva en negro y rojo con líneas en movimiento: El placer, a tu manera. Bienestar íntimo sin tabú.'
  },
  'a642c6f1-6111-44fc-ab29-0fb3f1ae5ac1': {
    src: 'assets/img/tarjeta-hablate.webp',
    alt: 'Ilustración de Legado de Eva en negro y rojo con dos globos de conversación: Tu voz tiene su espacio. Bienestar íntimo sin tabú.'
  }
};

function renderPathCards(grid, rows) {
  const cards = rows.map(row => {
    const hasBody = Boolean(row.body && row.body.trim());
    const card = document.createElement(hasBody ? 'details' : 'article');
    card.className = 'path';

    const label = document.createElement('span');
    label.className = 'path-number';
    label.textContent = row.label || '';

    const title = document.createElement('h3');
    title.textContent = row.title || '';

    const summaryText = document.createElement('p');
    summaryText.textContent = row.summary || '';

    if (!hasBody) {
      card.append(label, title, summaryText);
      return card;
    }

    const summary = document.createElement('summary');
    const toggle = document.createElement('span');
    toggle.className = 'path-toggle';
    toggle.setAttribute('aria-hidden', 'true');
    summary.append(label, title, summaryText, toggle);

    const body = document.createElement('div');
    body.className = 'path-body';
    body.textContent = row.body;

    const image = PATH_CARD_IMAGES[row.id];
    if (image) {
      const img = document.createElement('img');
      img.className = 'path-image';
      img.src = image.src;
      img.alt = image.alt;
      img.width = 1200;
      img.height = 750;
      img.loading = 'lazy';
      img.decoding = 'async';
      card.append(summary, img, body);
    } else {
      card.append(summary, body);
    }
    return card;
  });

  grid.replaceChildren(...cards);
}

async function loadPathCards() {
  const grid = document.getElementById('paths-grid');
  const section = document.getElementById('explora');
  const config = window.EVA_PUBLIC_CONFIG;
  if (!grid || !config?.url || !config?.publishableKey) return;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);

  try {
    const url = new URL(
      `${config.url.replace(/\/$/, '')}/rest/v1/site_blocks`
    );
    url.searchParams.set('select', 'id,label,title,summary,body');
    url.searchParams.set('block_type', 'eq.path');
    url.searchParams.set('order', 'sort_order.asc,created_at.asc,id.asc');
    url.searchParams.set('limit', '12');

    const response = await fetch(url, {
      method: 'GET',
      headers: {
        apikey: config.publishableKey,
        Accept: 'application/json'
      },
      credentials: 'omit',
      cache: 'no-store',
      signal: controller.signal
    });

    if (!response.ok) {
      throw new Error(`Supabase respondió ${response.status}.`);
    }

    const rows = await response.json();
    if (!Array.isArray(rows)) throw new Error('Respuesta no válida.');

    renderPathCards(grid, rows);
    if (section) section.hidden = rows.length === 0;
  } catch (error) {
    // Se conservan las tarjetas del HTML como respaldo.
    console.warn('[Legado de Eva] No se pudieron cargar las tarjetas:', error);
  } finally {
    clearTimeout(timer);
  }
}

loadPathCards();