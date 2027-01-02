import { esc, formatDateDMY, formatMoney, getCurrentTime12h, addDaysISO, calcNights, uid, showToast, askConfirm, localISODate } from './utils.js';
import { findReservation, nextReservation, startReservation, bindReservationButtons } from './reservas.js';

const CHECKOUT_HOUR = 13; // 1:00 PM

const NEW_DAY_HOUR = 6;

// Llegó de madrugada (antes de las 6:00 AM): su día termina esa misma tarde
function isEarlyArrival(room) {
  const m = String(room.checkInTime || '').match(/^(\d{1,2}):\d{2}\s*([AP])/i);
  return Boolean(m) && m[2].toUpperCase() === 'A' && Number(m[1]) % 12 < NEW_DAY_HOUR;
}

// Sin fecha de salida registrada: 1:00 PM del mismo día (madrugada) o del siguiente
function dueDate(room) {
  const inDate = room.checkInDate || localISODate();
  return room.checkOutDate || addDaysISO(inDate, isEarlyArrival(room) ? 0 : 1);
}

// Días cobrables de estadía según la regla de la 1:00 PM
function stayDays(room, outDate) {
  if (!room.checkInDate) return '';
  const diff = Math.round((Date.parse(outDate) - Date.parse(room.checkInDate)) / 86400000);
  return Math.max(1, diff + (isEarlyArrival(room) ? 1 : 0));
}

export function renderCheckoutAlerts(ctx) {
  const box = document.getElementById('checkout-alerts');
  const today = localISODate();
  const pending = ctx.db.rooms.filter((r) => r.status === 'OCUPADA' && dueDate(r) <= today);
  const html = pending
    .map((r) => {
      const due = dueDate(r);
      const late = due < today || new Date().getHours() >= CHECKOUT_HOUR;
      const text = due < today ? `debía salir el ${formatDateDMY(due)}` : late ? 'ya pasó su hora de salida (1:00 PM)' : 'sale hoy a la 1:00 PM';
      return `<div class="checkout-alert ${late ? 'late' : ''}">
        <span><strong>Hab. ${esc(r.number)}</strong> ${esc(r.guestName)}: ${text}</span>
        <button type="button" class="btn btn-sm" data-extend="${esc(r.number)}">Ampliar 1 día</button>
        <button type="button" class="btn btn-sm btn-primary" data-leave="${esc(r.number)}">Marcar salida</button>
      </div>`;
    })
    .join('') +
    (ctx.db.reservations || [])
      .filter((r) => r.fromDate <= today)
      .map((r) => `<div class="checkout-alert">
        <span><strong>Hab. ${esc(r.roomNumber)}</strong> ${esc(r.guestName)}: ${r.fromDate < today ? `debía llegar el ${formatDateDMY(r.fromDate)}` : 'reserva para hoy'}</span>
        <button type="button" class="btn btn-sm" data-res-del="${esc(r.id)}">Cancelar reserva</button>
        <button type="button" class="btn btn-sm btn-primary" data-res-in="${esc(r.id)}">Registrar ingreso</button>
      </div>`)
      .join('');
  box.hidden = !html;
  if (box.dataset.html === html) return; // no redibujar mientras se hace clic
  box.dataset.html = html;
  box.innerHTML = html;

  bindReservationButtons(ctx, box);
  box.querySelectorAll('[data-extend]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const room = ctx.db.rooms.find((r) => r.number === btn.dataset.extend);
      if (!room || room.status !== 'OCUPADA') return;
      const newDate = addDaysISO(dueDate(room), 1);
      const clash = findReservation(ctx.db, room.number, dueDate(room), newDate);
      if (clash && !(await askConfirm(`La Hab. ${room.number} está reservada por ${clash.guestName} desde el ${formatDateDMY(clash.fromDate)}. ¿Ampliar igual?`))) return;
      room.checkOutDate = newDate;
      room.nights = stayDays(room, newDate);
      await ctx.persistAndRender(`Hab. ${room.number}: estadía ampliada hasta el ${formatDateDMY(room.checkOutDate)}`);
    });
  });
  box.querySelectorAll('[data-leave]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const num = btn.dataset.leave;
      if (await askConfirm(`¿Registrar la salida de la Hab. ${num}?`)) handleQuickRoomAction(ctx, 'checkout', num);
    });
  });
}

const consumosText = (list = []) => list.map((c) => `${c.qty} ${c.name}`).join(', ');

function renderRoomConsumos(ctx, room) {
  const box = document.getElementById('rf-consumos');
  const list = room.status === 'OCUPADA' ? room.consumos || [] : [];
  box.hidden = list.length === 0;
  box.innerHTML = `<strong>Bebidas del huésped</strong>` + list
    .map((c) => `<div class="consumo-row"><span>${esc(c.qty)} ${esc(c.name)} <small>${esc(c.time)}</small></span>
      <button type="button" class="btn btn-xs" data-del-consumo="${esc(c.id)}">Quitar</button></div>`)
    .join('');
  box.querySelectorAll('[data-del-consumo]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      room.consumos = room.consumos.filter((c) => c.id !== btn.dataset.delConsumo);
      await ctx.persistAndRender('Bebida quitada de la habitación');
      renderRoomConsumos(ctx, room);
    });
  });
}

