import { esc, formatDateDMY, formatMoneyAlways, getCurrentTime12h, addDaysISO, uid, showToast, askConfirm } from './utils.js';

export function ensureDayBeverages(db, dateStr) {
  if (!db.beverageReports) db.beverageReports = {};
  const products = (db.products || []).filter((p) => p.active !== false);

  if (!db.beverageReports[dateStr]) {
    // Intentar heredar del día anterior Turno C si existe
    const prevDates = Object.keys(db.beverageReports).filter((d) => d < dateStr).sort();
    const prevCarry = {};
    if (prevDates.length > 0) {
      const lastDate = prevDates[prevDates.length - 1];
      const prevDay = db.beverageReports[lastDate];
      reconcileShiftCarryOver(prevDay, products);
      for (const p of products) {
        const cItem = prevDay?.C?.items?.[p.id];
        if (cItem) {
          prevCarry[p.id] = Math.max(0, (Number(cItem.startStock) || 0) - (Number(cItem.sold) || 0) + (Number(cItem.restock) || 0));
        }
      }
    }

    const mkItems = (useCarry) => {
      const map = {};
      for (const p of products) {
        map[p.id] = {
          startStock: useCarry ? (prevCarry[p.id] || 0) : 0,
          price: Number(p.price) || 4.00,
          sold: 0,
          restock: 0
        };
      }
      return map;
    };

    db.beverageReports[dateStr] = {
      A: {
        receptionist: db.settings.receptionists?.A || 'SUELI RODRIGUEZ',
        lockedStart: false,
        items: mkItems(true),
        notes: []
      },
      B: {
        receptionist: db.settings.receptionists?.B || 'LIA GUEDEZ',
        lockedStart: true,
        items: mkItems(false),
        notes: []
      },
      C: {
        receptionist: db.settings.receptionists?.C || 'LUCIANO GUEDEZ',
        lockedStart: true,
        items: mkItems(false),
        notes: []
      }
    };
  }

  // Asegurar que cualquier producto nuevo exista en los 3 turnos
  const dayRep = db.beverageReports[dateStr];
  for (const s of ['A', 'B', 'C']) {
    if (!dayRep[s].items) dayRep[s].items = {};
    if (!Array.isArray(dayRep[s].notes)) dayRep[s].notes = [];
    for (const p of products) {
      if (!dayRep[s].items[p.id]) {
        dayRep[s].items[p.id] = {
          startStock: 0,
          price: Number(p.price) || 4.00,
          sold: 0,
          restock: 0
        };
      }
    }
  }

  reconcileShiftCarryOver(dayRep, products);
  return dayRep;
}

export function calcClosingStock(item) {
  const start = Number(item?.startStock) || 0;
  const sold = Number(item?.sold) || 0;
  const restock = Number(item?.restock) || 0;
  return Math.max(0, start - sold + restock);
}

export function reconcileShiftCarryOver(dayRep, products) {
  if (!dayRep) return;
  for (const p of products) {
    const closeA = calcClosingStock(dayRep.A?.items?.[p.id]);
    if (dayRep.B && dayRep.B.lockedStart !== false && dayRep.B.items?.[p.id]) {
      dayRep.B.items[p.id].startStock = closeA;
    }
    const closeB = calcClosingStock(dayRep.B?.items?.[p.id]);
    if (dayRep.C && dayRep.C.lockedStart !== false && dayRep.C.items?.[p.id]) {
      dayRep.C.items[p.id].startStock = closeB;
    }
  }
}

