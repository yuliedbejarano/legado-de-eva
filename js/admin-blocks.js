/* Administrador de tarjetas editables.
   La autorización efectiva la aplican las políticas RLS. */
'use strict';
(() => {
    const $ = id => document.getElementById(id);
    const db = window.evaDb;
    const cfg = window.EVA_CONFIG;
    if (!db || !cfg || !$('blocks-section')) return;

    let blocks = [];
    let authorized = false;
    let loading = false;
    let saving = false;

    function say(id, text = '', kind = 'error') {
        const el = $(id);
        el.textContent = text;
        el.dataset.kind = kind;
    }

    function pad(n) {
        return String(n).padStart(2, '0');
    }

    function toLocalInput(iso) {
        if (!iso) return '';
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return '';
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
            `T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }

    function fromLocalInput(value) {
        if (!value) return null;
        const d = new Date(value);
        return Number.isNaN(d.getTime()) ? null : d.toISOString();
    }

    function statusOf(block) {
        if (!block.is_published) return { text: 'Oculta', live: false };
        const now = Date.now();
        if (block.starts_at && new Date(block.starts_at).getTime() > now) {
            return { text: 'Programada', live: false };
        }
        if (block.ends_at && new Date(block.ends_at).getTime() <= now) {
            return { text: 'Vencida', live: false };
        }
        return { text: 'Visible', live: true };
    }

    function makeButton(label, className, dataName, id) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = className;
        button.textContent = label;
        button.dataset[dataName] = id;
        return button;
    }

    function render() {
        const list = $('blocks-list');

        if (!blocks.length) {
            const empty = document.createElement('p');
            empty.className = 'empty';
            empty.textContent = 'No hay tarjetas. Crea una con “Nueva tarjeta”.';
            list.replaceChildren(empty);
            return;
        }

        list.replaceChildren(...blocks.map(block => {
            const status = statusOf(block);
            const row = document.createElement('article');
            row.className = 'block-row';

            const copy = document.createElement('div');
            copy.className = 'row-copy';

            const title = document.createElement('h3');
            title.textContent = block.title;

            const badge = document.createElement('span');
            badge.className = 'badge' + (status.live ? ' live' : '');
            badge.textContent = status.text;

            const meta = document.createElement('p');
            meta.textContent = [
                block.label,
                block.body && block.body.trim()
                    ? 'Con texto desplegable'
                    : 'Sin texto desplegable',
                `Orden ${block.sort_order}`
            ].filter(Boolean).join(' · ');

            const summary = document.createElement('p');
            summary.textContent = block.summary;

            copy.append(title, badge, meta, summary);

            const actions = document.createElement('div');
            actions.className = 'row-actions';
            actions.append(
                makeButton('Editar', 'button outline', 'blockEdit', block.id),
                makeButton(
                    block.is_published ? 'Ocultar' : 'Publicar',
                    'button outline',
                    'blockPublish',
                    block.id
                ),
                makeButton('Eliminar', 'button danger', 'blockDelete', block.id)
            );

            row.append(copy, actions);
            return row;
        }));
    }

    async function ensureAdmin() {
        const { data, error } = await db.auth.getUser();
        if (error || data.user?.id !== cfg.adminUid) {
            throw new Error('La sesión no está autorizada. Cierra sesión y entra nuevamente.');
        }
        return data.user;
    }

    async function loadBlocks() {
        if (!authorized || loading) return;
        loading = true;
        try {
            const { data, error } = await db
                .from('site_blocks')
                .select('*')
                .eq('block_type', 'path')
                .order('sort_order', { ascending: true })
                .order('created_at', { ascending: true });
            if (error) throw error;
            if (!authorized) return;
            blocks = data || [];
            render();
        } finally {
            loading = false;
        }
    }

    function nextOrder() {
        return blocks.reduce((max, b) => Math.max(max, b.sort_order), 0) + 10;
    }

    function openEditor(block = null) {
        $('block-form').reset();
        say('block-editor-message');
        $('block-id').value = block?.id || '';
        $('block-editor-title').textContent = block ? 'Editar tarjeta' : 'Nueva tarjeta';
        $('block-label').value = block?.label || '';
        $('block-title').value = block?.title || '';
        $('block-summary').value = block?.summary || '';
        $('block-body').value = block?.body || '';
        $('block-order').value = block?.sort_order ?? nextOrder();
        $('block-starts').value = toLocalInput(block?.starts_at);
        $('block-ends').value = toLocalInput(block?.ends_at);
        $('block-published').checked = block?.is_published ?? false;
        $('block-editor').showModal();
        document.body.classList.add('modal-open');
        $('block-title').focus();
    }

    function setSaving(value) {
        saving = value;
        $('block-fields').disabled = value;
        ['save-block', 'cancel-block', 'close-block-editor'].forEach(id => {
            $(id).disabled = value;
        });
        $('save-block').textContent = value ? 'Guardando…' : 'Guardar tarjeta';
    }

    async function save(event) {
        event.preventDefault();
        if (saving || !authorized) return;

        const title = $('block-title').value.trim();
        const label = $('block-label').value.trim();
        const summary = $('block-summary').value.trim();
        const body = $('block-body').value.trim();
        const order = Number($('block-order').value || 0);
        const startsRaw = $('block-starts').value;
        const endsRaw = $('block-ends').value;
        const startsAt = fromLocalInput(startsRaw);
        const endsAt = fromLocalInput(endsRaw);
        let saved = false;

        try {
            if (!title) throw new Error('Escribe un título.');
            if (title.length > 160) throw new Error('El título supera 160 caracteres.');
            if (label.length > 60) throw new Error('La etiqueta supera 60 caracteres.');
            if (summary.length > 500) throw new Error('El resumen supera 500 caracteres.');
            if (body.length > 5000) throw new Error('El texto desplegable supera 5000 caracteres.');
            if (!Number.isInteger(order) || Math.abs(order) > 2147483647) {
                throw new Error('El orden debe ser un número entero válido.');
            }
            if ((startsRaw && !startsAt) || (endsRaw && !endsAt)) {
                throw new Error('Revisa las fechas.');
            }
            if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) {
                throw new Error('La fecha final debe ser posterior a la inicial.');
            }

            setSaving(true);
            say('block-editor-message', 'Guardando cambios…', 'info');
            await ensureAdmin();

            const payload = {
                block_type: 'path',
                label,
                title,
                summary,
                body,
                sort_order: order,
                is_published: $('block-published').checked,
                starts_at: startsAt,
                ends_at: endsAt
            };

            const id = $('block-id').value;
            const result = id
                ? await db.from('site_blocks').update(payload).eq('id', id).select('id').single()
                : await db.from('site_blocks').insert(payload).select('id').single();
            if (result.error) throw result.error;

            saved = true;
            setSaving(false);
            $('block-editor').close();
            say('blocks-message', 'Tarjeta guardada.', 'success');

            try {
                await loadBlocks();
            } catch (e) {
                say('blocks-message', 'Se guardó, pero no se pudo actualizar la lista. Recarga la página. ' + e.message);
            }
        } catch (e) {
            say('block-editor-message', 'No se pudo guardar. ' + e.message);
        } finally {
            if (!saved) setSaving(false);
        }
    }

    async function mutate(button) {
        if (saving || loading) return;
        const deleting = Boolean(button.dataset.blockDelete);
        const id = button.dataset.blockPublish || button.dataset.blockDelete;
        const block = blocks.find(item => item.id === id);
        if (!block) return;

        if (deleting && !confirm(`¿Eliminar la tarjeta “${block.title}”? Esta acción no se puede deshacer.`)) {
            return;
        }

        $('blocks-list').querySelectorAll('button').forEach(b => { b.disabled = true; });
        $('new-block').disabled = true;
        let completed = false;

        try {
            await ensureAdmin();
            const result = deleting
                ? await db.from('site_blocks').delete().eq('id', id).select('id').single()
                : await db.from('site_blocks').update({ is_published: !block.is_published }).eq('id', id).select('id').single();
            if (result.error) throw result.error;
            completed = true;
            say('blocks-message', deleting ? 'Tarjeta eliminada.' : 'Visibilidad actualizada.', 'success');
            await loadBlocks();
        } catch (e) {
            say(
                'blocks-message',
                completed
                    ? 'El cambio se guardó. Recarga la página para actualizar la lista. ' + e.message
                    : 'No se pudo completar el cambio. ' + e.message
            );
        } finally {
            $('new-block').disabled = false;
            $('blocks-list').querySelectorAll('button').forEach(b => { b.disabled = false; });
        }
    }

    function applySession(session) {
        const wasAuthorized = authorized;
        authorized = session?.user?.id === cfg.adminUid;
        $('blocks-section').hidden = !authorized;

        if (!authorized) {
            blocks = [];
            $('blocks-list').replaceChildren();
            if ($('block-editor').open) $('block-editor').close();
            return;
        }

        if (!wasAuthorized) {
            loadBlocks().catch(e => {
                say('blocks-message', 'No se pudieron cargar las tarjetas. ' + e.message);
            });
        }
    }

    $('new-block').addEventListener('click', () => {
        if (!saving && !loading) openEditor();
    });

    $('blocks-list').addEventListener('click', event => {
        const button = event.target.closest('button');
        if (!button || saving || loading) return;
        if (button.dataset.blockEdit) {
            const block = blocks.find(item => item.id === button.dataset.blockEdit);
            if (block) openEditor(block);
        } else {
            mutate(button);
        }
    });

    $('block-form').addEventListener('submit', save);
    $('close-block-editor').addEventListener('click', () => { if (!saving) $('block-editor').close(); });
    $('cancel-block').addEventListener('click', () => { if (!saving) $('block-editor').close(); });
    $('block-editor').addEventListener('cancel', event => { if (saving) event.preventDefault(); });
    $('block-editor').addEventListener('close', () => {
        if (!document.querySelector('dialog[open]')) {
            document.body.classList.remove('modal-open');
        }
    });

    // No llamar APIs de Supabase dentro del callback síncrono de Auth.
    db.auth.onAuthStateChange((event, session) => {
        setTimeout(() => applySession(session), 0);
    });

    db.auth.getSession().then(({ data }) => applySession(data.session));
})();