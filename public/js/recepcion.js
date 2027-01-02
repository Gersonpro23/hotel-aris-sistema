import { esc, formatDateDMY, formatMoneyAlways, getCurrentTime12h, uid, askConfirm, jornadaISO } from './utils.js';
import { ensureDayReceptionLog } from './rooming.js';

export function renderReceptionView(ctx) {
  const { db, ui } = ctx;
  const viewDate = ui.recepcionDate || jornadaISO();
  const log = db.receptionLogs?.[viewDate] || { ingresos: [], salidas: [], cambios: [] };
  document.getElementById('recepcion-date').value = viewDate;
  const shiftFilter = ui.recepcionShiftFilter || 'ALL';

  const filterByShift = (arr) =>
    shiftFilter === 'ALL' ? arr : arr.filter((item) => !item.shift || item.shift === shiftFilter);

  const ingresos = filterByShift(log.ingresos || []);
  const salidas = filterByShift(log.salidas || []);
  const cambios = filterByShift(log.cambios || []);

  const totalMovs = (log.ingresos?.length || 0) + (log.salidas?.length || 0) + (log.cambios?.length || 0);
  const badge = document.getElementById('badge-movimientos');
  if (badge) badge.textContent = String(totalMovs);

  const sub = document.getElementById('recepcion-subtitle-meta');
  if (sub) {
    sub.textContent = `Fecha: ${formatDateDMY(viewDate)} • ${ingresos.length} ingresos, ${salidas.length} salidas y ${cambios.length} cambios registrados.`;
  }

  const container = document.getElementById('reception-sections-container');
  const totalIngSoles = ingresos.reduce((acc, x) => acc + (Number(x.rate) || 0), 0);
  const totalSalSoles = salidas.reduce((acc, x) => acc + (Number(x.rate) || 0), 0);

  container.innerHTML = `
    <div class="reception-kpi-row">
      <div class="stat-tile" style="cursor:default;">
        <div class="stat-meta">
          <span class="stat-label"><span class="stat-dot" style="background:#147948"></span>Ingresos del Día</span>
          <span class="stat-sub">Tarifa ref.: ${formatMoneyAlways(totalIngSoles)}</span>
        </div>
        <span class="stat-value">${ingresos.length}</span>
      </div>
      <div class="stat-tile" style="cursor:default;">
        <div class="stat-meta">
          <span class="stat-label"><span class="stat-dot" style="background:#D97706"></span>Salidas / Check-Out</span>
          <span class="stat-sub">Tarifa ref.: ${formatMoneyAlways(totalSalSoles)}</span>
        </div>
        <span class="stat-value">${salidas.length}</span>
      </div>
      <div class="stat-tile" style="cursor:default;">
        <div class="stat-meta">
          <span class="stat-label"><span class="stat-dot" style="background:#1D4ED8"></span>Cambios de Habitación</span>
          <span class="stat-sub">Traslados con motivo</span>
        </div>
        <span class="stat-value">${cambios.length}</span>
      </div>
    </div>

    <!-- SECCIÓN 1: INGRESO -->
    <div class="panel" style="margin-bottom:0;">
      <div class="panel-header">
        <div style="display:flex; align-items:center; gap:10px;">
          <span class="section-badge-ingreso">INGRESO</span>
          <strong style="font-size:14px;">Ingresos de Huéspedes (${ingresos.length})</strong>
        </div>
        <span class="mono" style="font-size:12.5px; font-weight:700; color:var(--ink-secondary);">
          Total referencial: ${formatMoneyAlways(ingresos.reduce((acc, x) => acc + (Number(x.rate) || 0), 0))}
        </span>
      </div>
      <div class="table-scroll">
        <table class="aris-table">
          <thead>
            <tr>
              <th style="width:70px;">HAB</th>
              <th>NOMBRE DE HUÉSPED</th>
              <th style="width:65px; text-align:center;">PAX</th>
              <th style="width:140px;">NACIONALIDAD</th>
              <th style="width:180px;">EMPRESA</th>
              <th style="width:95px;">TURNO / HORA</th>
              <th style="width:110px; text-align:right;">TARIFA</th>
              <th style="width:70px; text-align:right;">ACCIÓN</th>
            </tr>
          </thead>
          <tbody>
            ${
              ingresos.length === 0
                ? `<tr><td colspan="8" style="text-align:center; padding:18px; color:var(--ink-muted);">Sin ingresos registrados en este filtro. Al hacer Check-In en Rooming Diario aparecerán aquí automáticamente.</td></tr>`
                : ingresos
                    .map(
                      (row) => `
                  <tr>
                    <td class="room-num-cell">${esc(row.room)}</td>
                    <td style="font-weight:700;">${esc(row.guestName)}${row.consumos ? `<div style="font-weight:500; font-size:11px;">Bebidas: ${esc(row.consumos)}</div>` : ''}${row.checkOutDate ? `<div style="font-weight:500; font-size:11px; color:var(--ink-muted);">Del ${formatDateDMY(row.checkInDate)} al ${formatDateDMY(row.checkOutDate)}${row.nights ? ` • ${row.nights} noche(s)` : ''}</div>` : ''}</td>
                    <td class="mono" style="text-align:center;">${esc(row.pax)}</td>
                    <td>${esc(row.nationality)}</td>
                    <td>${esc(row.company)}</td>
                    <td class="mono" style="font-size:11.5px; color:var(--ink-secondary);">T-${esc(row.shift || 'A')} ${esc(row.time || '')}</td>
                    <td class="mono" style="text-align:right; font-weight:700;">${formatMoneyAlways(row.rate)}</td>
                    <td style="text-align:right;">
                      <button type="button" class="btn btn-xs btn-danger-soft" data-del-rec="ingresos" data-id="${row.id}" title="Quitar fila">✕</button>
                    </td>
                  </tr>
                `
                    )
                    .join('')
            }
          </tbody>
        </table>
      </div>
    </div>

    <!-- SECCIÓN 2: SALIDAS -->
    <div class="panel" style="margin-bottom:0;">
      <div class="panel-header">
        <div style="display:flex; align-items:center; gap:10px;">
          <span class="section-badge-salida">SALIDAS</span>
          <strong style="font-size:14px;">Salidas / Check-Out del Día (${salidas.length})</strong>
        </div>
        <span class="mono" style="font-size:12.5px; font-weight:700; color:var(--ink-secondary);">
          Total referencial: ${formatMoneyAlways(salidas.reduce((acc, x) => acc + (Number(x.rate) || 0), 0))}
        </span>
      </div>
      <div class="table-scroll">
        <table class="aris-table">
          <thead>
            <tr>
              <th style="width:70px;">HAB</th>
              <th>NOMBRE DE HUÉSPED</th>
              <th style="width:65px; text-align:center;">PAX</th>
              <th style="width:140px;">NACIONALIDAD</th>
              <th style="width:180px;">EMPRESA</th>
              <th style="width:95px;">TURNO / HORA</th>
              <th style="width:110px; text-align:right;">TARIFA</th>
              <th style="width:70px; text-align:right;">ACCIÓN</th>
            </tr>
          </thead>
          <tbody>
            ${
              salidas.length === 0
                ? `<tr><td colspan="8" style="text-align:center; padding:18px; color:var(--ink-muted);">Sin salidas registradas aún. Al marcar "Salida" en una habitación ocupada aparecerá aquí automáticamente.</td></tr>`
                : salidas
                    .map(
                      (row) => `
                  <tr>
                    <td class="room-num-cell">${esc(row.room)}</td>
                    <td style="font-weight:700;">${esc(row.guestName)}${row.consumos ? `<div style="font-weight:500; font-size:11px;">Bebidas: ${esc(row.consumos)}</div>` : ''}${row.checkOutDate ? `<div style="font-weight:500; font-size:11px; color:var(--ink-muted);">Del ${formatDateDMY(row.checkInDate)} al ${formatDateDMY(row.checkOutDate)}${row.nights ? ` • ${row.nights} noche(s)` : ''}</div>` : ''}</td>
                    <td class="mono" style="text-align:center;">${esc(row.pax)}</td>
                    <td>${esc(row.nationality)}</td>
                    <td>${esc(row.company)}</td>
                    <td class="mono" style="font-size:11.5px; color:var(--ink-secondary);">T-${esc(row.shift || 'A')} ${esc(row.time || '')}</td>
                    <td class="mono" style="text-align:right; font-weight:700;">${formatMoneyAlways(row.rate)}</td>
                    <td style="text-align:right;">
                      <button type="button" class="btn btn-xs btn-danger-soft" data-del-rec="salidas" data-id="${row.id}" title="Quitar fila">✕</button>
                    </td>
                  </tr>
                `
                    )
                    .join('')
            }
          </tbody>
        </table>
      </div>
    </div>

    <!-- SECCIÓN 3: CAMBIOS -->
    <div class="panel" style="margin-bottom:0;">
      <div class="panel-header">
        <div style="display:flex; align-items:center; gap:10px;">
          <span class="section-badge-cambio">CAMBIOS</span>
          <strong style="font-size:14px;">Cambios de Habitación y Motivos (${cambios.length})</strong>
        </div>
      </div>
      <div class="table-scroll">
        <table class="aris-table">
          <thead>
            <tr>
              <th style="width:130px;">HAB</th>
              <th>MOTIVO</th>
              <th style="width:120px;">TURNO / HORA</th>
              <th style="width:70px; text-align:right;">ACCIÓN</th>
            </tr>
          </thead>
          <tbody>
            ${
              cambios.length === 0
                ? `<tr><td colspan="4" style="text-align:center; padding:18px; color:var(--ink-muted);">Sin cambios de habitación registrados hoy.</td></tr>`
                : cambios
                    .map(
                      (row) => `
                  <tr>
                    <td class="mono" style="font-weight:700; text-align:center;">${esc(row.room)}</td>
                    <td>${esc(row.reason)}</td>
                    <td class="mono" style="font-size:11.5px; color:var(--ink-secondary);">T-${esc(row.shift || 'A')} ${esc(row.time || '')}</td>
                    <td style="text-align:right;">
                      <button type="button" class="btn btn-xs btn-danger-soft" data-del-rec="cambios" data-id="${row.id}" title="Quitar fila">✕</button>
                    </td>
                  </tr>
                `
                    )
                    .join('')
            }
          </tbody>
        </table>
      </div>
    </div>
  `;

  container.querySelectorAll('[data-del-rec]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const section = btn.dataset.delRec;
      const targetId = btn.dataset.id;
      if (!(await askConfirm('¿Quitar esta fila del Reporte de Recepción?'))) return;
      log[section] = (log[section] || []).filter((x) => x.id !== targetId);
      await ctx.persistAndRender('Registro eliminado del Reporte de Recepción');
    });
  });
}