const STATUS_LABELS = {
  DISPONIBLE: 'DISPONIBLE',
  OCUPADA: 'OCUPADA',
  SUCIO: 'SUCIO',
  RESERVA: 'RESERVA',
  BLOQUEADO: 'BLOQUEADO'
};

export function ensureDayReceptionLog(db, dateStr) {
  if (!db.receptionLogs) db.receptionLogs = {};
  if (!db.receptionLogs[dateStr]) {
    db.receptionLogs[dateStr] = { ingresos: [], salidas: [], cambios: [] };
  }
  return db.receptionLogs[dateStr];
}

export function renderRoomingView(ctx) {
  const { db, ui } = ctx;
  const rooms = db.rooms || [];
  const counts = {
    ALL: rooms.length,
    DISPONIBLE: rooms.filter((r) => r.status === 'DISPONIBLE').length,
    OCUPADA: rooms.filter((r) => r.status === 'OCUPADA').length,
    SUCIO: rooms.filter((r) => r.status === 'SUCIO').length,
    RESERVA: rooms.filter((r) => r.status === 'RESERVA').length,
    BLOQUEADO: rooms.filter((r) => r.status === 'BLOQUEADO').length
  };

  // Actualizar badge de la pestaña
  const tabBadge = document.getElementById('badge-ocupadas');
  if (tabBadge) tabBadge.textContent = `${counts.OCUPADA}/${counts.ALL}`;

  const subtitle = document.getElementById('rooming-subtitle-meta');
  if (subtitle) {
    const recName = db.settings.receptionists?.[db.settings.activeShift] || '';
    subtitle.textContent = `Fecha: ${formatDateDMY(db.settings.activeDate)} • Turno "${db.settings.activeShift}" (${recName}) • ${counts.DISPONIBLE} disponibles, ${counts.OCUPADA} ocupadas, ${counts.SUCIO} por limpiar.`;
  }

  // Barra de filtros rápidos por estado con subtítulos operativos
  const occPct = rooms.length ? Math.round((counts.OCUPADA / rooms.length) * 100) : 0;
  const kpiStrip = document.getElementById('rooming-kpi-strip');
  const kpis = [
    { key: 'ALL', label: 'Total Habitaciones', sub: '6 niveles del hotel', val: counts.ALL, color: '#131C26' },
    { key: 'DISPONIBLE', label: 'Disponibles', sub: 'Limpias para venta', val: counts.DISPONIBLE, color: '#147948' },
    { key: 'OCUPADA', label: 'Ocupadas', sub: `${occPct}% de ocupación`, val: counts.OCUPADA, color: '#1D4ED8' },
    { key: 'SUCIO', label: 'Sucias', sub: 'Pendientes limpieza', val: counts.SUCIO, color: '#D97706' },
    { key: 'RESERVA', label: 'Reservas', sub: 'Ingresos programados', val: counts.RESERVA, color: '#16A34A' },
    { key: 'BLOQUEADO', label: 'Bloqueadas', sub: 'Almacén / Uso interno', val: counts.BLOQUEADO, color: '#DC2626' }
  ];

  kpiStrip.innerHTML = kpis
    .map(
      (k) => `
      <button type="button" class="stat-tile ${ui.statusFilter === k.key ? 'active-filter' : ''}" data-status-filter="${k.key}">
        <div class="stat-meta">
          <span class="stat-label"><span class="stat-dot" style="background:${k.color}"></span>${esc(k.label)}</span>
          <span class="stat-sub">${esc(k.sub)}</span>
        </div>
        <span class="stat-value">${k.val}</span>
      </button>
    `
    )
    .join('');

  kpiStrip.querySelectorAll('[data-status-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.statusFilter = btn.dataset.statusFilter;
      renderRoomingView(ctx);
    });
  });

  document.getElementById('btn-clean-all-dirty').hidden = counts.SUCIO === 0;

  // Filtrado por texto, piso y estado
  const q = (ui.searchQuery || '').trim().toLowerCase();
  const filtered = rooms.filter((r) => {
    if (ui.statusFilter !== 'ALL' && r.status !== ui.statusFilter) return false;
    if (ui.floorFilter !== 'ALL' && r.floor !== ui.floorFilter) return false;
    if (q) {
      const hay = `${r.number} ${r.type} ${r.guestName} ${r.documentId} ${r.company} ${r.nationality} ${r.status}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const tableWrap = document.getElementById('rooming-table-wrapper');
  const cardsWrap = document.getElementById('rooming-cards-wrapper');

  if (ui.roomingViewMode === 'table') {
    tableWrap.hidden = false;
    cardsWrap.hidden = true;
    renderOfficialTable(ctx, filtered, tableWrap);
  } else {
    tableWrap.hidden = true;
    cardsWrap.hidden = false;
    renderFloorCards(ctx, filtered, cardsWrap);
  }
}

function groupByFloor(rooms) {
  const map = new Map();
  for (const r of rooms) {
    if (!map.has(r.floor)) map.set(r.floor, []);
    map.get(r.floor).push(r);
  }
  return Array.from(map.entries());
}

function renderGuestOrStatusCell(r) {
  if (r.status === 'OCUPADA') {
    return `<div style="font-weight:700; color:var(--ink-primary);">${esc(r.guestName || 'HUÉSPED REGISTRADO')}</div>`;
  }
  if (r.status === 'SUCIO') {
    const extra = r.guestName ? ` — ${esc(r.guestName)}` : '';
    return `<span class="status-pill st-SUCIO">SUCIO${extra}</span>`;
  }
  if (r.status === 'RESERVA') {
    const label = r.guestName ? `RESERVA: ${r.guestName}` : 'RESERVA';
    return `<span class="status-pill st-RESERVA">${esc(label)}</span>`;
  }
  if (r.status === 'BLOQUEADO') {
    return `<span class="status-pill st-BLOQUEADO">${esc(r.guestName || 'BLOQUEADO')}</span>`;
  }
  return `<span class="status-pill st-DISPONIBLE">DISPONIBLE</span>`;
}

function renderQuickRowActions(r) {
  const btns = [];
  if (r.status === 'DISPONIBLE') {
    btns.push(`<button type="button" class="btn btn-xs btn-primary" data-act="checkin" data-room="${r.number}">Ingreso</button>`);
    btns.push(`<button type="button" class="btn btn-xs" data-act="reserve" data-room="${r.number}">Reservar</button>`);
  } else if (r.status === 'RESERVA') {
    btns.push(`<button type="button" class="btn btn-xs btn-success" data-act="checkin-res" data-room="${r.number}">Efectuar Ingreso</button>`);
    btns.push(`<button type="button" class="btn btn-xs" data-act="edit" data-room="${r.number}">Editar</button>`);
  } else if (r.status === 'OCUPADA') {
    btns.push(`<button type="button" class="btn btn-xs btn-danger-soft" data-act="checkout" data-room="${r.number}" title="Registrar salida en Recepción y pasar a Sucio">Salida</button>`);
    btns.push(`<button type="button" class="btn btn-xs" data-act="move" data-room="${r.number}" title="Cambiar a otra habitación">Cambiar</button>`);
    btns.push(`<button type="button" class="btn btn-xs" data-act="edit" data-room="${r.number}">Editar</button>`);
  } else if (r.status === 'SUCIO') {
    btns.push(`<button type="button" class="btn btn-xs btn-success" data-act="clean" data-room="${r.number}">✓ Limpia</button>`);
    btns.push(`<button type="button" class="btn btn-xs" data-act="edit" data-room="${r.number}">Editar</button>`);
  } else if (r.status === 'BLOQUEADO') {
    btns.push(`<button type="button" class="btn btn-xs" data-act="unblock" data-room="${r.number}">Habilitar</button>`);
    btns.push(`<button type="button" class="btn btn-xs" data-act="edit" data-room="${r.number}">Editar</button>`);
  }
  return `<div class="row-actions">${btns.join('')}</div>`;
}

function renderOfficialTable(ctx, rooms, container) {
  if (rooms.length === 0) {
    container.innerHTML = `<div style="padding:28px; text-align:center; color:var(--ink-muted);">No hay habitaciones que coincidan con el filtro seleccionado.</div>`;
    return;
  }

  const groups = groupByFloor(rooms);
  let tbodyHtml = '';

  for (const [floorName, floorRooms] of groups) {
    const fDisp = floorRooms.filter((r) => r.status === 'DISPONIBLE').length;
    const fOcup = floorRooms.filter((r) => r.status === 'OCUPADA').length;
    const fSuc = floorRooms.filter((r) => r.status === 'SUCIO').length;
    const summaryParts = [`${floorRooms.length} hab.`];
    if (fDisp) summaryParts.push(`${fDisp} disp.`);
    if (fOcup) summaryParts.push(`${fOcup} ocup.`);
    if (fSuc) summaryParts.push(`${fSuc} sucias`);

    tbodyHtml += `
      <tr class="floor-divider">
        <td colspan="16">
          <div class="floor-divider-inner">
            <span>${esc(floorName)}</span>
            <span class="floor-divider-stats">${esc(summaryParts.join(' • '))}</span>
          </div>
        </td>
      </tr>
    `;

    for (const r of floorRooms) {
      const cellBgClass =
        r.status === 'SUCIO'
          ? 'cell-bg-SUCIO'
          : r.status === 'RESERVA'
          ? 'cell-bg-RESERVA'
          : r.status === 'BLOQUEADO'
          ? 'cell-bg-BLOQUEADO'
          : '';

      tbodyHtml += `
        <tr class="room-row" data-row-room="${r.number}">
          <td class="room-num-cell"><span class="room-key-pill">${esc(r.number)}</span></td>
          <td style="font-size:11.5px; font-weight:600; color:var(--ink-secondary);">${esc(r.entryType)}</td>
          <td><span class="room-type-badge room-type-${esc(r.type)}">${esc(r.type)}</span></td>
          <td class="mono" style="text-align:center;">${esc(r.pax)}</td>
          <td class="guest-status-cell ${cellBgClass}">${renderGuestOrStatusCell(r)}</td>
          <td style="font-size:12px;">${esc(r.nationality)}</td>
          <td class="mono" style="font-size:12px;">${esc(r.documentId)}</td>
          <td class="mono" style="font-size:11.5px; white-space:nowrap;">${esc(formatDateDMY(r.checkInDate))}</td>
          <td class="mono" style="font-size:11.5px; white-space:nowrap;">${esc(formatDateDMY(r.checkOutDate))}</td>
          <td class="mono" style="font-size:11.5px; white-space:nowrap;">${esc(r.checkInTime)}</td>
          <td class="mono time-out-alert" style="font-size:11.5px; white-space:nowrap;">${esc(r.checkOutTime)}</td>
          <td class="mono" style="text-align:center;">${esc(r.nights)}</td>
          <td style="font-size:12px; font-weight:600;">${esc(r.company)}</td>
          <td class="mono" style="text-align:center;">${esc(r.plan)}</td>
          <td class="mono" style="text-align:right; font-weight:700; white-space:nowrap;">${esc(formatMoney(r.rate))}</td>
          <td>${renderQuickRowActions(r)}</td>
        </tr>
      `;
    }
  }

  container.innerHTML = `
    <table class="aris-table" id="official-rooming-table">
      <thead>
        <tr>
          <th>HAB.</th>
          <th>INGRESO</th>
          <th>T. HABITACIÓN</th>
          <th>PAX</th>
          <th>NOMBRE DEL HUÉSPED / ESTADO</th>
          <th>NACIÓN</th>
          <th>DNI / PASS</th>
          <th>IN</th>
          <th>OUT</th>
          <th>HORA I.</th>
          <th>HORA S.</th>
          <th>NOCHES</th>
          <th>COMPAÑÍA / AGENCIA</th>
          <th>PLAN</th>
          <th>TARIFA</th>
          <th style="text-align:right;">ACCIONES</th>
        </tr>
      </thead>
      <tbody>${tbodyHtml}</tbody>
    </table>
  `;

  bindRoomActions(ctx, container);
}

function renderFloorCards(ctx, rooms, container) {
  if (rooms.length === 0) {
    container.innerHTML = `<div style="padding:24px; text-align:center; color:var(--ink-muted);">No hay habitaciones que coincidan con el filtro seleccionado.</div>`;
    return;
  }

  const groups = groupByFloor(rooms);
  container.innerHTML = groups
    .map(
      ([floorName, floorRooms]) => `
      <div>
        <h3 class="floor-section-title">
          <span>${esc(floorName)}</span>
          <span>${floorRooms.length} hab.</span>
        </h3>
        <div class="rooms-cards-grid">
          ${floorRooms
            .map(
              (r) => `
            <article class="room-card card-${esc(r.status)}" data-card-room="${r.number}">
              <div class="room-card-top">
                <div style="display:flex; align-items:center; gap:8px;">
                  <span class="room-card-num">${esc(r.number)}</span>
                  <span class="room-type-badge room-type-${esc(r.type)}">${esc(r.type)}</span>
                </div>
                <span class="status-pill st-${esc(r.status)}">${STATUS_LABELS[r.status] || r.status}</span>
              </div>

              <div class="room-card-body">
                <div class="room-card-guest">
                  ${
                    r.status === 'OCUPADA'
                      ? esc(r.guestName || 'Huésped en habitación')
                      : r.status === 'RESERVA'
                      ? esc(r.guestName || 'Reservada')
                      : r.status === 'BLOQUEADO'
                      ? esc(r.guestName || 'Uso interno / Bloqueado')
                      : r.status === 'SUCIO'
                      ? 'Pendiente de limpieza'
                      : 'Lista para ingreso inmediato'
                  }
                </div>
                ${r.status === 'OCUPADA' && r.consumos?.length ? `<div class="room-card-drinks">Bebidas: ${r.consumos.reduce((a, c) => a + c.qty, 0)}</div>` : ''}
                ${nextReservation(ctx.db, r.number) ? `<div class="room-card-drinks">Reserva: ${formatDateDMY(nextReservation(ctx.db, r.number).fromDate)}</div>` : ''}
                <div class="room-card-meta">
                  ${r.documentId ? `<span class="mono">DNI: ${esc(r.documentId)}</span>` : ''}
                  ${r.pax ? `<span>${esc(r.pax)} PAX</span>` : ''}
                  ${r.company ? `<span>${esc(r.company)}</span>` : ''}
                  ${r.checkOutDate ? `<span class="mono">OUT: ${esc(formatDateDMY(r.checkOutDate))}</span>` : ''}
                </div>
              </div>

              <div class="room-card-footer">
                <span class="mono" style="font-weight:700; font-size:12.5px;">${esc(formatMoney(r.rate)) || `Base S/ ${r.baseRate || 80}`}</span>
                ${renderQuickRowActions(r)}
              </div>
            </article>
          `
            )
            .join('')}
        </div>
      </div>
    `
    )
    .join('');

  bindRoomActions(ctx, container);
}

function bindRoomActions(ctx, container) {
  container.querySelectorAll('[data-act]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const act = btn.dataset.act;
      const roomNum = btn.dataset.room;
      if (act === 'reserve') return startReservation(ctx, roomNum);
      handleQuickRoomAction(ctx, act, roomNum);
    });
  });

  container.querySelectorAll('[data-row-room]').forEach((row) => {
    row.addEventListener('dblclick', () => {
      openRoomModal(ctx, row.dataset.rowRoom, 'edit');
    });
  });

  container.querySelectorAll('[data-card-room]').forEach((card) => {
    card.addEventListener('click', () => {
      openRoomModal(ctx, card.dataset.cardRoom, 'edit');
    });
  });
}

export async function handleQuickRoomAction(ctx, act, roomNum) {
  const { db, persistAndRender } = ctx;
  const room = db.rooms.find((r) => r.number === roomNum);
  if (!room) return;

  if (act === 'checkin') {
    openRoomModal(ctx, roomNum, 'checkin');
    return;
  }

  if (act === 'reserve') {
    openRoomModal(ctx, roomNum, 'reserve');
    return;
  }

  if (act === 'checkin-res') {
    openRoomModal(ctx, roomNum, 'checkin-res');
    return;
  }

  if (act === 'edit') {
    openRoomModal(ctx, roomNum, 'edit');
    return;
  }

  if (act === 'clean') {
    room.status = 'DISPONIBLE';
    room.entryType = '';
    room.pax = '';
    room.guestName = '';
    room.nationality = '';
    room.documentId = '';
    room.checkInDate = '';
    room.checkOutDate = '';
    room.checkInTime = '';
    room.checkOutTime = '';
    room.nights = '';
    room.company = '';
    room.plan = '';
    room.rate = '';
    await persistAndRender(`Habitación ${roomNum} marcada como DISPONIBLE (Limpia)`);
    return;
  }

  if (act === 'unblock') {
    room.status = 'DISPONIBLE';
    room.guestName = '';
    await persistAndRender(`Habitación ${roomNum} habilitada como DISPONIBLE`);
    return;
  }

  if (act === 'checkout') {
    const guestLabel = room.guestName || `Hab. ${roomNum}`;
    const log = ensureDayReceptionLog(db, db.settings.activeDate);
    log.salidas.push({
      id: uid('sal'),
      room: room.number,
      guestName: room.guestName || 'HUÉSPED',
      pax: Number(room.pax) || 1,
      nationality: room.nationality || 'PERUANO',
      company: room.company || '',
      rate: Number(room.rate) || 0,
      time: getCurrentTime12h(),
      shift: db.settings.activeShift,
      checkInDate: room.checkInDate,
      checkOutDate: localISODate(),
      nights: stayDays(room, localISODate()),
      consumos: consumosText(room.consumos)
    });

    // Al salir el huésped, la habitación queda automáticamente en SUCIO para limpieza
    room.status = 'SUCIO';
    room.consumos = [];
    room.checkOutTime = getCurrentTime12h();
    room.checkOutDate = localISODate();
    room.guestName = '';
    room.entryType = '';
    room.pax = '';
    room.nationality = '';
    room.documentId = '';
    room.checkInDate = '';
    room.checkInTime = '';
    room.nights = '';
    room.company = '';
    room.plan = '';
    room.rate = '';

    await persistAndRender(`Salida registrada: ${guestLabel} (Hab. ${roomNum} pasó a SUCIO y se anotó en Recepción)`);
    return;
  }

  if (act === 'move') {
    openRoomChangeModal(ctx, roomNum);
  }
}

export function openRoomModal(ctx, roomNum, mode = 'edit') {
  const { db } = ctx;
  const modal = document.getElementById('room-modal');
  const selectRoom = document.getElementById('rf-room-select');

  // Llenar selector de habitaciones
  selectRoom.innerHTML = db.rooms
    .map(
      (r) =>
        `<option value="${r.number}" ${r.number === roomNum ? 'selected' : ''}>Hab. ${r.number} — ${r.type} (${r.status})</option>`
    )
    .join('');

  const populateFields = (targetNum, currentMode) => {
    const r = db.rooms.find((x) => x.number === targetNum) || db.rooms[0];
    document.getElementById('room-modal-title').textContent =
      currentMode === 'checkin'
        ? `Nuevo Ingreso (Check-In) — Hab. ${r.number}`
        : currentMode === 'reserve'
        ? `Registrar Reserva — Hab. ${r.number}`
        : `Gestión de Habitación ${r.number} (${r.floor})`;

    document.getElementById('rf-type').value = r.type;

    if (currentMode === 'checkin') {
      document.getElementById('rf-status').value = 'OCUPADA';
      document.getElementById('rf-guest-name').value = '';
      document.getElementById('rf-document').value = '';
      document.getElementById('rf-nationality').value = 'PERUANO';
      document.getElementById('rf-entry-type').value = 'DIRECTO';
      document.getElementById('rf-pax').value = r.type === 'DOBLE' || r.type === 'MATRIMONIAL' ? 2 : 1;
      document.getElementById('rf-in-date').value = localISODate();
      document.getElementById('rf-out-date').value = '';
      document.getElementById('rf-nights').value = '';
      document.getElementById('rf-in-time').value = getCurrentTime12h();
      document.getElementById('rf-out-time').value = '';
      document.getElementById('rf-plan').value = 'S/D';
      document.getElementById('rf-company').value = '';
      document.getElementById('rf-rate').value = r.baseRate || 90;
      document.getElementById('rf-log-reception').checked = true;
    } else if (currentMode === 'checkin-res') {
      document.getElementById('rf-status').value = 'OCUPADA';
      document.getElementById('rf-guest-name').value = String(r.guestName || '').replace(/^RESERVA:?\s*/i, '');
      document.getElementById('rf-document').value = r.documentId || '';
      document.getElementById('rf-nationality').value = r.nationality || 'PERUANO';
      document.getElementById('rf-entry-type').value = 'RESERVA';
      document.getElementById('rf-pax').value = r.pax || 1;
      document.getElementById('rf-in-date').value = localISODate();
      document.getElementById('rf-out-date').value = r.checkOutDate || '';
      document.getElementById('rf-nights').value = r.nights || '';
      document.getElementById('rf-in-time').value = getCurrentTime12h();
      document.getElementById('rf-out-time').value = '';
      document.getElementById('rf-plan').value = r.plan || 'S/D';
      document.getElementById('rf-company').value = r.company || '';
      document.getElementById('rf-rate').value = r.rate || r.baseRate || 90;
      document.getElementById('rf-log-reception').checked = true;
    } else if (currentMode === 'reserve') {
      document.getElementById('rf-status').value = 'RESERVA';
      document.getElementById('rf-guest-name').value = '';
      document.getElementById('rf-document').value = '';
      document.getElementById('rf-nationality').value = 'PERUANO';
      document.getElementById('rf-entry-type').value = 'RESERVA';
      document.getElementById('rf-pax').value = 1;
      document.getElementById('rf-in-date').value = localISODate();
      document.getElementById('rf-out-date').value = '';
      document.getElementById('rf-nights').value = '';
      document.getElementById('rf-in-time').value = '';
      document.getElementById('rf-out-time').value = '';
      document.getElementById('rf-plan').value = 'S/D';
      document.getElementById('rf-company').value = '';
      document.getElementById('rf-rate').value = r.baseRate || 90;
      document.getElementById('rf-log-reception').checked = false;
    } else {
      document.getElementById('rf-status').value = r.status;
      document.getElementById('rf-guest-name').value = r.guestName || '';
      document.getElementById('rf-document').value = r.documentId || '';
      document.getElementById('rf-nationality').value = r.nationality || '';
      document.getElementById('rf-entry-type').value = r.entryType || '';
      document.getElementById('rf-pax').value = r.pax || '';
      document.getElementById('rf-in-date').value = r.checkInDate || '';
      document.getElementById('rf-out-date').value = r.checkOutDate || '';
      document.getElementById('rf-nights').value = r.nights || '';
      document.getElementById('rf-in-time').value = r.checkInTime || '';
      document.getElementById('rf-out-time').value = r.checkOutTime || '';
      document.getElementById('rf-plan').value = r.plan || '';
      document.getElementById('rf-company').value = r.company || '';
      document.getElementById('rf-rate').value = r.rate || '';
      document.getElementById('rf-log-reception').checked = r.status !== 'OCUPADA';
    }

    renderRoomConsumos(ctx, r);

    // Botones auxiliares a la izquierda del pie del modal
    const leftBox = document.getElementById('room-modal-left-actions');
    leftBox.innerHTML = '';
    if (r.status === 'OCUPADA') {
      const btnOut = document.createElement('button');
      btnOut.type = 'button';
      btnOut.className = 'btn btn-sm btn-danger-soft';
      btnOut.textContent = 'Registrar Salida (Check-Out)';
      btnOut.onclick = () => {
        modal.hidden = true;
        handleQuickRoomAction(ctx, 'checkout', r.number);
      };
      leftBox.appendChild(btnOut);

      const btnMove = document.createElement('button');
      btnMove.type = 'button';
      btnMove.className = 'btn btn-sm';
      btnMove.textContent = 'Cambiar Habitación';
      btnMove.onclick = () => {
        modal.hidden = true;
        openRoomChangeModal(ctx, r.number);
      };
      leftBox.appendChild(btnMove);
    }
  };

  modal.dataset.mode = mode;
  delete modal.dataset.reservationId;
  document.getElementById('room-form').classList.remove('show-all');
  populateFields(roomNum || db.rooms[0].number, mode);

  selectRoom.onchange = () => {
    populateFields(selectRoom.value, mode);
  };

  modal.hidden = false;
  setTimeout(() => document.getElementById('rf-guest-name')?.focus(), 40);
}

export function openRoomChangeModal(ctx, fromRoomNum) {
  const { db } = ctx;
  const fromRoom = db.rooms.find((r) => r.number === fromRoomNum);
  if (!fromRoom) return;

  const availableRooms = db.rooms.filter(
    (r) => r.number !== fromRoomNum && r.status === 'DISPONIBLE'
  );

  if (availableRooms.length === 0) {
    showToast('No hay habitaciones disponibles/limpias para realizar el cambio. Limpia una habitación primero.');
    return;
  }

  document.getElementById('rc-from-room').value = fromRoomNum;
  document.getElementById('rc-guest-summary').innerHTML = `Trasladando a <strong>${esc(
    fromRoom.guestName || 'Huésped'
  )}</strong> desde la <strong>Habitación ${esc(fromRoomNum)} (${esc(fromRoom.type)})</strong>.`;

  document.getElementById('rc-to-room').innerHTML = availableRooms
    .map((r) => `<option value="${r.number}">Hab. ${r.number} — ${r.type} (${r.floor})${nextReservation(db, r.number) ? ` • reservada ${formatDateDMY(nextReservation(db, r.number).fromDate)}` : ''}</option>`)
    .join('');

  document.getElementById('rc-reason').value = '';
  document.getElementById('room-change-modal').hidden = false;
  setTimeout(() => document.getElementById('rc-reason')?.focus(), 40);
}

export function initRoomingForms(ctx) {
  const inDateEl = document.getElementById('rf-in-date');
  const outDateEl = document.getElementById('rf-out-date');
  const nightsEl = document.getElementById('rf-nights');

  const syncNights = () => {
    const n = calcNights(inDateEl.value, outDateEl.value);
    if (n !== '') nightsEl.value = n;
  };
  inDateEl.addEventListener('change', syncNights);
  outDateEl.addEventListener('change', syncNights);

  document.getElementById('room-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const { db, persistAndRender } = ctx;
    const modal = document.getElementById('room-modal');
    const roomNum = document.getElementById('rf-room-select').value;
    const room = db.rooms.find((r) => r.number === roomNum);
    if (!room) return;

    const prevStatus = room.status;
    const newStatus = document.getElementById('rf-status').value;
    const guestName = document.getElementById('rf-guest-name').value.trim().toUpperCase();

    if (modal.dataset.mode !== 'edit' && prevStatus === 'OCUPADA') {
      showToast(`La Hab. ${roomNum} está ocupada. Registra primero la salida o elige otra.`);
      return;
    }
    if (prevStatus === 'OCUPADA' && newStatus !== 'OCUPADA') {
      const ok = await askConfirm(`La Hab. ${roomNum} está ocupada. Así NO se anotará la salida en Recepción. ¿Continuar?`);
      if (!ok) return;
    }

    // No pisar la reserva de otra persona sin avisar
    const resId = modal.dataset.reservationId;
    if (newStatus === 'OCUPADA' && prevStatus !== 'OCUPADA') {
      const inDate = document.getElementById('rf-in-date').value || localISODate();
      const outDate = document.getElementById('rf-out-date').value || addDaysISO(inDate, 1);
      const clash = findReservation(db, roomNum, inDate, outDate, resId);
      if (clash && !(await askConfirm(`La Hab. ${roomNum} está reservada por ${clash.guestName} desde el ${formatDateDMY(clash.fromDate)}. ¿Registrar igual?`))) return;
    }
    if (resId && newStatus === 'OCUPADA') db.reservations = db.reservations.filter((r) => r.id !== resId);

    room.type = document.getElementById('rf-type').value;
    room.status = newStatus;
    room.guestName = guestName;
    room.documentId = document.getElementById('rf-document').value.trim();
    room.nationality = document.getElementById('rf-nationality').value.trim().toUpperCase();
    room.entryType = document.getElementById('rf-entry-type').value;
    room.pax = document.getElementById('rf-pax').value ? Number(document.getElementById('rf-pax').value) : '';
    room.checkInDate = document.getElementById('rf-in-date').value;
    room.checkOutDate = document.getElementById('rf-out-date').value;
    room.nights = document.getElementById('rf-nights').value ? Number(document.getElementById('rf-nights').value) : '';
    room.checkInTime = document.getElementById('rf-in-time').value.trim().toUpperCase();
    room.checkOutTime = document.getElementById('rf-out-time').value.trim().toUpperCase();
    room.plan = document.getElementById('rf-plan').value;
    room.company = document.getElementById('rf-company').value.trim().toUpperCase();
    room.rate = document.getElementById('rf-rate').value !== '' ? Number(document.getElementById('rf-rate').value) : '';

    if (newStatus === 'DISPONIBLE') {
      room.guestName = '';
      room.entryType = '';
      room.pax = '';
      room.documentId = '';
      room.nationality = '';
      room.checkInDate = '';
      room.checkOutDate = '';
      room.nights = '';
      room.checkInTime = '';
      room.checkOutTime = '';
      room.plan = '';
      room.company = '';
      room.rate = '';
    }

    if (newStatus !== 'OCUPADA') room.consumos = [];

    const shouldLog = document.getElementById('rf-log-reception').checked;
    if (newStatus === 'OCUPADA' && shouldLog && (prevStatus !== 'OCUPADA' || guestName)) {
      const log = ensureDayReceptionLog(db, db.settings.activeDate);
      const alreadyExists = log.ingresos.some(
        (x) => x.room === room.number && x.guestName === (room.guestName || 'HUÉSPED')
      );
      if (!alreadyExists) {
        log.ingresos.push({
          id: uid('ing'),
          room: room.number,
          guestName: room.guestName || 'HUÉSPED',
          pax: Number(room.pax) || 1,
          nationality: room.nationality || 'PERUANO',
          company: room.company || '',
          rate: Number(room.rate) || 0,
          time: room.checkInTime || getCurrentTime12h(),
          shift: db.settings.activeShift
        });
      }
    }

    document.getElementById('room-modal').hidden = true;
    await persistAndRender(`Habitación ${room.number} actualizada (${room.status})`);
  });

  document.getElementById('room-change-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const { db, persistAndRender } = ctx;
    const fromNum = document.getElementById('rc-from-room').value;
    const toNum = document.getElementById('rc-to-room').value;
    const oldStatus = document.getElementById('rc-old-status').value;
    const reason = document.getElementById('rc-reason').value.trim();

    const fromRoom = db.rooms.find((r) => r.number === fromNum);
    const toRoom = db.rooms.find((r) => r.number === toNum);
    if (!fromRoom || !toRoom) return;

    // Copiar datos de estadía a la nueva habitación
    toRoom.status = 'OCUPADA';
    toRoom.entryType = fromRoom.entryType;
    toRoom.pax = fromRoom.pax;
    toRoom.guestName = fromRoom.guestName;
    toRoom.nationality = fromRoom.nationality;
    toRoom.documentId = fromRoom.documentId;
    toRoom.checkInDate = fromRoom.checkInDate;
    toRoom.checkOutDate = fromRoom.checkOutDate;
    toRoom.checkInTime = fromRoom.checkInTime;
    toRoom.checkOutTime = fromRoom.checkOutTime;
    toRoom.nights = fromRoom.nights;
    toRoom.company = fromRoom.company;
    toRoom.plan = fromRoom.plan;
    toRoom.rate = fromRoom.rate;
    toRoom.consumos = fromRoom.consumos || [];
    fromRoom.consumos = [];

    // Limpiar habitación origen
    fromRoom.status = oldStatus;
    fromRoom.entryType = '';
    fromRoom.pax = '';
    fromRoom.guestName = oldStatus === 'BLOQUEADO' ? `BLOQUEADO (${reason.toUpperCase()})` : '';
    fromRoom.nationality = '';
    fromRoom.documentId = '';
    fromRoom.checkInDate = '';
    fromRoom.checkOutDate = '';
    fromRoom.checkInTime = '';
    fromRoom.checkOutTime = '';
    fromRoom.nights = '';
    fromRoom.company = '';
    fromRoom.plan = '';
    fromRoom.rate = '';

    // Registrar en CAMBIOS del Reporte de Recepción
    const log = ensureDayReceptionLog(db, db.settings.activeDate);
    log.cambios.push({
      id: uid('cam'),
      room: `${fromNum} → ${toNum}`,
      reason: `${reason} (${toRoom.guestName || 'Huésped'})`,
      time: getCurrentTime12h(),
      shift: db.settings.activeShift
    });

    document.getElementById('room-change-modal').hidden = true;
    await persistAndRender(`Cambio realizado: Hab. ${fromNum} → Hab. ${toNum} (Registrado en Recepción)`);
  });
}
