/* Legado de Eva — Consulta administrativa de pedidos. */
'use strict';

(() => {
    const db = window.evaDb;
    const cfg = window.EVA_CONFIG;
    const list = document.getElementById('orders-list');
    const message = document.getElementById('orders-message');
    const reload = document.getElementById('reload-orders');

    if (!db || !cfg || !list || !message || !reload) return;

    let allowed = false;
    let version = 0;
    let confirming = false;

    const esc = value => String(value ?? '').replace(
        /[&<>"']/g,
        char => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        }[char])
    );

    const money = value => value == null
        ? 'Por confirmar'
        : new Intl.NumberFormat('es-CO', {
            style: 'currency',
            currency: 'COP',
            maximumFractionDigits: 2
        }).format(Number(value));

    const states = {
        pending: 'Pendiente de confirmación',
        confirmed: 'Confirmado',
        dispatched: 'Despachado',
        delivered: 'Entregado',
        cancelled: 'Cancelado'
    };

    function clear() {
        version += 1;
        list.replaceChildren();
        message.textContent = '';
        reload.disabled = true;
    }

    function renderOrder(order) {
        const items = order.order_items || [];
        const address = [
            order.department,
            order.city,
            order.neighborhood,
            order.address,
            order.address_details
        ].filter(Boolean).join(' · ');

        const date = new Date(order.created_at)
            .toLocaleString('es-CO', {
                timeZone: 'America/Bogota'
            });

        return `
      <article class="order-card">
        <h3>${esc(order.order_number)}</h3>

        <p class="small">
          ${esc(date)} ·
          ${esc(states[order.status] || order.status)}
        </p>

        <dl class="order-data">
          <dt>Compradora</dt>
          <dd>${esc(order.customer_name)}</dd>

          <dt>Celular</dt>
          <dd>${esc(order.customer_phone)}</dd>

          <dt>Entrega</dt>
          <dd>${esc(address)}</dd>

          <dt>Recibe</dt>
          <dd>${esc(order.recipient_name || order.customer_name)}</dd>

          <dt>Indicaciones</dt>
          <dd>${esc(order.delivery_notes || 'Sin indicaciones adicionales')}</dd>
        </dl>

        <h4>Productos</h4>

        ${items.length
                ? `<ul class="order-products">
                ${items.map(item => `
                  <li>
                    ${esc(item.product_name)}
                    × ${esc(item.quantity)}
                    — ${esc(money(item.line_total))}
                  </li>
                `).join('')}
              </ul>`
                : '<p class="message">Pedido sin artículos: revisar antes de gestionar.</p>'
            }

        <p>
          Subtotal de productos:
          <strong>${esc(money(order.products_subtotal))}</strong>
        </p>

        <p>
          Envío: ${esc(money(order.shipping_cost))}
          <br>
          Total final: ${esc(money(order.final_total))}
        </p>

     <p class="small">
  ${order.stock_restored_at
                ? 'Pedido cancelado: las unidades fueron devueltas al inventario.'
                : order.stock_deducted
                    ? 'Inventario descontado.'
                    : 'Esta solicitud no ha descontado inventario.'
            }
</p>

${order.status === 'cancelled'
                ? `
      <div class="order-cancelled-note">
        <strong>Pedido cancelado</strong>
        <p>${esc(order.cancellation_reason || 'Sin motivo registrado.')}</p>
        ${order.cancelled_at
                    ? `<p class="small">
                ${esc(new Date(order.cancelled_at).toLocaleString(
                        'es-CO',
                        { timeZone: 'America/Bogota' }
                    ))}
              </p>`
                    : ''
                }
      </div>
    `
                : ''
            }
        ${order.status === 'pending' &&
                !order.stock_deducted &&
                items.length
                ? `
      <form
        class="order-confirm-form"
        data-confirm-order="${esc(order.id)}"
      >
        <label>
          Envío acordado por WhatsApp
          <input
            name="shipping_cost"
            type="number"
            min="0"
            max="9999999999.99"
            step="0.01"
            value="${esc(order.shipping_cost ?? '')}"
            placeholder="Ejemplo: 15000"
            required
          >
        </label>

        <p class="small">
          Escribe solo números, sin separadores de miles.
          Usa 0 únicamente si acordaste envío sin costo.
        </p>

        <label class="order-agreement">
          <input
            name="customer_agreement"
            type="checkbox"
            required
          >
          La compradora aceptó el envío y el total final
          por WhatsApp.
        </label>

        <button type="submit" class="button">
          Confirmar pedido y descontar stock
        </button>

        <p
          class="message order-confirm-message"
          role="status"
        ></p>
      </form>
    `
                : ''
            }
            ${['pending', 'confirmed'].includes(order.status)
                ? `
      <details class="order-cancel-section">
        <summary>Cancelar este pedido</summary>

        <form
          class="order-cancel-form"
          data-cancel-order="${esc(order.id)}"
        >
          <p class="small">
            ${order.stock_deducted
                    ? 'Al cancelar, las unidades se devolverán al inventario. Utiliza esta opción solo si el pedido aún no se ha despachado.'
                    : 'Esta solicitud se cancelará sin modificar el inventario.'
                }
          </p>

          <label>
            Motivo de cancelación
            <textarea
              name="cancellation_reason"
              rows="2"
              minlength="3"
              maxlength="500"
              placeholder="Ejemplo: la compradora no desea continuar."
              required
            ></textarea>
          </label>

          <button type="submit" class="button outline">
            Confirmar cancelación
          </button>

          <p
            class="message order-cancel-message"
            role="status"
          ></p>
        </form>
      </details>
    `
                : ''
            }
            ${['confirmed', 'dispatched'].includes(order.status)
                ? `
      <div class="order-progress-actions">
        <button
          type="button"
          class="button"
          data-advance-order="${esc(order.id)}"
          data-target-status="${order.status === 'confirmed'
                    ? 'dispatched'
                    : 'delivered'
                }"
        >
          ${order.status === 'confirmed'
                    ? 'Marcar como despachado'
                    : 'Marcar como entregado'
                }
        </button>

        <p class="small">
          ${order.status === 'confirmed'
                    ? 'Úsalo cuando el paquete haya sido entregado a la transportadora o haya salido a reparto.'
                    : 'Úsalo después de verificar la entrega. Este cambio no verifica ni registra automáticamente el recaudo de la contraentrega.'
                }
        </p>

        <p class="message order-progress-message" role="status"></p>
      </div>
    `
                : ''
            }
      </article>
    `;
    }

    async function loadOrders() {
        if (!allowed || confirming) return;

        const requestVersion = ++version;
        reload.disabled = true;
        message.textContent = 'Cargando solicitudes…';

        try {
            const { data: userData, error: userError } =
                await db.auth.getUser();

            if (userError || userData.user?.id !== cfg.adminUid) {
                throw new Error('La sesión no está autorizada.');
            }

            const { data, error } = await db
                .from('orders')
                .select(`
          id,
          order_number,
          created_at,
          status,
          customer_name,
          customer_phone,
          department,
          city,
          neighborhood,
          address,
          address_details,
          recipient_name,
          delivery_notes,
          products_subtotal,
          shipping_cost,
          final_total,
         stock_deducted,
stock_restored_at,
cancelled_at,
cancellation_reason,
order_items (
            product_name,
            quantity,
            unit_price,
            line_total
          )
        `)
                .order('created_at', { ascending: false })
                .limit(100);

            if (error) throw error;
            if (!allowed || requestVersion !== version) return;

            const orders = data || [];

            list.innerHTML = orders.map(renderOrder).join('');
            message.textContent = orders.length
                ? `${orders.length} solicitudes mostradas.`
                : 'Todavía no hay solicitudes guardadas.';

        } catch (error) {
            if (!allowed || requestVersion !== version) return;

            list.replaceChildren();
            message.textContent =
                'No pudimos cargar los pedidos: ' + error.message;

        } finally {
            if (allowed && requestVersion === version) {
                reload.disabled = false;
            }
        }
    }

    function syncSession(session) {
        const wasAllowed = allowed;
        allowed = session?.user?.id === cfg.adminUid;

        if (!allowed) {
            clear();
            return;
        }

        reload.disabled = false;

        if (!wasAllowed) {
            setTimeout(() => {
                if (allowed) loadOrders();
            }, 0);
        }
    }
    list.addEventListener('submit', async event => {
        const form = event.target.closest('[data-confirm-order]');

        if (!form) return;

        event.preventDefault();

        if (!allowed || confirming) return;
        if (!form.reportValidity()) return;

        const input = form.elements.namedItem('shipping_cost');
        const shipping = Number(input.value);
        const agreement = form.elements.namedItem('customer_agreement');
        const status = form.querySelector('.order-confirm-message');
        const button = form.querySelector('button[type="submit"]');

        if (
            input.value.trim() === '' ||
            !Number.isFinite(shipping) ||
            shipping < 0 ||
            shipping > 9999999999.99
        ) {
            status.textContent = 'Revisa el costo de envío.';
            input.focus();
            return;
        }

        if (!agreement.checked) {
            status.textContent =
                'Confirma primero la aceptación de la compradora.';
            return;
        }

        const accepted = window.confirm(
            `¿Confirmar este pedido con envío de ${money(shipping)}? ` +
            'Se calculará el total final y se descontarán las unidades del inventario.'
        );

        if (!accepted) return;

        confirming = true;
        reload.disabled = true;
        button.disabled = true;
        input.disabled = true;
        agreement.disabled = true;
        status.textContent = 'Validando inventario y confirmando…';

        let completed = false;

        try {
            const { data, error } = await db.rpc(
                'confirm_eva_order',
                {
                    p_order_id: form.dataset.confirmOrder,
                    p_shipping_cost: shipping
                }
            );

            if (error) throw error;

            if (!data?.success) {
                throw new Error('No se recibió una confirmación válida.');
            }

            completed = true;

            if (allowed && form.isConnected) {
                status.textContent = data.already_confirmed
                    ? 'El pedido ya estaba confirmado. No se descontó stock otra vez.'
                    : `Pedido confirmado. Total final: ${money(data.final_total)}.`;
            }

        } catch (error) {
            console.error('[Legado de Eva] Confirmación:', error);

            if (allowed && form.isConnected) {
                status.textContent =
                    'No pudimos confirmar el resultado: ' +
                    error.message +
                    ' Actualiza los pedidos antes de volver a intentarlo.';
            }

        } finally {
            confirming = false;

            if (allowed) {
                reload.disabled = false;

                if (completed) {
                    await loadOrders();
                } else if (form.isConnected) {
                    button.disabled = false;
                    input.disabled = false;
                    agreement.disabled = false;
                }
            }
        }
    });
    list.addEventListener('submit', async event => {
        const form = event.target.closest('[data-cancel-order]');

        if (!form) return;

        event.preventDefault();

        if (!allowed || confirming) return;
        if (!form.reportValidity()) return;

        const input = form.elements.namedItem('cancellation_reason');
        const reason = input.value.trim();
        const status = form.querySelector('.order-cancel-message');
        const button = form.querySelector('button[type="submit"]');

        if (reason.length < 3 || reason.length > 500) {
            status.textContent =
                'Escribe un motivo de entre 3 y 500 caracteres.';
            input.focus();
            return;
        }

        const accepted = window.confirm(
            '¿Cancelar este pedido? ' +
            'Si se había descontado inventario, se repondrán las unidades. ' +
            'Confirma que el pedido todavía no se ha despachado.'
        );

        if (!accepted) return;

        confirming = true;
        reload.disabled = true;
        button.disabled = true;
        input.disabled = true;
        status.textContent = 'Procesando cancelación…';

        let completed = false;

        try {
            const { data, error } = await db.rpc(
                'cancel_eva_order',
                {
                    p_order_id: form.dataset.cancelOrder,
                    p_reason: reason
                }
            );

            if (error) throw error;

            if (!data?.success) {
                throw new Error('No se recibió una confirmación válida.');
            }

            completed = true;

            if (allowed && form.isConnected) {
                status.textContent = data.message;
            }

        } catch (error) {
            console.error('[Legado de Eva] Cancelación:', error);

            if (allowed && form.isConnected) {
                status.textContent =
                    'No pudimos confirmar el resultado: ' +
                    error.message +
                    ' Actualiza los pedidos antes de volver a intentarlo.';
            }

        } finally {
            confirming = false;

            if (allowed) {
                reload.disabled = false;

                if (completed) {
                    await loadOrders();
                } else if (form.isConnected) {
                    button.disabled = false;
                    input.disabled = false;
                }
            }
        }
    });
    list.addEventListener('click', async event => {
        const button = event.target.closest('[data-advance-order]');

        if (!button || !allowed || confirming) return;

        const targetStatus = button.dataset.targetStatus;
        const area = button.closest('.order-progress-actions');
        const status = area.querySelector('.order-progress-message');

        if (!['dispatched', 'delivered'].includes(targetStatus)) return;

        const question = targetStatus === 'dispatched'
            ? '¿Confirmas que el pedido ya salió a reparto o fue entregado a la transportadora? Después no podrás usar la cancelación normal.'
            : '¿Confirmas que verificaste la entrega del pedido? Esto no registra el recaudo del dinero.';

        if (!window.confirm(question)) return;

        confirming = true;
        reload.disabled = true;
        button.disabled = true;
        status.textContent = 'Actualizando estado…';

        let completed = false;

        try {
            const { data, error } = await db.rpc(
                'advance_eva_order',
                {
                    p_order_id: button.dataset.advanceOrder,
                    p_target_status: targetStatus
                }
            );

            if (error) throw error;

            if (!data?.success) {
                throw new Error('No se recibió una confirmación válida.');
            }

            completed = true;

            if (allowed && button.isConnected) {
                status.textContent = data.message;
            }

        } catch (error) {
            console.error('[Legado de Eva] Estado del pedido:', error);

            if (allowed && button.isConnected) {
                status.textContent =
                    'No pudimos confirmar el resultado: ' +
                    error.message +
                    ' Actualiza los pedidos antes de repetir la acción.';
            }

        } finally {
            confirming = false;

            if (allowed) {
                reload.disabled = false;

                if (completed) {
                    await loadOrders();
                } else if (button.isConnected) {
                    button.disabled = false;
                }
            }
        }
    });
    reload.addEventListener('click', loadOrders);

    db.auth.onAuthStateChange((_event, session) => {
        syncSession(session);
    });

    reload.disabled = true;

    // La sesión inicial también es notificada por Auth.
})();