export function openManualReceptionModal(ctx, sectionType) {
  const modal = document.getElementById('reception-entry-modal');
  document.getElementById('re-section-type').value = sectionType;

  const isCambio = sectionType === 'cambios';
  document.getElementById('rec-entry-title').textContent =
    sectionType === 'ingresos'
      ? 'Agregar Ingreso al Reporte de Recepción'
      : sectionType === 'salidas'
      ? 'Agregar Salida al Reporte de Recepción'
      : 'Registrar Cambio de Habitación';

  // Ocultar campos de tarifa/huésped cuando es solo un cambio
  document.querySelectorAll('#re-standard-fields .form-field').forEach((el, idx) => {
    if (isCambio && idx > 0 && idx < 6) {
      el.hidden = true;
    } else {
      el.hidden = false;
    }
  });

  document.getElementById('re-reason-field').hidden = !isCambio;
  document.getElementById('re-room').value = '';
  document.getElementById('re-room').placeholder = isCambio ? 'Ej: 302 → 305' : 'Ej: 303';
  document.getElementById('re-guest').value = '';
  document.getElementById('re-pax').value = 1;
  document.getElementById('re-nat').value = 'PERUANO';
  document.getElementById('re-company').value = '';
  document.getElementById('re-rate').value = '';
  document.getElementById('re-reason').value = '';
  document.getElementById('re-shift').value = ctx.db.settings.activeShift || 'A';

  modal.hidden = false;
  setTimeout(() => document.getElementById('re-room')?.focus(), 40);
}

