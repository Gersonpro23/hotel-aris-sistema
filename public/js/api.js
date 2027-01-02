import { createCleanDatabase, createSeedDatabase } from './seedData.js';

/**
 * Puente de persistencia y actualizaciones:
 * - En aplicación instalada Electron (.exe): usa IPC nativo sobre archivos en disco (%APPDATA%/Hotel Aris III).
 * - En vista previa web: usa persistencia local instantánea (localStorage) sin depender de endpoints bloqueados.
 */

const isElectron = Boolean(window.hotelDesktop && window.hotelDesktop.isElectron);
const LS_DB_KEY = 'hotel_aris_iii_db_v2';
const LS_BACKUPS_KEY = 'hotel_aris_iii_backups_v1';

function readLocalBackups() {
  try {
    return JSON.parse(localStorage.getItem(LS_BACKUPS_KEY) || '[]');
  } catch (_) {
    return [];
  }
}

function writeLocalBackups(list) {
  try {
    localStorage.setItem(LS_BACKUPS_KEY, JSON.stringify(list.slice(0, 15)));
  } catch (_) {}
}

function parseSemver(ver) {
  const clean = String(ver || '0.0.0').trim().replace(/^v/i, '').split('-')[0];
  const parts = clean.split('.').map((n) => parseInt(n, 10) || 0);
  return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
}

function isNewerVersion(candidate, current) {
  const [cMaj, cMin, cPat] = parseSemver(candidate);
  const [oMaj, oMin, oPat] = parseSemver(current);
  if (cMaj !== oMaj) return cMaj > oMaj;
  if (cMin !== oMin) return cMin > oMin;
  return cPat > oPat;
}

export const Backend = {
  isElectron,

  async getAppInfo() {
    if (isElectron) return window.hotelDesktop.getAppInfo();
    return {
      version: '1.1.0',
      platform: 'win32-preview',
      isPackaged: false,
      isElectron: false,
      dbPath: 'Almacenamiento Local Persistente (Vista Previa) / %APPDATA%\\Hotel Aris III en Windows .exe'
    };
  },

  async loadDb() {
    if (isElectron) return window.hotelDesktop.loadDb();
    try {
      const cached = localStorage.getItem(LS_DB_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && Array.isArray(parsed.rooms)) return parsed;
      }
    } catch (_) {}
    const initial = createCleanDatabase();
    try {
      localStorage.setItem(LS_DB_KEY, JSON.stringify(initial));
    } catch (_) {}
    return initial;
  },

  async saveDb(db) {
    const payload = {
      ...db,
      meta: { ...(db.meta || {}), updatedAt: new Date().toISOString() }
    };
    if (isElectron) return window.hotelDesktop.saveDb(payload);
    try {
      localStorage.setItem(LS_DB_KEY, JSON.stringify(payload));
    } catch (_) {}
    return payload;
  },

  async createBackup(label = 'manual') {
    if (isElectron) return window.hotelDesktop.createBackup(label);
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const safeLabel = String(label).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 20);
    const filename = `respaldo-${safeLabel}-${stamp}.json`;
    const currentDb = await this.loadDb();
    const list = readLocalBackups();
    list.unshift({
      filename,
      createdAt: new Date().toISOString(),
      snapshot: currentDb
    });
    writeLocalBackups(list);
    return { filename, createdAt: new Date().toISOString() };
  },

  async listBackups() {
    if (isElectron) return window.hotelDesktop.listBackups();
    return readLocalBackups().map(({ filename, createdAt }) => ({ filename, createdAt }));
  },

  async restoreBackup(filename) {
    if (isElectron) return window.hotelDesktop.restoreBackup(filename);
    const localMatch = readLocalBackups().find((b) => b.filename === filename);
    if (!localMatch || !localMatch.snapshot) {
      throw new Error('Respaldo no encontrado');
    }
    await this.saveDb(localMatch.snapshot);
    return localMatch.snapshot;
  },

  async resetClean() {
    if (isElectron) return window.hotelDesktop.resetClean();
    await this.createBackup('antes-limpiar');
    const current = await this.loadDb();
    const cleanDb = createCleanDatabase();
    cleanDb.products = current.products || cleanDb.products;
    cleanDb.settings = { ...cleanDb.settings, ...(current.settings || {}) };
    await this.saveDb(cleanDb);
    return cleanDb;
  },

  async resetDemo() {
    if (isElectron) return window.hotelDesktop.resetDemo();
    await this.createBackup('antes-demo');
    const demoDb = createSeedDatabase();
    await this.saveDb(demoDb);
    return demoDb;
  },

  async checkForUpdates(options = {}) {
    if (isElectron) return window.hotelDesktop.checkForUpdates(options);

    const currentVersion = '1.1.0';
    if (options.simulate) {
      return {
        source: 'simulation',
        currentVersion,
        latestVersion: '1.2.0',
        hasUpdate: true,
        releaseDate: new Date().toISOString().slice(0, 10),
        notes: [
          'Nuevo resumen automático en cierre de turno de bebidas (A, B y C)',
          'Optimización de impresión directa en formato oficial Hotel Aris III',
          'Respaldo automático diario reforzado al cambiar de turno'
        ],
        nativeInstaller: false,
        simulated: true
      };
    }

    const cfg = options.updateConfig || {};
    if (cfg.manifestUrl) {
      const res = await fetch(cfg.manifestUrl, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const latest = String(data.version || '').replace(/^v/i, '');
      return {
        source: 'manifest',
        currentVersion,
        latestVersion: latest,
        hasUpdate: isNewerVersion(latest, currentVersion),
        releaseDate: data.releaseDate || new Date().toISOString().slice(0, 10),
        notes: Array.isArray(data.notes) ? data.notes : [String(data.notes || 'Mantenimiento en vivo')],
        downloadUrl: data.downloadUrl || ''
      };
    }

    return {
      source: 'unconfigured',
      currentVersion,
      latestVersion: currentVersion,
      hasUpdate: false
    };
  },

  async startUpdateDownload() {
    if (isElectron) return window.hotelDesktop.startUpdateDownload();
    return { ok: false, mode: 'browser' };
  },

  async installDownloadedUpdate() {
    if (isElectron) return window.hotelDesktop.installDownloadedUpdate();
    return { ok: false };
  },

  async openExternalRelease(url) {
    if (isElectron) return window.hotelDesktop.openExternalRelease(url);
    window.open(url, '_blank', 'noopener');
    return { ok: true };
  },

  onUpdaterEvent(cb) {
    if (isElectron && window.hotelDesktop.onUpdaterEvent) {
      return window.hotelDesktop.onUpdaterEvent(cb);
    }
    return () => {};
  }
};
