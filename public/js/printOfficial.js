import { esc, formatDateDMY, formatMoney, formatMoneyAlways } from './utils.js';
import { ensureDayReceptionLog } from './rooming.js';
import { ensureDayBeverages, calcClosingStock } from './bebidas.js';

/**
 * Construye el HTML exacto de las hojas físicas de Hotel Aris III
 * dentro de #print-sheet-container y abre el diálogo de impresión.
 */
export function printActiveModuleSheet(ctx) {
  const { db, ui } = ctx;
  const printRoot = document.getElementById('print-sheet-container');
  const tab = ui.activeTab;

  if (tab === 'recepcion') {
    printRoot.innerHTML = buildReceptionPrintHtml(db, ui.recepcionDate || db.settings.activeDate);
  } else if (tab === 'bebidas') {
    printRoot.innerHTML = buildBeveragesPrintHtml(db);
  } else {
    printRoot.innerHTML = buildRoomingPrintHtml(db);
  }

  window.print();
}

function buildRoomingPrintHtml(db) {
  const shift = db.settings.activeShift || 'A';
  const rec = db.settings.receptionists?.[shift] || '';
  const dateFmt = formatDateDMY(db.settings.activeDate);

  const floors = new Map();
  for (const r of db.rooms) {
    if (!floors.has(r.floor)) floors.set(r.floor, []);
    floors.get(r.floor).push(r);
  }

  let rows = '';
  for (const [floorName, fRooms] of floors.entries()) {
    rows += `<tr class="print-floor-row"><td colspan="15">${esc(floorName)}</td></tr>`;
    for (const r of fRooms) {
      const cls =
        r.status === 'SUCIO'
          ? 'print-sucio'
          : r.status === 'RESERVA'
          ? 'print-reserva'
          : r.status === 'BLOQUEADO'
          ? 'print-bloqueado'
          : '';
      const label =
        r.status === 'OCUPADA'
          ? r.guestName
          : r.status === 'SUCIO'
          ? 'SUCIO'
          : r.status === 'RESERVA'
          ? r.guestName || 'RESERVA'
          : r.status === 'BLOQUEADO'
          ? r.guestName || 'BLOQUEADO'
          : '';

      rows += `
        <tr>
          <td style="text-align:center; font-weight:700;">${esc(r.number)}</td>
          <td>${esc(r.entryType)}</td>
          <td>${esc(r.type)}</td>
          <td style="text-align:center;">${esc(r.pax)}</td>
          <td class="${cls}" style="font-weight:700; text-align:center;">${esc(label)}</td>
          <td>${esc(r.nationality)}</td>
          <td>${esc(r.documentId)}</td>
          <td>${esc(formatDateDMY(r.checkInDate))}</td>
          <td>${esc(formatDateDMY(r.checkOutDate))}</td>
          <td>${esc(r.checkInTime)}</td>
          <td>${esc(r.checkOutTime)}</td>
          <td style="text-align:center;">${esc(r.nights)}</td>
          <td>${esc(r.company)}</td>
          <td style="text-align:center;">${esc(r.plan)}</td>
          <td style="text-align:right;">${esc(formatMoney(r.rate))}</td>
        </tr>
      `;
    }
  }

  return `
    <div style="display:flex; justify-content:space-between; align-items:flex-end; margin-bottom:6px;">
      <table class="official-meta-table" style="width:260px; margin-bottom:0;">
        <tr><td><strong>TURNO</strong></td><td style="text-align:center;">"${esc(shift)}"</td></tr>
        <tr><td><strong>NOMBRE</strong></td><td style="text-align:center;">${esc(rec)}</td></tr>
        <tr><td><strong>FECHA</strong></td><td style="text-align:center;">${esc(dateFmt)}</td></tr>
      </table>
      <div style="font-size:15px; font-weight:800; text-decoration:underline;">ROOMING LIST HOTEL ARIS III</div>
      <div style="font-size:10px;">${esc(db.meta?.legalName || 'Hotel Aris E.I.R.LTDA.')}</div>
    </div>
    <table class="official-grid-table">
      <thead>
        <tr>
          <th>HAB.</th>
          <th>INGRESO</th>
          <th>T. HABITACION</th>
          <th>N° PAX</th>
          <th>NOMBRE DEL HUESPED</th>
          <th>NACION</th>
          <th>DNI-PASS</th>
          <th>IN</th>
          <th>OUT</th>
          <th>HORA. I</th>
          <th>HORA. S</th>
          <th>N.NOCHES</th>
          <th>COMPAÑÍA/AGENCIA</th>
          <th>PLAN</th>
          <th>TARIFA</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;
}

function buildReceptionPrintHtml(db, date) {
  const log = ensureDayReceptionLog(db, date);
  const padRows = (arr, minLen = 5) => {
    const copy = [...arr];
    while (copy.length < minLen) copy.push(null);
    return copy;
  };

  const renderGuestRows = (list) =>
    padRows(list, 5)
      .map((r) =>
        r
          ? `<tr>
              <td style="text-align:center;">${esc(r.room)}</td>
              <td>${esc(r.guestName)}</td>
              <td style="text-align:center;">${esc(r.pax)}</td>
              <td style="text-align:center;">${esc(r.nationality)}</td>
              <td>${esc(r.company)}</td>
              <td style="text-align:right;">${formatMoneyAlways(r.rate)}</td>
            </tr>`
          : `<tr><td>&nbsp;</td><td></td><td></td><td></td><td></td><td></td></tr>`
      )
      .join('');

  const renderCambioRows = (list) =>
    padRows(list, 3)
      .map((r) =>
        r
          ? `<tr><td style="text-align:center; width:120px;">${esc(r.room)}</td><td>${esc(r.reason)}</td></tr>`
          : `<tr><td style="width:120px;">&nbsp;</td><td></td></tr>`
      )
      .join('');

  return `
    <div class="official-print-title">REPORTE DE RECEPCIÓN ARI'S III — ${esc(formatDateDMY(date))}</div>
    <table class="official-grid-table">
      <thead>
        <tr><th colspan="6">INGRESO</th></tr>
        <tr>
          <th style="width:70px;">HAB</th>
          <th>NOMBRE DE HUESPED</th>
          <th style="width:55px;">PAX</th>
          <th style="width:125px;">NACIONALIDAD</th>
          <th style="width:140px;">EMPRESA</th>
          <th style="width:95px;">TARIFA</th>
        </tr>
      </thead>
      <tbody>${renderGuestRows(log.ingresos || [])}</tbody>
    </table>

    <table class="official-grid-table">
      <thead>
        <tr><th colspan="6">SALIDAS</th></tr>
        <tr>
          <th style="width:70px;">HAB</th>
          <th>NOMBRE DE HUESPED</th>
          <th style="width:55px;">PAX</th>
          <th style="width:125px;">NACIONALIDAD</th>
          <th style="width:140px;">EMPRESA</th>
          <th style="width:95px;">TARIFA</th>
        </tr>
      </thead>
      <tbody>${renderGuestRows(log.salidas || [])}</tbody>
    </table>

    <table class="official-grid-table">
      <thead>
        <tr><th colspan="2">CAMBIOS</th></tr>
        <tr>
          <th style="width:120px;">HAB</th>
          <th>MOTIVO</th>
        </tr>
      </thead>
      <tbody>${renderCambioRows(log.cambios || [])}</tbody>
    </table>
  `;
}

function buildBeveragesPrintHtml(db) {
  const products = (db.products || []).filter((p) => p.active !== false);
  const dayRep = ensureDayBeverages(db, db.settings.activeDate);
  const dateFmt = formatDateDMY(db.settings.activeDate);

  const shiftsHtml = ['A', 'B', 'C']
    .map((sh) => {
      const sData = dayRep[sh];
      const rows = products
        .map((p) => {
          const it = sData.items[p.id];
          const sold = Number(it.sold) || 0;
          const price = Number(it.price) || 0;
          const closing = calcClosingStock(it);
          return `
            <tr>
              <td>${esc(p.name)}</td>
              <td style="text-align:center;">${Number(it.startStock) || 0}</td>
              <td style="text-align:right;">${formatMoneyAlways(price)}</td>
              <td style="text-align:center;">${sold || ''}</td>
              <td style="text-align:right;">${sold ? formatMoneyAlways(sold * price) : 'S/. -'}</td>
              <td style="text-align:center;">${Number(it.restock) || ''}</td>
              <td style="text-align:center; font-weight:700;">${closing}</td>
            </tr>
          `;
        })
        .join('');

      const notesRows = (sData.notes || [])
        .map(
          (n) =>
            `<tr><td colspan="7" style="text-align:center; font-weight:700; color:${n.highlight ? '#991B1B' : '#000'};">${esc(n.text)}</td></tr>`
        )
        .join('');

      return `
        <table class="official-grid-table" style="margin-bottom:12px;">
          <thead>
            <tr>
              <th>TURNO "${sh}"</th>
              <th colspan="3">${esc(sData.receptionist || '')}</th>
              <th>FECHA</th>
              <th colspan="2">${esc(dateFmt)}</th>
            </tr>
            <tr>
              <th>PRODUCTO</th>
              <th>STOCK DE INICIO</th>
              <th>PRECIO</th>
              <th>VENTA</th>
              <th>TOTAL</th>
              <th>INGRESO</th>
              <th>STOCK DE CIERRE</th>
            </tr>
          </thead>
          <tbody>
            ${rows}
            ${notesRows || '<tr><td colspan="7">&nbsp;</td></tr>'}
          </tbody>
        </table>
      `;
    })
    .join('');

  return `
    <div class="official-print-title">REPORTE DE BEBIDAS ARI'S HOTEL</div>
    ${shiftsHtml}
  `;
}