export function renderBeveragesView(ctx) {
  const { db } = ctx;
  const products = (db.products || []).filter((p) => p.active !== false);
  const dayRep = ensureDayBeverages(db, db.settings.activeDate);

  // Actualizar selector de venta rápida
  const qsShift = document.getElementById('qs-shift');
  if (qsShift) qsShift.value = db.settings.activeShift || 'A';

  const qsProd = document.getElementById('qs-product');
  if (qsProd) {
    const prevVal = qsProd.value;
    qsProd.innerHTML = products
      .map((p) => `<option value="${esc(p.id)}">${esc(p.name)} (${formatMoneyAlways(p.price)})</option>`)
      .join('');
    if (prevVal && products.some((p) => p.id === prevVal)) {
      qsProd.value = prevVal;
    }
  }

  // Datalist de habitaciones para venta rápida
  const roomsList = document.getElementById('rooms-datalist');
  if (roomsList) {
    roomsList.innerHTML = (db.rooms || [])
      .map(
        (r) =>
          `<option value="HAB ${esc(r.number)}">${esc(r.guestName ? `${r.guestName} (${r.status})` : r.type)}</option>`
      )
      .join('');
  }

  // Calcular total vendido en el día para el badge de la pestaña
  let dayRevenue = 0;
  for (const s of ['A', 'B', 'C']) {
    for (const p of products) {
      const it = dayRep[s].items[p.id];
      dayRevenue += (Number(it.sold) || 0) * (Number(it.price) || 0);
    }
  }
  const badge = document.getElementById('badge-bebidas-total');
  if (badge) badge.textContent = formatMoneyAlways(dayRevenue);

  const container = document.getElementById('beverage-shifts-container');
  const shiftMeta = [
    { key: 'A', title: 'TURNO "A"', prevLabel: null },
    { key: 'B', title: 'TURNO "B"', prevLabel: 'Turno "A"' },
    { key: 'C', title: 'TURNO "C"', prevLabel: 'Turno "B"' }
  ];

  container.innerHTML = shiftMeta
    .map(({ key, title, prevLabel }) => {
      const sData = dayRep[key];
      let shiftTotalUnits = 0;
      let shiftTotalSoles = 0;

      const rowsHtml = products
        .map((p) => {
          const it = sData.items[p.id];
          const sold = Number(it.sold) || 0;
          const price = Number(it.price) || 0;
          const lineTotal = sold * price;
          const closing = calcClosingStock(it);

          shiftTotalUnits += sold;
          shiftTotalSoles += lineTotal;

          const startReadonly = key !== 'A' && sData.lockedStart !== false ? 'readonly' : '';

          return `
            <tr>
              <td style="font-weight:700;">${esc(p.name)}</td>
              <td style="text-align:center;">
                <input
                  type="number"
                  min="0"
                  class="bev-input"
                  data-bev-shift="${key}"
                  data-bev-prod="${esc(p.id)}"
                  data-bev-field="startStock"
                  value="${Number(it.startStock) || 0}"
                  ${startReadonly}
                  title="${startReadonly ? `Heredado automáticamente del cierre de ${prevLabel}` : 'Stock inicial editable'}"
                />
              </td>
              <td class="mono" style="text-align:right; white-space:nowrap;">${formatMoneyAlways(price)}</td>
              <td style="text-align:center;">
                <input
                  type="number"
                  min="0"
                  class="bev-input"
                  data-bev-shift="${key}"
                  data-bev-prod="${esc(p.id)}"
                  data-bev-field="sold"
                  value="${sold || ''}"
                  placeholder="0"
                />
              </td>
              <td class="mono" style="text-align:right; font-weight:700; white-space:nowrap;">
                ${sold > 0 ? formatMoneyAlways(lineTotal) : 'S/. -'}
              </td>
              <td style="text-align:center;">
                <input
                  type="number"
                  min="0"
                  class="bev-input"
                  data-bev-shift="${key}"
                  data-bev-prod="${esc(p.id)}"
                  data-bev-field="restock"
                  value="${Number(it.restock) || ''}"
                  placeholder="0"
                />
              </td>
              <td class="mono" style="text-align:center; font-weight:800; font-size:13.5px; background:#F8F7F3;">
                ${closing}
              </td>
            </tr>
          `;
        })
        .join('');

      return `
        <div class="panel" style="margin-bottom:0;">
          <div class="panel-header">
            <div style="display:flex; align-items:center; gap:12px; flex-wrap:wrap;">
              <span class="status-pill" style="background:#16212E; color:#FFF; font-size:12px;">${title}</span>
              <div style="display:flex; align-items:center; gap:6px;">
                <span style="font-size:12px; color:var(--ink-muted); font-weight:600;">Responsable:</span>
                <input
                  type="text"
                  class="text-input"
                  style="padding:4px 8px; font-weight:700; width:195px;"
                  data-shift-rec="${key}"
                  value="${esc(sData.receptionist || '')}"
                />
              </div>
              <span class="mono" style="font-size:12px; color:var(--ink-muted);">FECHA: ${formatDateDMY(db.settings.activeDate)}</span>
            </div>

            <div style="display:flex; align-items:center; gap:14px;">
              ${
                prevLabel
                  ? `<label style="font-size:12px; color:var(--ink-secondary); display:flex; align-items:center; gap:5px; cursor:pointer;">
                      <input type="checkbox" data-lock-start="${key}" ${sData.lockedStart !== false ? 'checked' : ''} />
                      <span>Arrastrar cierre de ${prevLabel}</span>
                    </label>`
                  : ''
              }
              <div class="mono" style="font-weight:800; font-size:13.5px; color:var(--ink-primary);">
                Total Turno: ${formatMoneyAlways(shiftTotalSoles)} (${shiftTotalUnits} und.)
              </div>
            </div>
          </div>

          <div class="table-scroll">
            <table class="aris-table">
              <thead>
                <tr>
                  <th>PRODUCTO</th>
                  <th style="text-align:center; width:130px;">STOCK DE INICIO</th>
                  <th style="text-align:right; width:95px;">PRECIO</th>
                  <th style="text-align:center; width:110px;">VENTA</th>
                  <th style="text-align:right; width:115px;">TOTAL</th>
                  <th style="text-align:center; width:125px;">INGRESO (REPOS.)</th>
                  <th style="text-align:center; width:135px;">STOCK DE CIERRE</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>

          <div class="bev-notes-area">
            <div style="font-size:11.5px; font-weight:700; color:var(--ink-secondary); margin-bottom:6px; text-transform:uppercase; letter-spacing:0.04em;">
              Detalle de consumos / habitaciones / observaciones del ${title}:
            </div>
            <div class="bev-note-list">
              ${
                sData.notes.length === 0
                  ? `<div style="font-size:12px; color:var(--ink-muted); font-style:italic;">Sin anotaciones en este turno.</div>`
                  : sData.notes
                      .map(
                        (n) => `
                    <div class="bev-note-item ${n.highlight ? 'highlight' : ''}">
                      <span>${esc(n.text)}</span>
                      <button type="button" class="btn btn-xs" data-del-note="${n.id}" data-note-shift="${key}" title="Quitar nota">✕</button>
                    </div>
                  `
                      )
                      .join('')
              }
            </div>
            <div style="display:flex; gap:8px;">
              <input
                type="text"
                class="text-input"
                style="flex:1; padding:5px 10px; font-size:12.5px;"
                placeholder="Añadir observación manual (ej: 1 FANTA ROJA Y 1 AGUA SIN GAS - HAB 503 - 10:10AM)"
                data-note-input="${key}"
              />
              <button type="button" class="btn btn-sm" data-add-note="${key}">+ Anotar línea</button>
            </div>
          </div>
        </div>
      `;
    })
    .join('');

  // Eventos de inputs numéricos de stock/venta/ingreso
  container.querySelectorAll('[data-bev-field]').forEach((inp) => {
    inp.addEventListener('change', async () => {
      const sh = inp.dataset.bevShift;
      const prodId = inp.dataset.bevProd;
      const field = inp.dataset.bevField;
      const val = Math.max(0, parseInt(inp.value, 10) || 0);

      const item = dayRep[sh].items[prodId];
      if (field === 'sold') {
        const maxAvail = (Number(item.startStock) || 0) + (Number(item.restock) || 0);
        if (val > maxAvail) {
          showToast(`Atención: la venta (${val}) supera el stock disponible (${maxAvail}). Ajustado a ${maxAvail}.`);
          item.sold = maxAvail;
        } else {
          item.sold = val;
        }
      } else {
        item[field] = val;
      }

      reconcileShiftCarryOver(dayRep, products);
      await ctx.persistAndRender();
    });
  });

  // Cambio de responsable del turno
  container.querySelectorAll('[data-shift-rec]').forEach((inp) => {
    inp.addEventListener('change', async () => {
      const sh = inp.dataset.shiftRec;
      const name = inp.value.trim().toUpperCase();
      dayRep[sh].receptionist = name;
      if (db.settings.receptionists) {
        db.settings.receptionists[sh] = name;
      }
      await ctx.persistAndRender();
    });
  });

  // Bloqueo/desbloqueo de arrastre automático
  container.querySelectorAll('[data-lock-start]').forEach((chk) => {
    chk.addEventListener('change', async () => {
      const sh = chk.dataset.lockStart;
      dayRep[sh].lockedStart = chk.checked;
      reconcileShiftCarryOver(dayRep, products);
      await ctx.persistAndRender(
        chk.checked ? `Arrastre automático activado en Turno "${sh}"` : `Stock inicial manual habilitado en Turno "${sh}"`
      );
    });
  });

  // Añadir y borrar notas de consumo debajo del cuadro
  container.querySelectorAll('[data-add-note]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const sh = btn.dataset.addNote;
      const input = container.querySelector(`[data-note-input="${sh}"]`);
      const txt = input.value.trim().toUpperCase();
      if (!txt) return;
      dayRep[sh].notes.push({
        id: uid('note'),
        text: txt,
        highlight: txt.includes('HAB') || txt.includes('V.P'),
        time: getCurrentTime12h()
      });
      input.value = '';
      await ctx.persistAndRender('Observación agregada al turno');
    });
  });

  container.querySelectorAll('[data-note-input]').forEach((inp) => {
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        container.querySelector(`[data-add-note="${inp.dataset.noteInput}"]`)?.click();
      }
    });
  });

  container.querySelectorAll('[data-del-note]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const sh = btn.dataset.noteShift;
      const noteId = btn.dataset.delNote;
      const note = dayRep[sh].notes.find((n) => n.id === noteId);
      const item = note?.prodId ? dayRep[sh].items[note.prodId] : null;
      if (item && !(await askConfirm('¿Anular esta venta? El stock se devolverá.'))) return;
      if (item) item.sold = Math.max(0, (Number(item.sold) || 0) - note.qty);
      dayRep[sh].notes = dayRep[sh].notes.filter((n) => n.id !== noteId);
      reconcileShiftCarryOver(dayRep, products);
      await ctx.persistAndRender(item ? 'Venta anulada y stock devuelto' : 'Línea de observación eliminada');
    });
  });
}

