const fs = require('node:fs');
const path = require('node:path');
const { createSeedDatabase, createCleanDatabase } = require('./seedData');

class HotelStorage {
  constructor(baseDir) {
    this.baseDir = baseDir;
    this.dbDir = path.join(baseDir, 'database');
    this.backupDir = path.join(baseDir, 'backups');
    this.dbFile = path.join(this.dbDir, 'hotel-aris-db.json');

    fs.mkdirSync(this.dbDir, { recursive: true });
    fs.mkdirSync(this.backupDir, { recursive: true });
  }

  load() {
    if (!fs.existsSync(this.dbFile)) {
      const initial = createCleanDatabase();
      this.save(initial, { createDailyBackup: true });
      return initial;
    }
    try {
      const raw = fs.readFileSync(this.dbFile, 'utf8');
      return JSON.parse(raw);
    } catch (err) {
      console.error('Error leyendo BD principal, intentando recuperar respaldo:', err);
      const backups = this.listBackups();
      if (backups.length > 0) {
        const latestBackup = path.join(this.backupDir, backups[0].filename);
        const recovered = JSON.parse(fs.readFileSync(latestBackup, 'utf8'));
        this.save(recovered);
        return recovered;
      }
      const fallback = createSeedDatabase();
      this.save(fallback);
      return fallback;
    }
  }

  save(data, options = {}) {
    const payload = {
      ...data,
      meta: {
        ...(data.meta || {}),
        updatedAt: new Date().toISOString()
      }
    };
    const serialized = JSON.stringify(payload, null, 2);
    const tmpFile = `${this.dbFile}.tmp`;
    fs.writeFileSync(tmpFile, serialized, 'utf8');
    fs.renameSync(tmpFile, this.dbFile);

    if (options.createDailyBackup) {
      const now = new Date();
      const dayStamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const dailyFile = path.join(this.backupDir, `auto-respaldo-${dayStamp}.json`);
      if (!fs.existsSync(dailyFile)) {
        fs.writeFileSync(dailyFile, serialized, 'utf8');
      }
    }
    return payload;
  }

  createManualBackup(label = 'manual') {
    const current = this.load();
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const safeLabel = String(label).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 24);
    const filename = `respaldo-${safeLabel}-${stamp}.json`;
    const fullPath = path.join(this.backupDir, filename);
    fs.writeFileSync(fullPath, JSON.stringify(current, null, 2), 'utf8');
    this.pruneOldBackups(35);
    return { filename, fullPath, createdAt: new Date().toISOString() };
  }

  listBackups() {
    if (!fs.existsSync(this.backupDir)) return [];
    return fs
      .readdirSync(this.backupDir)
      .filter((f) => f.endsWith('.json'))
      .map((filename) => {
        const stat = fs.statSync(path.join(this.backupDir, filename));
        return {
          filename,
          sizeBytes: stat.size,
          createdAt: stat.mtime.toISOString()
        };
      })
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  }

  restoreBackup(filename) {
    const safeName = path.basename(filename);
    const target = path.join(this.backupDir, safeName);
    if (!fs.existsSync(target)) {
      throw new Error('Archivo de respaldo no encontrado');
    }
    this.createManualBackup('antes-de-restaurar');
    const parsed = JSON.parse(fs.readFileSync(target, 'utf8'));
    return this.save(parsed);
  }

  resetCleanKeepSettings() {
    this.createManualBackup('antes-de-limpiar');
    const current = this.load();
    const clean = createCleanDatabase();
    clean.products = current.products || clean.products;
    clean.settings = {
      ...clean.settings,
      ...(current.settings || {})
    };
    const activeDate = clean.settings.activeDate;
    clean.receptionLogs = {
      [activeDate]: { ingresos: [], salidas: [], cambios: [] }
    };
    return this.save(clean);
  }

  resetDemoSeed() {
    this.createManualBackup('antes-de-demo');
    const seeded = createSeedDatabase();
    return this.save(seeded);
  }

  pruneOldBackups(maxCount = 35) {
    const all = this.listBackups();
    if (all.length <= maxCount) return;
    for (const old of all.slice(maxCount)) {
      try {
        fs.unlinkSync(path.join(this.backupDir, old.filename));
      } catch (_) {}
    }
  }
}

module.exports = { HotelStorage };
