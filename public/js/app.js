import { Backend } from './api.js';
import { showToast } from './utils.js';
import { renderRoomingView, openRoomModal, initRoomingForms } from './rooming.js';
import { renderReceptionView, openManualReceptionModal, initReceptionForm } from './recepcion.js';
import { renderBeveragesView, initBeverageToolbar, ensureDayBeverages } from './bebidas.js';
import { renderMaintenanceView } from './maintenance.js';
import { printActiveModuleSheet } from './printOfficial.js';

const ctx = {
  db: null,
  appInfo: { version: '1.0.0', isElectron: false },
  pendingUpdate: null,
  ui: {
    activeTab: 'rooming',
    roomingViewMode: 'table',
    statusFilter: 'ALL',
    floorFilter: 'ALL',
    searchQuery: '',
    recepcionShiftFilter: 'ALL'
  },
  replaceDb(newDb) {
    ctx.db = newDb;
  },
  async persistAndRender(toastMessage = '') {
    const pill = document.getElementById('save-status-pill');
    if (pill) pill.textContent = '● Guardando...';
    await Backend.saveDb(ctx.db);
    if (pill) pill.textContent = '● Guardado local';
    ctx.renderAll();
    if (toastMessage) showToast(toastMessage);
  },
  renderAll() {
    syncHeaderControls();
    renderRoomingView(ctx);
    renderReceptionView(ctx);
    renderBeveragesView(ctx);
    if (ctx.ui.activeTab === 'mantenimiento') {
      renderMaintenanceView(ctx);
    }
  },
  triggerUpdateCheck
};

function syncHeaderControls() {
  const { db, appInfo } = ctx;
  document.getElementById('app-version-chip').textContent = `v${appInfo.version || '1.0.0'}`;

  const dateInput = document.getElementById('active-date-input');
  if (dateInput.value !== db.settings.activeDate) {
    dateInput.value = db.settings.activeDate;
  }

  const activeShift = db.settings.activeShift || 'A';
  document.querySelectorAll('.shift-pill').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.shift === activeShift);
  });

  const recInput = document.getElementById('active-receptionist-input');
  const currentRec = db.settings.receptionists?.[activeShift] || '';
  if (document.activeElement !== recInput) {
    recInput.value = currentRec;
  }

  const staffList = document.getElementById('staff-datalist');
  const names = db.settings.staffList || ['SUELI RODRIGUEZ', 'LIA GUEDEZ', 'LUCIANO GUEDEZ'];
  staffList.innerHTML = names.map((n) => `<option value="${n}"></option>`).join('');
}

function switchTab(tabName) {
  ctx.ui.activeTab = tabName;
  document.querySelectorAll('.nav-tab').forEach((btn) => {
    const isAct = btn.dataset.tab === tabName;
    btn.classList.toggle('active', isAct);
    btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
  });

  const views = ['rooming', 'recepcion', 'bebidas', 'mantenimiento'];
  for (const v of views) {
    const el = document.getElementById(`view-${v}`);
    if (el) el.hidden = v !== tabName;
  }

  if (tabName === 'mantenimiento') {
    renderMaintenanceView(ctx);
  }
}

/* =========================================================
   FLUJO DE ACTUALIZACIÓN EN VIVO ("Actualizar ahora / Más tarde")
   ========================================================= */