export function initBeverageToolbar(ctx) {
  document.getElementById('btn-register-beverage-sale').addEventListener('click', async () => {
    const { db, persistAndRender } = ctx;
    const products = (db.products || []).filter((p) => p.active !== false);
    const dayRep = ensureDayBeverages(db, db.settings.activeDate);

    const sh = document.getElementById('qs-shift').value || 'A';
    const prodId = document.getElementById('qs-product').value;
    const qty = Math.max(1, parseInt(document.getElementById('qs-qty').value, 10) || 1);
    const target = document.getElementById('qs-target').value.trim().toUpperCase() || 'VENTA DIRECTA';

    const prod = products.find((p) => p.id === prodId);
    if (!prod) return;

    const item = dayRep[sh].items[prodId];
    const available = calcClosingStock(item);
    if (qty > available) {
      showToast(`Stock insuficiente de ${prod.name} en Turno "${sh}" (Disponible: ${available}). Registra reposición en INGRESO primero.`);
      return;
    }

    item.sold = (Number(item.sold) || 0) + qty;
    const nowTime = getCurrentTime12h();
    dayRep[sh].notes.push({
      id: uid('sale'),
      text: `${qty} ${prod.name} - ${target} - ${nowTime}`,
      highlight: true,
      time: nowTime,
      prodId,
      qty
    });

    reconcileShiftCarryOver(dayRep, products);
    document.getElementById('qs-qty').value = '1';
    document.getElementById('qs-target').value = '';

    await persistAndRender(`Venta registrada en Turno "${sh}": ${qty} ${prod.name} (${target})`);
  });

  document.getElementById('btn-carry-next-day').addEventListener('click', async () => {
    const { db, persistAndRender } = ctx;
    const products = (db.products || []).filter((p) => p.active !== false);
    const currentDayRep = ensureDayBeverages(db, db.settings.activeDate);
    reconcileShiftCarryOver(currentDayRep, products);

    const nextDate = addDaysISO(db.settings.activeDate, 1);
    const nextRep = ensureDayBeverages(db, nextDate);

    // Forzar copia exacta del Stock de Cierre de Turno C al Stock de Inicio de Turno A del nuevo día
    for (const p of products) {
      nextRep.A.items[p.id].startStock = calcClosingStock(currentDayRep.C.items[p.id]);
    }
    reconcileShiftCarryOver(nextRep, products);

    db.settings.activeDate = nextDate;
    db.settings.activeShift = 'A';

    await persistAndRender(`Stock de cierre trasladado al nuevo día ${formatDateDMY(nextDate)} (Turno "A")`);
  });
}
