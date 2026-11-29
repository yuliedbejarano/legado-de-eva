/* Administrador de catálogo. La autorización efectiva la aplican las políticas RLS. */
'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const db = window.evaDb;
  const cfg = window.EVA_CONFIG;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = value => value == null ? 'Precio por consultar' : new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 2 }).format(Number(value));
  let products = [], currentUser = null, saving = false, listBusy = false, initialPath = null, removeImage = false, previewUrl = null;

  function message(id, text = '', kind = 'error') { $(id).textContent = text; $(id).dataset.kind = kind; }
  function publicUrl(path) { return path ? db.storage.from(cfg.bucket).getPublicUrl(path).data.publicUrl : ''; }
  function releasePreview() { if (previewUrl) { URL.revokeObjectURL(previewUrl); previewUrl = null; } }
  function setPreview(url) {
    const area = $('image-preview'); area.replaceChildren();
    if (!url) { area.textContent = 'Sin fotografía'; return; }
    const img = new Image(); img.alt = 'Vista previa del producto'; img.src = url;
    img.addEventListener('error', () => { area.textContent = 'No se pudo mostrar la imagen'; }, { once: true });
    area.append(img);
  }
  function render() {
    const query = $('search').value.trim().toLocaleLowerCase('es');
    const mode = $('visibility').value;
    const filtered = products.filter(p => `${p.name} ${p.category}`.toLocaleLowerCase('es').includes(query) && (mode === 'all' || (mode === 'published' ? p.is_published : !p.is_published)));
    $('product-count').textContent = `${filtered.length} de ${products.length} productos`;
    $('product-list').innerHTML = filtered.length ? filtered.map(p => `
      <article class="product-row"><div class="thumbnail">${p.image_path ? `<img src="${esc(publicUrl(p.image_path))}" alt="${esc(p.image_alt || p.name)}" loading="lazy">` : 'Sin foto'}</div>
      <div class="row-copy"><h2>${esc(p.name)}</h2><span class="badge ${p.is_published ? 'live' : ''}">${p.is_published ? 'Publicado' : 'Oculto'}</span><p>${esc(p.category)} · ${esc(money(p.price))}</p><p>
  ${esc(p.availability)}
  · Stock: ${esc(p.stock ?? 0)}
  · Orden ${esc(p.sort_order)}
</p></div>
      <div class="row-actions"><button type="button" class="button outline" data-edit="${p.id}">Editar</button><button type="button" class="button outline" data-publish="${p.id}">${p.is_published ? 'Ocultar' : 'Publicar'}</button><button type="button" class="button danger" data-delete="${p.id}">Eliminar</button></div></article>`).join('') : '<p class="empty">No hay productos para mostrar. Puedes crear uno con “Nuevo producto”.</p>';
    $('product-list').querySelectorAll('img').forEach(img => img.addEventListener('error', () => { img.parentElement.textContent = 'Sin imagen disponible'; }, { once: true }));
    $('categories').innerHTML = [...new Set(products.map(p => p.category))].map(c => `<option value="${esc(c)}"></option>`).join('');
  }
  async function loadProducts() {
    if (!currentUser) return;
    listBusy = true; $('reload').disabled = true;
    try {
      const { data, error } = await db.from('products').select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: true });
      if (error) throw error;
      if (!currentUser) return;
      products = data || []; render();
    } finally { listBusy = false; $('reload').disabled = false; }
  }
  async function ensureAdmin() {
    const { data, error } = await db.auth.getUser();
    if (error || data.user?.id !== cfg.adminUid) throw new Error('La sesión no está autorizada. Cierra sesión y entra nuevamente.');
    return data.user;
  }
  async function showSession(session) {
    const allowed = session?.user?.id === cfg.adminUid;
    currentUser = allowed ? session.user : null;
    $('boot').hidden = true; $('login-panel').hidden = allowed; $('workspace').hidden = !allowed;
    if (!allowed) {
      if ($('editor').open) $('editor').close();
      products = []; $('product-list').replaceChildren();
      if (session?.user) {
        message('login-message', 'Esta cuenta no tiene permiso para administrar Legado de Eva.');
        await db.auth.signOut();
      }
      return;
    }
    try { await loadProducts(); } catch (e) { message('global-message', 'No se pudo cargar el catálogo: ' + e.message); }
  }
  function openEditor(product = null) {
    $('product-form').reset(); message('editor-message'); releasePreview();
    $('product-id').value = product?.id || '';
    $('editor-title').textContent = product ? 'Editar producto' : 'Nuevo producto';
    $('name').value = product?.name || '';
    $('category').value = product?.category || 'Selección de Eva';
    $('description').value = product?.description || '';
    $('details').value = product?.details || '';
    $('price').value = product?.price ?? '';
    $('stock').value = product?.stock ?? 0;
    $('availability').value = product?.availability || 'Por confirmar';
    $('sort-order').value = product?.sort_order ?? 0;
    $('is-published').checked = product?.is_published ?? false;
    $('image-alt').value = product?.image_alt || '';
    initialPath = product?.image_path || null; removeImage = false;
    setPreview(publicUrl(initialPath));
    $('editor').showModal(); document.body.classList.add('modal-open');
    $('name').focus();
  }
  function closeEditor() { if (!saving) $('editor').close(); }
  function setSaving(value) {
    saving = value;
    $('product-fields').disabled = value;
    ['save-product', 'cancel-edit', 'close-editor', 'logout'].forEach(id => $(id).disabled = value);
    $('save-product').textContent = value ? 'Guardando…' : 'Guardar producto';
  }
  function validateFile(file) {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Elige una fotografía JPEG, PNG o WebP.');
    if (file.size > 5242880) throw new Error('La fotografía supera el límite de 5 MiB.');
    if (file.size === 0) throw new Error('El archivo de imagen está vacío.');
  }
  async function save(event) {
    event.preventDefault(); if (saving || !currentUser) return;
    const name = $('name').value.trim(); const category = $('category').value.trim();
    const priceText = $('price').value.trim(); const price = priceText === '' ? null : Number(priceText);
    const order = Number($('sort-order').value || 0);
    const stockText = $('stock').value.trim();
    const stock = stockText === '' ? NaN : Number(stockText);
    const file = $('image-file').files[0];
    let uploadedPath = null, saved = false;
    try {
      if (!name || !category) throw new Error('Completa el nombre y la categoría.');
      if (
        !Number.isInteger(stock) ||
        stock < 0 ||
        stock > 2147483647
      ) {
        throw new Error(
          'El stock debe ser un número entero mayor o igual a cero.'
        );
      }
      if (price !== null && (!Number.isFinite(price) || price < 0 || price > 9999999999.99)) throw new Error('Revisa el precio.');
      if (!Number.isInteger(order) || order < -2147483648 || order > 2147483647) throw new Error('El orden debe ser un número entero válido.');
      validateFile(file);
      setSaving(true); message('editor-message', 'Guardando cambios…', 'info');
      await ensureAdmin();
      let path = removeImage ? null : initialPath;
      if (file) {
        const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[file.type];
        uploadedPath = `products/${crypto.randomUUID()}.${ext}`;
        const { error } = await db.storage.from(cfg.bucket).upload(uploadedPath, file, { contentType: file.type, cacheControl: '3600', upsert: false });
        if (error) throw error;
        path = uploadedPath;
      }
      const payload = {
        name,
        category,
        description: $('description').value.trim(),
        details: $('details').value.trim(),
        price,
        stock,
        image_path: path,
        image_alt: $('image-alt').value.trim(),
        availability: $('availability').value,
        is_published: $('is-published').checked,
        sort_order: order
      };
      const id = $('product-id').value;
      const result = id ? await db.from('products').update(payload).eq('id', id).select('id').single() : await db.from('products').insert(payload).select('id').single();
      if (result.error) throw result.error;
      saved = true;
      setSaving(false); $('editor').close();
      message('global-message', 'Producto guardado en Supabase.', 'success');
      try { await loadProducts(); } catch (e) { message('global-message', 'Se guardó, pero no se pudo actualizar la lista. Pulsa “Actualizar lista”. ' + e.message); }
    } catch (e) {
      if (uploadedPath && !saved) {
        try { const { error } = await db.storage.from(cfg.bucket).remove([uploadedPath]); if (error) console.warn('Imagen pendiente de limpieza:', uploadedPath); } catch { }
      }
      message('editor-message', 'No se pudo guardar: ' + e.message);
    } finally { setSaving(false); }
  }
  async function mutate(button) {
    if (saving || listBusy) return;
    const id = button.dataset.publish || button.dataset.delete;
    const p = products.find(item => item.id === id); if (!p) return;
    const deleting = !!button.dataset.delete;
    if (deleting && !confirm(`¿Eliminar “${p.name}” de la base de datos? Esta acción no se puede deshacer. Su fotografía no se eliminará automáticamente.`)) return;
    if (!deleting && !p.is_published && !confirm(`¿Publicar “${p.name}”? Confirma que sus datos están revisados.`)) return;
    listBusy = true; $('new-product').disabled = true;
    $('product-list').querySelectorAll('button').forEach(b => b.disabled = true);
    let completed = false;
    try {
      await ensureAdmin();
      const result = deleting ? await db.from('products').delete().eq('id', id).select('id').single() : await db.from('products').update({ is_published: !p.is_published }).eq('id', id).select('id').single();
      if (result.error) throw result.error;
      completed = true; message('global-message', deleting ? 'Producto eliminado.' : 'Visibilidad actualizada.', 'success');
      await loadProducts();
    } catch (e) { message('global-message', (completed ? 'El cambio se guardó; actualiza la lista. ' : 'No se pudo completar el cambio. ') + e.message); }
    finally { listBusy = false; $('new-product').disabled = false; $('product-list').querySelectorAll('button').forEach(b => b.disabled = false); }
  }
  if (!db) { $('boot').textContent = window.evaConnectionError || 'No se pudo iniciar la conexión. Revisa los archivos y tu conexión.'; return; }
  $('login-form').addEventListener('submit', async event => {
    event.preventDefault(); $('login-button').disabled = true; message('login-message', 'Comprobando acceso…', 'info');
    try {
      const { data, error } = await db.auth.signInWithPassword({ email: cfg.adminEmail, password: $('password').value });
      if (error) throw error;
      if (data.user?.id !== cfg.adminUid) { await db.auth.signOut(); throw new Error('Cuenta sin autorización.'); }
      $('password').value = ''; message('login-message'); await showSession(data.session);
    } catch (e) { message('login-message', 'No se pudo entrar. Revisa la contraseña y la conexión. ' + (e.message || '')); }
    finally { $('login-button').disabled = false; }
  });
  $('toggle-password').addEventListener('click', () => { const show = $('password').type === 'password'; $('password').type = show ? 'text' : 'password'; $('toggle-password').textContent = show ? 'Ocultar' : 'Mostrar'; $('toggle-password').setAttribute('aria-pressed', String(show)); $('toggle-password').setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Mostrar contraseña'); });
  $('logout').addEventListener('click', async () => { if (saving) return; const { error } = await db.auth.signOut(); if (error) message('global-message', error.message); else await showSession(null); });
  $('search').addEventListener('input', render); $('visibility').addEventListener('change', render);
  $('reload').addEventListener('click', async () => { if (listBusy) return; message('global-message'); try { await loadProducts(); } catch (e) { message('global-message', e.message); } });
  $('new-product').addEventListener('click', () => { if (!saving && !listBusy) openEditor(); });
  $('close-editor').addEventListener('click', closeEditor); $('cancel-edit').addEventListener('click', closeEditor);
  $('editor').addEventListener('cancel', event => { if (saving) event.preventDefault(); });
  $('editor').addEventListener('close', () => { releasePreview(); document.body.classList.remove('modal-open'); });
  $('product-form').addEventListener('submit', save);
  $('image-file').addEventListener('change', () => { message('editor-message'); releasePreview(); const file = $('image-file').files[0]; try { validateFile(file); if (file) { previewUrl = URL.createObjectURL(file); removeImage = false; setPreview(previewUrl); } else setPreview(removeImage ? '' : publicUrl(initialPath)); } catch (e) { $('image-file').value = ''; setPreview(removeImage ? '' : publicUrl(initialPath)); message('editor-message', e.message); } });
  $('remove-image').addEventListener('click', () => { releasePreview(); $('image-file').value = ''; removeImage = true; setPreview(''); });
  $('product-list').addEventListener('click', event => { const button = event.target.closest('button'); if (!button || listBusy || saving) return; if (button.dataset.edit) { const p = products.find(p => p.id === button.dataset.edit); if (p) openEditor(p); } else mutate(button); });
  db.auth.onAuthStateChange((event, session) => {
    // No llamar APIs de Supabase dentro del callback síncrono de Auth.
    if (event === 'SIGNED_OUT') setTimeout(() => showSession(null), 0);
    if (event === 'TOKEN_REFRESHED') currentUser = session?.user?.id === cfg.adminUid ? session.user : null;
  });
  (async () => { try { const { data, error } = await db.auth.getSession(); if (error) throw error; if (data.session) { await ensureAdmin(); } await showSession(data.session); } catch (e) { await db.auth.signOut(); await showSession(null); message('login-message', e.message); } })();
})();
