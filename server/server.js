const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { HotelStorage } = require('../electron/storage');
const { createCleanDatabase, createSeedDatabase } = require('../electron/seedData');
const { checkRemoteRelease } = require('../electron/updaterHelper');
const pkg = require('../package.json');

const PORT = Number(process.env.PORT) || 4173;
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const DATA_DIR = path.join(__dirname, '..', 'data');
const storage = new HotelStorage(DATA_DIR);

const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="14" fill="#16212E"/>
  <rect x="6" y="6" width="52" height="52" rx="10" fill="#B86828"/>
  <text x="32" y="41" text-anchor="middle" font-family="Arial, sans-serif" font-weight="800" font-size="26" fill="#FFFFFF">A3</text>
</svg>`;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/svg+xml'
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 15 * 1024 * 1024) {
        reject(new Error('Payload demasiado grande'));
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = parsedUrl.pathname;

  try {
    if (pathname === '/favicon.ico' || pathname === '/favicon.svg') {
      res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=86400' });
      return res.end(FAVICON_SVG);
    }

    if (pathname === '/api/info' && req.method === 'GET') {
      return sendJson(res, 200, {
        version: pkg.version,
        platform: process.platform,
        isPackaged: false,
        isElectron: false,
        dbPath: storage.dbFile,
        backupDir: storage.backupDir
      });
    }

    if (pathname === '/api/template/clean' && req.method === 'GET') {
      return sendJson(res, 200, createCleanDatabase());
    }

    if (pathname === '/api/template/demo' && req.method === 'GET') {
      return sendJson(res, 200, createSeedDatabase());
    }

    if (pathname === '/api/db' && req.method === 'GET') {
      return sendJson(res, 200, storage.load());
    }

    if (pathname === '/api/db' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const saved = storage.save(body, { createDailyBackup: true });
      return sendJson(res, 200, saved);
    }

    if (pathname === '/api/backups' && req.method === 'GET') {
      return sendJson(res, 200, storage.listBackups());
    }

    if (pathname === '/api/backups' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const created = storage.createManualBackup(body.label || 'manual');
      return sendJson(res, 200, created);
    }

    if (pathname === '/api/backups/restore' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const restored = storage.restoreBackup(body.filename);
      return sendJson(res, 200, restored);
    }

    if (pathname === '/api/reset-clean' && req.method === 'POST') {
      return sendJson(res, 200, storage.resetCleanKeepSettings());
    }

    if (pathname === '/api/reset-demo' && req.method === 'POST') {
      return sendJson(res, 200, storage.resetDemoSeed());
    }

    if (pathname === '/api/updater/check' && (req.method === 'GET' || req.method === 'POST')) {
      const body = req.method === 'POST' ? await readJsonBody(req) : {};
      const simulate = body.simulate || parsedUrl.searchParams.get('simulate') === '1';
      if (simulate) {
        return sendJson(res, 200, {
          source: 'simulation',
          currentVersion: pkg.version,
          latestVersion: '1.1.0',
          hasUpdate: true,
          releaseDate: new Date().toISOString().slice(0, 10),
          notes: [
            'Nuevo resumen automático en cierre de turno de bebidas (A, B y C)',
            'Optimización de impresión directa en formato oficial Hotel Aris III',
            'Respaldo automático diario reforzado al cambiar de turno'
          ],
          nativeInstaller: false,
          simulated: true
        });
      }
      const db = storage.load();
      const queryCfg = {
        manifestUrl: parsedUrl.searchParams.get('manifestUrl') || '',
        githubOwner: parsedUrl.searchParams.get('githubOwner') || '',
        githubRepo: parsedUrl.searchParams.get('githubRepo') || ''
      };
      const cfg = {
        ...(db.settings?.updateConfig || {}),
        ...Object.fromEntries(Object.entries(queryCfg).filter(([, v]) => Boolean(v))),
        ...(body.updateConfig || {})
      };
      try {
        const updateRes = await checkRemoteRelease(pkg.version, cfg);
        return sendJson(res, 200, updateRes);
      } catch (err) {
        return sendJson(res, 200, {
          source: 'error',
          currentVersion: pkg.version,
          hasUpdate: false,
          error: err.message
        });
      }
    }

    // Servir archivos estáticos desde public/
    let safeRel = pathname === '/' ? '/index.html' : pathname;
    safeRel = path.normalize(safeRel).replace(/^(\.\.[/\\])+/, '');
    const filePath = path.join(PUBLIC_DIR, safeRel);

    if (!filePath.startsWith(PUBLIC_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('No encontrado');
    }

    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache'
    });
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    console.error('Server error:', err);
    sendJson(res, 500, { error: err.message || 'Error interno del servidor' });
  }
});

// La API no pide contraseña: solo se expone a la red si se define HOST a propósito
server.listen(PORT, process.env.HOST || '127.0.0.1', () => {
  console.log(`Hotel Aris III — Servidor activo en http://localhost:${PORT}`);
});
