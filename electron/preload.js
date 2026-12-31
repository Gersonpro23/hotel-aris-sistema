const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('hotelDesktop', {
  isElectron: true,
  getAppInfo: () => ipcRenderer.invoke('app:get-info'),
  loadDb: () => ipcRenderer.invoke('db:load'),
  saveDb: (data) => ipcRenderer.invoke('db:save', data),
  createBackup: (label) => ipcRenderer.invoke('db:backup', label),
  listBackups: () => ipcRenderer.invoke('db:list-backups'),
  restoreBackup: (filename) => ipcRenderer.invoke('db:restore-backup', filename),
  resetClean: () => ipcRenderer.invoke('db:reset-clean'),
  resetDemo: () => ipcRenderer.invoke('db:reset-demo'),
  exportFile: () => ipcRenderer.invoke('db:export-dialog'),
  importFile: () => ipcRenderer.invoke('db:import-dialog'),

  // Sistema de Actualizaciones en Vivo
  checkForUpdates: (options) => ipcRenderer.invoke('updater:check', options),
  startUpdateDownload: () => ipcRenderer.invoke('updater:download'),
  installDownloadedUpdate: () => ipcRenderer.invoke('updater:install'),
  openExternalRelease: (url) => ipcRenderer.invoke('updater:open-url', url),
  onUpdaterEvent: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('updater:event', handler);
    return () => ipcRenderer.removeListener('updater:event', handler);
  }
});