function openLiveUpdateModal(updateInfo) {
  ctx.pendingUpdate = updateInfo;
  document.getElementById('upd-current-ver').textContent = `v${updateInfo.currentVersion || ctx.appInfo.version}`;
  document.getElementById('upd-latest-ver').textContent = `v${updateInfo.latestVersion}`;
  document.getElementById('upd-release-date').textContent = updateInfo.simulated
    ? `Vista previa de actualización en vivo (${updateInfo.releaseDate})`
    : `Publicada el ${updateInfo.releaseDate || 'hoy'} — Lista para instalar`;

  const notesUl = document.getElementById('upd-notes-list');
  const notes = Array.isArray(updateInfo.notes) && updateInfo.notes.length
    ? updateInfo.notes
    : ['Mejoras de mantenimiento y estabilidad del sistema.'];
  notesUl.innerHTML = notes.map((n) => `<li style="margin-bottom:4px;">${n}</li>`).join('');

  // Resetear barra de progreso
  document.getElementById('upd-progress-section').hidden = true;
  document.getElementById('upd-progress-bar').style.width = '0%';
  document.getElementById('upd-progress-pct').textContent = '0%';
  const btnNow = document.getElementById('btn-update-now');
  btnNow.disabled = false;
  btnNow.textContent = 'Actualizar ahora';

  document.getElementById('live-update-modal').hidden = false;
}

function snoozeLiveUpdate() {
  document.getElementById('live-update-modal').hidden = true;
  if (ctx.pendingUpdate) {
    const badgeBtn = document.getElementById('pending-update-btn');
    document.getElementById('pending-update-ver').textContent = `v${ctx.pendingUpdate.latestVersion}`;
    badgeBtn.hidden = false;
    showToast(`Actualización v${ctx.pendingUpdate.latestVersion} pospuesta. Puedes instalarla desde el aviso superior cuando desees.`);
  }
}

async function applyLiveUpdateNow() {
  const upd = ctx.pendingUpdate;
  if (!upd) return;

  const btnNow = document.getElementById('btn-update-now');
  const progressBox = document.getElementById('upd-progress-section');
  const progressBar = document.getElementById('upd-progress-bar');
  const progressPct = document.getElementById('upd-progress-pct');
  const progressLbl = document.getElementById('upd-progress-label');

  btnNow.disabled = true;
  progressBox.hidden = false;

  // Crear respaldo preventivo automático antes de actualizar
  progressLbl.textContent = 'Creando respaldo de seguridad local...';
  await Backend.createBackup(`pre-update-v${upd.latestVersion}`).catch(() => {});

  // Modo simulación interactiva para demostración en vivo
  if (upd.simulated) {
    progressLbl.textContent = `Descargando paquete Hotel Aris III v${upd.latestVersion}...`;
    let pct = 0;
    const timer = setInterval(() => {
      pct = Math.min(100, pct + 20);
      progressBar.style.width = `${pct}%`;
      progressPct.textContent = `${pct}%`;
      if (pct >= 100) {
        clearInterval(timer);
        progressLbl.textContent = '¡Actualización lista! (Demostración completada sin cerrar tu sesión)';
        btnNow.disabled = false;
        btnNow.textContent = 'Listo';
        btnNow.onclick = () => {
          document.getElementById('live-update-modal').hidden = true;
          document.getElementById('pending-update-btn').hidden = true;
          btnNow.onclick = applyLiveUpdateNow;
          showToast('Simulación de actualización en vivo verificada con éxito.');
        };
      }
    }, 260);
    return;
  }

  // Modo Electron empaquetado con electron-updater nativo
  if (upd.nativeInstaller && Backend.isElectron) {
    progressLbl.textContent = `Descargando actualización v${upd.latestVersion}...`;
    const res = await Backend.startUpdateDownload();
    if (res.ok) return; // Los eventos 'download-progress' y 'update-downloaded' completarán el flujo
  }

  // Si hay URL directa del instalador (.exe en GitHub Releases / servidor propio)
  if (upd.downloadUrl) {
    progressBar.style.width = '100%';
    progressPct.textContent = '100%';
    progressLbl.textContent = 'Abriendo instalador oficial de la nueva versión...';
    await Backend.openExternalRelease(upd.downloadUrl);
    setTimeout(() => {
      document.getElementById('live-update-modal').hidden = true;
    }, 1200);
    return;
  }

  showToast('Respaldo creado. Configura el repositorio GitHub o URL en Ajustes para descarga directa.');
  document.getElementById('live-update-modal').hidden = true;
}