export function initReceptionForm(ctx) {
  document.getElementById('reception-entry-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const { db, persistAndRender } = ctx;
    const section = document.getElementById('re-section-type').value;
    const log = ensureDayReceptionLog(db, db.settings.activeDate);
    ctx.ui.recepcionDate = '';

    const room = document.getElementById('re-room').value.trim().toUpperCase();
    const shift = document.getElementById('re-shift').value;

    if (section === 'cambios') {
      log.cambios.push({
        id: uid('cam'),
        room,
        reason: document.getElementById('re-reason').value.trim() || 'Cambio autorizado en recepción',
        time: getCurrentTime12h(),
        shift
      });
    } else {
      log[section].push({
        id: uid(section.slice(0, 3)),
        room,
        guestName: document.getElementById('re-guest').value.trim().toUpperCase() || 'HUÉSPED',
        pax: Number(document.getElementById('re-pax').value) || 1,
        nationality: document.getElementById('re-nat').value.trim().toUpperCase() || 'PERUANO',
        company: document.getElementById('re-company').value.trim().toUpperCase(),
        rate: Number(document.getElementById('re-rate').value) || 0,
        time: getCurrentTime12h(),
        shift
      });
    }

    document.getElementById('reception-entry-modal').hidden = true;
    await persistAndRender('Movimiento agregado al Reporte de Recepción');
  });
}
