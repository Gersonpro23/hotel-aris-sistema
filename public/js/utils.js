export function esc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function formatDateDMY(isoDate) {
  if (!isoDate) return '';
  const parts = String(isoDate).split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatMoney(amount) {
  if (amount === '' || amount === null || amount === undefined) return '';
  const num = Number(amount);
  if (Number.isNaN(num) || num === 0) return '';
  return `S/ ${num.toFixed(2)}`;
}

export function formatMoneyAlways(amount) {
  const num = Number(amount) || 0;
  return `S/ ${num.toFixed(2)}`;
}

export function getCurrentTime12h() {
  const now = new Date();
  let h = now.getHours();
  const m = String(now.getMinutes()).padStart(2, '0');
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${m}${ampm}`;
}

export function addDaysISO(isoDate, days = 1) {
  const [y, m, d] = String(isoDate).split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + days));
  return dt.toISOString().slice(0, 10);
}

export function calcNights(inDate, outDate) {
  if (!inDate || !outDate) return '';
  const t1 = Date.parse(inDate);
  const t2 = Date.parse(outDate);
  if (Number.isNaN(t1) || Number.isNaN(t2)) return '';
  const diff = Math.round((t2 - t1) / 86400000);
  return diff > 0 ? diff : 1;
}

export function uid(prefix = 'id') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function showToast(message) {
  const wrap = document.getElementById('toast-container');
  if (!wrap) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  wrap.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.25s ease';
    setTimeout(() => el.remove(), 260);
  }, 3200);
}

export function localISODate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function askConfirm(message, okLabel = 'Sí, continuar') {
  return new Promise((resolve) => {
    const dlg = document.createElement('dialog');
    dlg.style.cssText = 'border:0; border-radius:10px; padding:20px; max-width:420px;';
    dlg.innerHTML = `<form method="dialog">
      <p style="margin:0 0 16px;">${esc(message)}</p>
      <div style="display:flex; gap:8px; justify-content:flex-end;">
        <button class="btn btn-sm" value="no" autofocus>Cancelar</button>
        <button class="btn btn-sm btn-primary" value="si">${esc(okLabel)}</button>
      </div></form>`;
    dlg.addEventListener('close', () => { dlg.remove(); resolve(dlg.returnValue === 'si'); });
    document.body.appendChild(dlg);
    dlg.showModal();
  });
}

// La jornada va de 7:00 AM a 7:00 AM: el Turno C (11 PM - 7 AM) pertenece al día en que empieza
export function jornadaISO(now = new Date()) {
  return localISODate(new Date(now.getTime() - 7 * 60 * 60 * 1000));
}