async function triggerUpdateCheck(options = { manual: false, simulate: false }) {
  try {
    const res = await Backend.checkForUpdates({
      simulate: Boolean(options.simulate),
      updateConfig: ctx.db.settings?.updateConfig || {}
    });

    if (res && res.hasUpdate) {
      openLiveUpdateModal(res);
      return;
    }

    if (options.manual) {
      if (res?.source === 'error') {
        showToast(`No se pudo consultar el servidor de actualizaciones: ${res.error}`);
      } else if (res?.source === 'unconfigured') {
        showToast(`Estás en la última versión local (v${ctx.appInfo.version}). Configura tu usuario/repo de GitHub o URL JSON para publicar actualizaciones remotas.`);
      } else {
        showToast(`El sistema está actualizado (v${ctx.appInfo.version}).`);
      }
    }
  } catch (err) {
    if (options.manual) {
      showToast('No se pudo conectar con el servidor de actualizaciones.');
    }
  }
}

function bindGlobalEvents() {
  // Navegación de pestañas
  document.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Cambio de fecha operativa
  document.getElementById('active-date-input').addEventListener('change', async (e) => {
    if (!e.target.value) return;
    ctx.db.settings.activeDate = e.target.value;
    ensureDayBeverages(ctx.db, e.target.value);
    await ctx.persistAndRender(`Fecha operativa cambiada a ${e.target.value}`);
  });

  // Cambio de Turno A / B / C
  document.querySelectorAll('.shift-pill').forEach((btn) => {
    btn.addEventListener('click', async () => {
      ctx.db.settings.activeShift = btn.dataset.shift;
      await ctx.persistAndRender(`Turno activo: TURNO "${btn.dataset.shift}"`);
    });
  });

  // Cambio de recepcionista en barra superior
  document.getElementById('active-receptionist-input').addEventListener('change', async (e) => {
    const val = e.target.value.trim().toUpperCase();
    const sh = ctx.db.settings.activeShift || 'A';
    if (!ctx.db.settings.receptionists) ctx.db.settings.receptionists = {};
    ctx.db.settings.receptionists[sh] = val;

    if (val && Array.isArray(ctx.db.settings.staffList) && !ctx.db.settings.staffList.includes(val)) {
      ctx.db.settings.staffList.push(val);
    }

    const dayRep = ensureDayBeverages(ctx.db, ctx.db.settings.activeDate);
    if (dayRep[sh]) dayRep[sh].receptionist = val;

    await ctx.persistAndRender(`Recepcionista de Turno "${sh}": ${val}`);
  });

  // Filtros del Rooming List
  document.getElementById('room-search-input').addEventListener('input', (e) => {
    ctx.ui.searchQuery = e.target.value;
    renderRoomingView(ctx);
  });

  document.getElementById('room-floor-filter').addEventListener('change', (e) => {
    ctx.ui.floorFilter = e.target.value;
    renderRoomingView(ctx);
  });

  document.getElementById('view-mode-table').addEventListener('click', () => {
    ctx.ui.roomingViewMode = 'table';
    document.getElementById('view-mode-table').classList.add('active');
    document.getElementById('view-mode-cards').classList.remove('active');
    renderRoomingView(ctx);
  });

  document.getElementById('view-mode-cards').addEventListener('click', () => {
    ctx.ui.roomingViewMode = 'cards';
    document.getElementById('view-mode-cards').classList.add('active');
    document.getElementById('view-mode-table').classList.remove('active');
    renderRoomingView(ctx);
  });

  document.getElementById('btn-clean-all-dirty').addEventListener('click', async () => {
    const dirtyRooms = ctx.db.rooms.filter((r) => r.status === 'SUCIO');
    if (dirtyRooms.length === 0) {
      showToast('No hay habitaciones en estado SUCIO en este momento.');
      return;
    }
    for (const r of dirtyRooms) {
      r.status = 'DISPONIBLE';
      r.guestName = '';
      r.entryType = '';
      r.pax = '';
      r.nationality = '';
      r.documentId = '';
      r.checkInDate = '';
      r.checkOutDate = '';
      r.checkInTime = '';
      r.checkOutTime = '';
      r.nights = '';
      r.company = '';
      r.plan = '';
      r.rate = '';
    }
    await ctx.persistAndRender(`${dirtyRooms.length} habitaciones marcadas como DISPONIBLES (Limpias)`);
  });

  // Botón rápido de Check-In e Impresión Oficial
  document.getElementById('btn-quick-checkin').addEventListener('click', () => {
    const firstFree = ctx.db.rooms.find((r) => r.status === 'DISPONIBLE') || ctx.db.rooms[0];
    openRoomModal(ctx, firstFree.number, 'checkin');
  });

  document.getElementById('btn-print-active').addEventListener('click', () => {
    printActiveModuleSheet(ctx);
  });

  // Botones manuales del Reporte de Recepción
  document.getElementById('recepcion-shift-filter').addEventListener('change', (e) => {
    ctx.ui.recepcionShiftFilter = e.target.value;
    renderReceptionView(ctx);
  });
  document.getElementById('btn-add-ingreso-manual').addEventListener('click', () => openManualReceptionModal(ctx, 'ingresos'));
  document.getElementById('btn-add-salida-manual').addEventListener('click', () => openManualReceptionModal(ctx, 'salidas'));
  document.getElementById('btn-add-cambio-manual').addEventListener('click', () => openManualReceptionModal(ctx, 'cambios'));

  // Cerrar modales
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.getElementById(btn.dataset.closeModal).hidden = true;
    });
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-backdrop').forEach((m) => (m.hidden = true));
    }
  });

  // Eventos del Modal de Actualización en Vivo
  document.getElementById('btn-update-later').addEventListener('click', snoozeLiveUpdate);
  document.getElementById('btn-update-close-x').addEventListener('click', snoozeLiveUpdate);
  document.getElementById('btn-update-now').onclick = applyLiveUpdateNow;
  document.getElementById('pending-update-btn').addEventListener('click', () => {
    if (ctx.pendingUpdate) openLiveUpdateModal(ctx.pendingUpdate);
  });

  // Eventos push desde electron-updater nativo
  Backend.onUpdaterEvent((ev) => {
    if (!ev) return;
    if (ev.type === 'update-available') {
      openLiveUpdateModal(ev);
    } else if (ev.type === 'download-progress') {
      const box = document.getElementById('upd-progress-section');
      box.hidden = false;
      document.getElementById('upd-progress-bar').style.width = `${ev.percent}%`;
      document.getElementById('upd-progress-pct').textContent = `${ev.percent}%`;
    } else if (ev.type === 'update-downloaded') {
      document.getElementById('upd-progress-label').textContent = 'Descarga completada. Reiniciando para actualizar...';
      document.getElementById('upd-progress-bar').style.width = '100%';
      document.getElementById('upd-progress-pct').textContent = '100%';
      setTimeout(() => Backend.installDownloadedUpdate(), 900);
    }
  });
}

async function bootstrap() {
  ctx.appInfo = await Backend.getAppInfo().catch(() => ({ version: '1.0.0', isElectron: false }));
  ctx.db = await Backend.loadDb();

  initRoomingForms(ctx);
  initReceptionForm(ctx);
  initBeverageToolbar(ctx);
  bindGlobalEvents();
  ctx.renderAll();

  // Verificación automática en vivo al iniciar el programa (sin bloquear la entrada)
  if (ctx.db.settings?.updateConfig?.checkOnStartup !== false) {
    setTimeout(() => {
      triggerUpdateCheck({ manual: false, simulate: false });
    }, 1200);
  }
}

bootstrap();
