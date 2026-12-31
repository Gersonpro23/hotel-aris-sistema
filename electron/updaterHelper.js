const https = require('node:https');
const http = require('node:http');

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

function fetchJson(targetUrl, timeoutMs = 6000) {
  return new Promise((resolve, reject) => {
    const client = targetUrl.startsWith('https') ? https : http;
    const req = client.get(
      targetUrl,
      {
        headers: {
          'User-Agent': 'Hotel-Aris-III-Updater/1.0',
          Accept: 'application/json'
        },
        timeout: timeoutMs
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          return resolve(fetchJson(res.headers.location, timeoutMs));
        }
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`HTTP ${res.statusCode}`));
        }
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => {
          try {
            resolve(JSON.parse(body));
          } catch (e) {
            reject(e);
          }
        });
      }
    );
    req.on('timeout', () => {
      req.destroy(new Error('Tiempo de espera agotado consultando servidor de actualizaciones'));
    });
    req.on('error', reject);
  });
}

/**
 * Consulta una URL de manifiesto JSON en vivo o la API pública de GitHub Releases.
 * Formato soportado para manifestUrl propio:
 * {
 *   "version": "1.1.0",
 *   "releaseDate": "2027-01-10",
 *   "notes": ["Mejora en impresión de Rooming List", "Nuevo filtro de limpieza"],
 *   "downloadUrl": "https://.../Hotel-Aris-III-Setup-1.1.0.exe"
 * }
 */
async function checkRemoteRelease(currentVersion, updateConfig = {}) {
  const manifestUrl = String(updateConfig.manifestUrl || '').trim();
  if (manifestUrl) {
    const data = await fetchJson(manifestUrl);
    const remoteVer = String(data.version || '').replace(/^v/i, '');
    return {
      source: 'manifest',
      currentVersion,
      latestVersion: remoteVer,
      hasUpdate: isNewerVersion(remoteVer, currentVersion),
      releaseDate: data.releaseDate || new Date().toISOString().slice(0, 10),
      notes: Array.isArray(data.notes) ? data.notes : [String(data.notes || 'Mantenimiento y mejoras generales.')],
      downloadUrl: data.downloadUrl || ''
    };
  }

  const owner = String(updateConfig.githubOwner || '').trim();
  const repo = String(updateConfig.githubRepo || '').trim();
  if (owner && repo && owner !== 'hotel-aris') {
    const apiUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/releases/latest`;
    const rel = await fetchJson(apiUrl);
    const remoteVer = String(rel.tag_name || rel.name || '').replace(/^v/i, '');
    const exeAsset = Array.isArray(rel.assets)
      ? rel.assets.find((a) => String(a.name || '').endsWith('.exe'))
      : null;
    const notesLines = String(rel.body || 'Actualización de mantenimiento disponible.')
      .split('\n')
      .map((l) => l.replace(/^[-*#]\s*/, '').trim())
      .filter(Boolean);

    return {
      source: 'github',
      currentVersion,
      latestVersion: remoteVer,
      hasUpdate: isNewerVersion(remoteVer, currentVersion),
      releaseDate: (rel.published_at || '').slice(0, 10),
      notes: notesLines.length ? notesLines : ['Mejoras de estabilidad y mantenimiento en vivo.'],
      downloadUrl: exeAsset ? exeAsset.browser_download_url : (rel.html_url || '')
    };
  }

  return {
    source: 'unconfigured',
    currentVersion,
    latestVersion: currentVersion,
    hasUpdate: false
  };
}

module.exports = {
  parseSemver,
  isNewerVersion,
  checkRemoteRelease
};
