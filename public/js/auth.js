import { esc, showToast } from './utils.js';

const SESSION_STORAGE_KEY = 'hotel_aris_iii_session_v1';

export const DEFAULT_USERS = [
  {
    username: 'admin',
    password: '1234',
    displayName: 'ADMINISTRACIÓN',
    role: 'Administrador General',
    defaultShift: 'A',
    initials: 'AD'
  },
  {
    username: 'sueli',
    password: '1234',
    displayName: 'SUELI RODRIGUEZ',
    role: 'Recepción • Turno A',
    defaultShift: 'A',
    initials: 'SR'
  },
  {
    username: 'lia',
    password: '1234',
    displayName: 'LIA GUEDEZ',
    role: 'Recepción • Turno B',
    defaultShift: 'B',
    initials: 'LG'
  },
  {
    username: 'luciano',
    password: '1234',
    displayName: 'LUCIANO GUEDEZ',
    role: 'Recepción • Turno C',
    defaultShift: 'C',
    initials: 'LU'
  }
];

let clockInterval = null;
let selectedLoginShift = '';

export function getUsersFromDb(db) {
  const custom = db?.settings?.users;
  if (Array.isArray(custom) && custom.length > 0) return custom;
  return DEFAULT_USERS;
}

export function getActiveSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (_) {
    return null;
  }
}

export function saveActiveSession(sessionObj) {
  try {
    sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(sessionObj));
  } catch (_) {}
}

export function clearActiveSession() {
  try {
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
  } catch (_) {}
}

function updateLiveLoginClock() {
  const clockEl = document.getElementById('login-live-clock');
  const dateEl = document.getElementById('login-live-date');
  if (!clockEl || !dateEl) return;

  const now = new Date();
  clockEl.textContent = now.toLocaleTimeString('es-PE', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });

  const formattedDate = now.toLocaleDateString('es-PE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
  dateEl.textContent = formattedDate.charAt(0).toUpperCase() + formattedDate.slice(1);
}

function setLoginShiftUI(shift) {
  selectedLoginShift = shift;
  document.querySelectorAll('[data-login-shift]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.loginShift === shift);
  });
}

export function renderSessionHeader(session) {
  if (!session) return;
  const av = document.getElementById('session-user-avatar');
  const nm = document.getElementById('session-user-name');
  const rl = document.getElementById('session-user-role');
  if (av) av.textContent = session.initials || session.displayName?.slice(0, 2) || 'US';
  if (nm) nm.textContent = session.displayName || session.username;
  if (rl) rl.textContent = session.role || 'Recepción';
}

export function showLoginScreen(ctx) {
  document.getElementById('app-shell').hidden = true;
  document.getElementById('login-screen').hidden = false;
  document.getElementById('login-error-msg').hidden = true;
  document.getElementById('login-password').value = '';

  setLoginShiftUI(''); // siempre hay que elegir el turno

  updateLiveLoginClock();
  if (clockInterval) clearInterval(clockInterval);
  clockInterval = setInterval(updateLiveLoginClock, 1000);

  setTimeout(() => document.getElementById('login-username')?.focus(), 60);
}

export function showAuthenticatedApp(ctx, session) {
  if (clockInterval) {
    clearInterval(clockInterval);
    clockInterval = null;
  }
  document.getElementById('login-screen').hidden = true;
  document.getElementById('app-shell').hidden = false;
  renderSessionHeader(session);
  ctx.renderAll();
}

function applySession(ctx, session) {
  const { settings } = ctx.db;
  settings.activeShift = session.shift;
  if (!settings.receptionists) settings.receptionists = {};
  settings.receptionists[session.shift] = session.displayName;
  const dayShift = ctx.db.beverageReports?.[settings.activeDate]?.[session.shift];
  if (dayShift) dayShift.receptionist = session.displayName;
  document.getElementById('app-shell').classList.toggle('is-admin', session.username === 'admin');
}

export function initAuthFlow(ctx, onAuthenticated) {
  const users = getUsersFromDb(ctx.db);
  const verChip = document.getElementById('login-version-chip');
  if (verChip) verChip.textContent = `v${ctx.appInfo?.version || '1.1.0'}`;

  // Renderizar chips de autocompletado provisional
  const quickGrid = document.getElementById('login-quick-users');
  if (quickGrid) {
    quickGrid.innerHTML = users
      .map(
        (u) => `
        <button
          type="button"
          class="quick-user-chip"
          data-quick-user="${esc(u.username)}"
          data-quick-shift="${esc(u.defaultShift || 'A')}"
        >
          <span class="qu-name">${esc(u.displayName)}</span>
          <span class="qu-meta">Usuario: ${esc(u.username)} • Turno "${esc(u.defaultShift || 'A')}"</span>
        </button>
      `
      )
      .join('');

    quickGrid.querySelectorAll('[data-quick-user]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const uname = chip.dataset.quickUser;
        const found = getUsersFromDb(ctx.db).find((x) => x.username === uname);
        if (!found) return;
        document.getElementById('login-username').value = found.username;
        document.getElementById('login-password').value = found.password;
        setLoginShiftUI(found.defaultShift || 'A');
        document.getElementById('login-error-msg').hidden = true;
      });
    });
  }

  // Selector de turno en login
  document.querySelectorAll('[data-login-shift]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setLoginShiftUI(btn.dataset.loginShift);
    });
  });

  // Mostrar / ocultar contraseña
  const passInput = document.getElementById('login-password');
  document.getElementById('btn-toggle-pass').addEventListener('click', () => {
    passInput.type = passInput.type === 'password' ? 'text' : 'password';
    passInput.focus();
  });

  // Envío del formulario de Login
  document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const rawUser = document.getElementById('login-username').value.trim().toLowerCase();
    const rawPass = document.getElementById('login-password').value;

    const matched = getUsersFromDb(ctx.db).find(
      (u) => String(u.username).toLowerCase() === rawUser && String(u.password) === rawPass
    );

    if (!matched || !selectedLoginShift) {
      const errEl = document.getElementById('login-error-msg');
      const card = document.getElementById('login-card-box');
      errEl.textContent = !matched ? 'Usuario o contraseña incorrectos.' : 'Elige tu turno para poder ingresar.';
      errEl.hidden = false;
      card.classList.remove('shake');
      void card.offsetWidth;
      card.classList.add('shake');
      passInput.select();
      return;
    }

    const session = {
      username: matched.username,
      displayName: matched.displayName,
      role: matched.role,
      initials: matched.initials,
      shift: selectedLoginShift,
      loggedAt: new Date().toISOString()
    };

    saveActiveSession(session);

    // Sincronizar turno seleccionado y recepcionista si es personal de turno
    applySession(ctx, session);

    await ctx.persistSilent();
    showAuthenticatedApp(ctx, session);
    showToast(`Bienvenido(a), ${matched.displayName} — Turno "${selectedLoginShift}" activo`);
    if (onAuthenticated) onAuthenticated(session);
  });

  // Botón Cerrar Sesión
  document.getElementById('btn-logout').addEventListener('click', () => {
    clearActiveSession();
    showLoginScreen(ctx);
    showToast('Sesión cerrada correctamente');
  });

  // Comprobar si ya hay sesión activa en la ventana actual
  const existing = getActiveSession();
  if (existing?.shift) {
    applySession(ctx, existing);
    showAuthenticatedApp(ctx, existing);
    if (onAuthenticated) onAuthenticated(existing);
  } else {
    showLoginScreen(ctx);
  }
}
