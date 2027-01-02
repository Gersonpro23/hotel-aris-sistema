import { esc, formatDateDMY, addDaysISO, uid, showToast, askConfirm, localISODate } from './utils.js';
import { openRoomModal } from './rooming.js';

// Una reserva ocupa desde la llegada hasta la salida (sin salida = 1 noche)
const endDate = (r) => r.toDate || addDaysISO(r.fromDate, 1);
const sorted = (db) => [...(db.reservations || [])].sort((a, b) => a.fromDate.localeCompare(b.fromDate));

export function findReservation(db, roomNumber, from, to, ignoreId) {
  return sorted(db).find(
    (r) => r.id !== ignoreId && r.roomNumber === roomNumber && from < endDate(r) && r.fromDate < to
  );
}

export function nextReservation(db, roomNumber) {
  const today = localISODate();
  return sorted(db).find((r) => r.roomNumber === roomNumber && endDate(r) > today);
}

const $ = (id) => document.getElementById(id);
let editingId = '';

function resetForm() {
  editingId = '';
  $('res-form').reset();
  $('res-submit').textContent = 'Guardar reserva';
}

export function startReservation(ctx, roomNumber) {
  document.querySelector('.nav-tab[data-tab=reservas]').click();
  resetForm();
  $('res-room').value = roomNumber;
  $('res-name').focus();
}

async function checkInReservation(ctx, id) {
  const res = ctx.db.reservations.find((r) => r.id === id);
  const room = ctx.db.rooms.find((r) => r.number === res?.roomNumber);
  if (!room) return;
  if (room.status === 'OCUPADA' || room.status === 'BLOQUEADO') {
    showToast(`La Hab. ${room.number} está ${room.status}. Edita la reserva y elige otra.`);
    return;
  }
  openRoomModal(ctx, room.number, 'checkin');
  $('room-modal').dataset.reservationId = res.id;
  $('rf-guest-name').value = res.guestName;
  $('rf-document').value = res.documentId || '';
  $('rf-out-date').value = res.toDate && res.toDate > localISODate() ? res.toDate : '';
}

async function cancelReservation(ctx, id) {
  const res = ctx.db.reservations.find((r) => r.id === id);
  if (!res || !(await askConfirm(`¿Cancelar la reserva de ${res.guestName} (Hab. ${res.roomNumber})?`))) return;
  ctx.db.reservations = ctx.db.reservations.filter((r) => r.id !== id);
  if (editingId === id) resetForm();
  await ctx.persistAndRender('Reserva cancelada');
}

export function bindReservationButtons(ctx, root) {
  root.querySelectorAll('[data-res-in]').forEach((b) => b.addEventListener('click', () => checkInReservation(ctx, b.dataset.resIn)));
  root.querySelectorAll('[data-res-del]').forEach((b) => b.addEventListener('click', () => cancelReservation(ctx, b.dataset.resDel)));
}

export function renderReservationsView(ctx) {
  const { db } = ctx;
  const select = $('res-room');
  if (!select.options.length) {
    select.innerHTML = db.rooms.map((r) => `<option value="${esc(r.number)}">Hab. ${esc(r.number)} — ${esc(r.type)}</option>`).join('');
  }
  const today = localISODate();
  $('res-from').min = today;
  const rows = sorted(db)
    .map((r) => `<tr>
      <td>${formatDateDMY(r.fromDate)}${r.fromDate < today ? ' <strong>(no llegó)</strong>' : ''}</td>
      <td>${r.toDate ? formatDateDMY(r.toDate) : '—'}</td>
      <td><strong>${esc(r.roomNumber)}</strong></td>
      <td>${esc(r.guestName)}<br><small>${esc([r.documentId, r.phone, r.notes].filter(Boolean).join(' • '))}</small></td>
      <td class="res-actions">
        ${r.fromDate <= today ? `<button type="button" class="btn btn-xs btn-primary" data-res-in="${esc(r.id)}">Registrar ingreso</button>` : ''}
        <button type="button" class="btn btn-xs" data-res-edit="${esc(r.id)}">Editar</button>
        <button type="button" class="btn btn-xs btn-danger-soft" data-res-del="${esc(r.id)}">Cancelar</button>
      </td></tr>`)
    .join('');
  const list = $('res-list');
  list.innerHTML = rows
    ? `<table class="res-table"><thead><tr><th>Llegada</th><th>Salida</th><th>Hab.</th><th>Huésped</th><th></th></tr></thead><tbody>${rows}</tbody></table>`
    : '<p class="res-empty">No hay reservas registradas.</p>';
  bindReservationButtons(ctx, list);
  list.querySelectorAll('[data-res-edit]').forEach((b) => {
    b.addEventListener('click', () => {
      const r = db.reservations.find((x) => x.id === b.dataset.resEdit);
      editingId = r.id;
      $('res-room').value = r.roomNumber;
      $('res-name').value = r.guestName;
      $('res-doc').value = r.documentId;
      $('res-phone').value = r.phone;
      $('res-from').value = r.fromDate;
      $('res-to').value = r.toDate;
      $('res-notes').value = r.notes;
      $('res-submit').textContent = 'Guardar cambios';
      $('res-name').focus();
    });
  });
}

export function initReservationForm(ctx) {
  $('res-clear').addEventListener('click', resetForm);
  $('res-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const { db } = ctx;
    const res = {
      id: editingId || uid('res'),
      roomNumber: $('res-room').value,
      guestName: $('res-name').value.trim().toUpperCase(),
      documentId: $('res-doc').value.trim(),
      phone: $('res-phone').value.trim(),
      fromDate: $('res-from').value,
      toDate: $('res-to').value,
      notes: $('res-notes').value.trim()
    };
    if (!res.guestName || !res.fromDate) return showToast('Escribe el nombre y la fecha de llegada.');
    if (!editingId && res.fromDate < localISODate()) return showToast('La fecha de llegada ya pasó.');
    if (res.toDate && res.toDate <= res.fromDate) return showToast('La salida debe ser después de la llegada.');
    const clash = findReservation(db, res.roomNumber, res.fromDate, endDate(res), res.id);
    if (clash) return showToast(`La Hab. ${res.roomNumber} ya está reservada por ${clash.guestName} el ${formatDateDMY(clash.fromDate)}.`);
    const room = db.rooms.find((r) => r.number === res.roomNumber);
    if (room.status === 'OCUPADA' && res.fromDate <= (room.checkOutDate || localISODate())) {
      if (!(await askConfirm(`La Hab. ${room.number} está ocupada y podría no estar libre ese día. ¿Reservar igual?`))) return;
    }
    db.reservations = (db.reservations || []).filter((r) => r.id !== res.id).concat(res);
    resetForm();
    await ctx.persistAndRender(`Reserva guardada: Hab. ${res.roomNumber} para el ${formatDateDMY(res.fromDate)}`);
  });
}
