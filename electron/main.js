const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { HotelStorage } = require('./storage');
const { checkRemoteRelease } = require('./updaterHelper');

let autoUpdater = null;
try {
  autoUpdater = require('electron-updater').autoUpdater;
} catch (_) {
  autoUpdater = null;
}

let mainWindow = null;
let storage = null;
let usingNativeAutoUpdater = false;

function sendUpdaterEvent(payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('updater:event', payload);
  }
}

function setupNativeAutoUpdater() {
  if (!autoUpdater || !app.isPackaged) return;

  // Nunca descarga ni reinicia a la fuerza: primero pregunta al usuario
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;

  autoUpdater.on('checking-for-update', () => {
    sendUpdaterEvent({ type: 'checking' });
  });

  autoUpdater.on('update-available', (info) => {
    usingNativeAutoUpdater = true;
    const rawNotes = Array.isArray(info.releaseNotes)
      ? info.releaseNotes.map((n) => n.note || String(n))
      : String(info.releaseNotes || 'Mantenimiento y mejoras del sistema.')
          .replace(/<[^>]+>/g, '')
          .split('\n')
          .filter(Boolean);

    sendUpdaterEvent({
      type: 'update-available',
      currentVersion: app.getVersion(),
      latestVersion: info.version,
      releaseDate: (info.releaseDate || '').slice(0, 10) || new Date().toISOString().slice(0, 10),
      notes: rawNotes.length ? rawNotes : ['Mejoras de rendimiento y control de recepción.'],
      nativeInstaller: true
    });
  });

  autoUpdater.on('update-not-available', () => {
    sendUpdaterEvent({
      type: 'up-to-date',
      currentVersion: app.getVersion()
    });
  });

  autoUpdater.on('download-progress', (progress) => {
    sendUpdaterEvent({
      type: 'download-progress',
      percent: Math.round(progress.percent || 0),
      transferred: progress.transferred,
      total: progress.total
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    sendUpdaterEvent({
      type: 'update-downloaded',
      latestVersion: info.version
    });
  });

  autoUpdater.on('error', (err) => {
    sendUpdaterEvent({
      type: 'error',
      message: err ? err.message : 'No se pudo conectar al servidor de actualizaciones'
    });
  });
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1420,
    height: 900,
    minWidth: 1060,
    minHeight: 680,
    title: 'Hotel Aris III — Sistema de Control Hotelero',
    backgroundColor: '#F4F3EF',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'public', 'index.html'));
}

function registerIpcHandlers() {
  ipcMain.handle('app:get-info', () => ({
    version: app.getVersion(),
    platform: process.platform,
    isPackaged: app.isPackaged,
    isElectron: true,
    dbPath: storage.dbFile,
    backupDir: storage.backupDir
  }));

  ipcMain.handle('db:load', () => storage.load());
  ipcMain.handle('db:save', (_e, data) => storage.save(data, { createDailyBackup: true }));
  ipcMain.handle('db:backup', (_e, label) => storage.createManualBackup(label || 'manual'));
  ipcMain.handle('db:list-backups', () => storage.listBackups());
  ipcMain.handle('db:restore-backup', (_e, filename) => storage.restoreBackup(filename));
  ipcMain.handle('db:reset-clean', () => storage.resetCleanKeepSettings());
  ipcMain.handle('db:reset-demo', () => storage.resetDemoSeed());

  ipcMain.handle('db:export-dialog', async () => {
    const current = storage.load();
    const day = new Date().toISOString().slice(0, 10);
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
      title: 'Exportar Respaldo Completo — Hotel Aris III',
      defaultPath: `Respaldo-Hotel-Aris-III-${day}.json`,
      filters: [{ name: 'Archivo de Respaldo JSON', extensions: ['json'] }]
    });
    if (canceled || !filePath) return { canceled: true };
    fs.writeFileSync(filePath, JSON.stringify(current, null, 2), 'utf8');
    return { canceled: false, filePath };
  });

  ipcMain.handle('db:import-dialog', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
      title: 'Restaurar Respaldo — Hotel Aris III',
      properties: ['openFile'],
      filters: [{ name: 'Archivo de Respaldo JSON', extensions: ['json'] }]
    });
    if (canceled || !filePaths || !filePaths[0]) return { canceled: true };
    const raw = fs.readFileSync(filePaths[0], 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed.rooms || !Array.isArray(parsed.rooms)) {
      throw new Error('El archivo seleccionado no es un respaldo válido de Hotel Aris III.');
    }
    storage.createManualBackup('antes-de-importar');
    const saved = storage.save(parsed);
    return { canceled: false, db: saved };
  });

  // Verificación de actualizaciones en vivo (Manifiesto JSON / GitHub Releases / electron-updater)
  ipcMain.handle('updater:check', async (_e, options = {}) => {
    const db = storage.load();
    const updateConfig = {
      ...(db.settings?.updateConfig || {}),
      ...(options.updateConfig || {})
    };

    if (options.simulate) {
      return {
        source: 'simulation',
        currentVersion: app.getVersion(),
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

    // 1. Si hay URL de manifiesto o repositorio configurado, consultamos primero vía HTTPS
    if (updateConfig.manifestUrl || (updateConfig.githubOwner && updateConfig.githubOwner !== 'hotel-aris')) {
      try {
        const res = await checkRemoteRelease(app.getVersion(), updateConfig);
        if (res.hasUpdate && app.isPackaged && autoUpdater && !updateConfig.manifestUrl) {
          // Dispara también autoUpdater nativo para habilitar descarga automática del .exe
          autoUpdater.checkForUpdates().catch(() => {});
        }
        return res;
      } catch (err) {
        if (!app.isPackaged || !autoUpdater) {
          return {
            source: 'error',
            currentVersion: app.getVersion(),
            hasUpdate: false,
            error: err.message
          };
        }
      }
    }

    // 2. En app instalada (.exe), usar electron-updater nativo
    if (app.isPackaged && autoUpdater) {
      try {
        const result = await autoUpdater.checkForUpdates();
        const remoteVer = result?.updateInfo?.version || app.getVersion();
        return {
          source: 'electron-updater',
          currentVersion: app.getVersion(),
          latestVersion: remoteVer,
          hasUpdate: remoteVer !== app.getVersion(),
          nativeInstaller: true
        };
      } catch (err) {
        return {
          source: 'error',
          currentVersion: app.getVersion(),
          hasUpdate: false,
          error: err.message
        };
      }
    }

    return {
      source: 'unconfigured',
      currentVersion: app.getVersion(),
      latestVersion: app.getVersion(),
      hasUpdate: false
    };
  });

  ipcMain.handle('updater:download', async () => {
    if (usingNativeAutoUpdater && autoUpdater && app.isPackaged) {
      await autoUpdater.downloadUpdate();
      return { ok: true, mode: 'native' };
    }
    return { ok: false, mode: 'external' };
  });

  ipcMain.handle('updater:install', () => {
    if (autoUpdater && app.isPackaged) {
      storage.createManualBackup('antes-de-actualizar');
      autoUpdater.quitAndInstall(false, true);
      return { ok: true };
    }
    return { ok: false };
  });

  ipcMain.handle('updater:open-url', (_e, targetUrl) => {
    if (targetUrl && /^https?:\/\//i.test(targetUrl)) {
      shell.openExternal(targetUrl);
      return { ok: true };
    }
    return { ok: false };
  });
}

app.whenReady().then(() => {
  const userDataDir = app.getPath('userData');
  storage = new HotelStorage(userDataDir);
  registerIpcHandlers();
  setupNativeAutoUpdater();
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
