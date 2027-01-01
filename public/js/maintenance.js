import { Backend } from './api.js';
import { esc, formatMoneyAlways, uid, showToast, askConfirm } from './utils.js';

export async function renderMaintenanceView(ctx) {
  const { db, appInfo } = ctx;
  const container = document.getElementById('maintenance-container');
  const updCfg = db.settings.updateConfig || {};
  const backups = await Backend.listBackups().catch(() => []);
  const products = db.products || [];

  container.innerHTML = `
    <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(440px, 1fr)); gap: 18px;">
      <!-- PANEL 1: ACTUALIZACIONES EN VIVO -->
      <div class="panel" style="margin-bottom:0;">
        <div class="panel-header">
          <div class="panel-title-group">
            <h2>Mantenimiento y Actualizaciones en Vivo</h2>
            <p>Al abrir el programa, verifica si publicaste mejoras y ofrece "Actualizar ahora" o "Hacerlo más tarde".</p>
          </div>
          <span class="status-pill st-DISPONIBLE mono">Versión actual: v${esc(appInfo.version || '1.0.0')}</span>
        </div>

        <div style="padding: 16px;">
          <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:16px;">
            <button type="button" class="btn btn-primary" id="btn-check-updates-now">
              🔄 Buscar Actualización Ahora
            </button>
            <button type="button" class="btn btn-dark" id="btn-simulate-live-update" title="Prueba cómo verá recepción el aviso cuando publiques una nueva versión">
              ✨ Probar Aviso "Nueva Versión Disponible"
            </button>
          </div>

          <form id="update-config-form">
            <label style="display:flex; align-items:center; gap:8px; margin-bottom:12px; font-weight:600; cursor:pointer;">
              <input type="checkbox" id="cfg-check-startup" ${updCfg.checkOnStartup !== false ? 'checked' : ''} />
              <span>Verificar actualizaciones automáticamente cada vez que se abre el programa</span>
            </label>

            <div class="form-grid" style="margin-bottom:12px;">
              <div class="form-field">
                <label for="cfg-gh-owner">Usuario / Organización GitHub</label>
                <input type="text" id="cfg-gh-owner" class="text-input mono" value="${esc(updCfg.githubOwner || '')}" placeholder="Ej: tu-usuario-github" />
              </div>
              <div class="form-field">
                <label for="cfg-gh-repo">Repositorio de Actualizaciones</label>
                <input type="text" id="cfg-gh-repo" class="text-input mono" value="${esc(updCfg.githubRepo || 'hotel-aris-sistema')}" placeholder="hotel-aris-sistema" />
              </div>
              <div class="form-field span-2">
                <label for="cfg-manifest-url">O URL directa de Manifiesto en Vivo (version.json opcional)</label>
                <input type="url" id="cfg-manifest-url" class="text-input mono" value="${esc(updCfg.manifestUrl || '')}" placeholder="https://tu-servidor.com/hotel-aris/version.json" />
              </div>
            </div>

            <div style="display:flex; align-items:center; justify-content:space-between; gap:10px;">
              <span style="font-size:12px; color:var(--ink-muted);">
                Conectado a <code>electron-updater</code> (GitHub Releases / URL JSON).
              </span>
              <button type="submit" class="btn btn-sm">Guardar Canal de Actualización</button>
            </div>
          </form>
        </div>
      </div>

      <!-- PANEL 2: BASE DE DATOS LOCAL Y RESPALDOS -->
      <div class="panel" style="margin-bottom:0;">
        <div class="panel-header">
          <div class="panel-title-group">
            <h2>Base de Datos Local y Respaldos</h2>
            <p>Guardado instantáneo en disco con copias de seguridad automáticas diarias.</p>
          </div>
        </div>

        <div style="padding: 16px;">
          <div style="font-size:12px; background:var(--bg-subtle); border:1px solid var(--border-subtle); padding:9px 12px; border-radius:6px; margin-bottom:14px;">
            <div><strong>Ubicación en PC:</strong> <span class="mono">${esc(appInfo.dbPath || 'Almacenamiento local')}</span></div>
            <div style="margin-top:3px; color:var(--ink-muted);">Modo: ${appInfo.isElectron ? 'Aplicación de Escritorio Instalada (Electron)' : 'Servidor Local / Vista Previa'}</div>
          </div>

          <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:14px;">
            <button type="button" class="btn btn-sm btn-primary" id="btn-create-backup">+ Crear Respaldo Ahora</button>
            <button type="button" class="btn btn-sm" id="btn-export-json">⬇ Descargar Respaldo (.json)</button>
            <label class="btn btn-sm" style="cursor:pointer;">
              ⬆ Importar Respaldo (.json)
              <input type="file" id="input-import-json" accept=".json" hidden />
            </label>
          </div>

          <div style="max-height: 155px; overflow-y: auto; border:1px solid var(--border-subtle); border-radius:6px; margin-bottom:14px;">
            <table class="aris-table">
              <thead>
                <tr>
                  <th>ARCHIVO DE RESPALDO EN PC</th>
                  <th style="text-align:right;">ACCIÓN</th>
                </tr>
              </thead>
              <tbody>
                ${
                  backups.length === 0
                    ? `<tr><td colspan="2" style="text-align:center; color:var(--ink-muted);">Aún no hay respaldos listados.</td></tr>`
                    : backups
                        .slice(0, 8)
                        .map(
                          (b) => `
                      <tr>
                        <td class="mono" style="font-size:11.5px;">${esc(b.filename)}</td>
                        <td style="text-align:right;">
                          <button type="button" class="btn btn-xs" data-restore-file="${esc(b.filename)}">Restaurar</button>
                        </td>
                      </tr>
                    `
                        )
                        .join('')
                }
              </tbody>
            </table>
          </div>

          <div style="display:flex; gap:8px; flex-wrap:wrap; padding-top:10px; border-top:1px solid var(--border-subtle);">
            <button type="button" class="btn btn-sm btn-danger-soft" id="btn-reset-clean">
              Iniciar Hotel en Limpio (30 hab. libres)
            </button>
            <button type="button" class="btn btn-sm" id="btn-reset-demo">
              Restaurar Datos Ejemplo de Fotos Excel
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- PANEL 3: CATÁLOGO DE BEBIDAS Y PRECIOS -->
    <div class="panel" style="margin-top: 18px;">
      <div class="panel-header">
        <div class="panel-title-group">
          <h2>Catálogo de Bebidas y Precios (Ari's Hotel)</h2>
          <p>Administra los productos que aparecen en el Reporte de Bebidas de los Turnos A, B y C.</p>
        </div>
      </div>
      <div style="padding: 16px;">
        <div class="table-scroll" style="margin-bottom:14px;">
          <table class="aris-table">
            <thead>
              <tr>
                <th>PRODUCTO</th>
                <th style="width:160px;">PRECIO UNITARIO (S/)</th>
                <th style="width:120px; text-align:right;">ESTADO</th>
              </tr>
            </thead>
            <tbody>
              ${products
                .map(
                  (p) => `
                <tr>
                  <td style="font-weight:700;">${esc(p.name)}</td>
                  <td>
                    <input
                      type="number"
                      step="0.50"
                      min="0"
                      class="bev-input"
                      style="width:95px;"
                      data-prod-price="${esc(p.id)}"
                      value="${Number(p.price).toFixed(2)}"
                    />
                  </td>
                  <td style="text-align:right;">
                    <button type="button" class="btn btn-xs ${p.active !== false ? '' : 'btn-success'}" data-toggle-prod="${esc(p.id)}">
                      ${p.active !== false ? 'Ocultar' : 'Activar'}
                    </button>
                  </td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>

        <form id="add-product-form" style="display:flex; gap:8px; flex-wrap:wrap; align-items:flex-end;">
          <div class="field-inline">
            <label for="new-prod-name">Nueva Bebida / Producto</label>
            <input type="text" id="new-prod-name" class="text-input" placeholder="Ej: GATORADE 500ML" required />
          </div>
          <div class="field-inline">
            <label for="new-prod-price">Precio (S/)</label>
            <input type="number" step="0.50" min="0.50" id="new-prod-price" class="text-input mono" value="5.00" style="width:110px;" required />
          </div>
          <button type="submit" class="btn btn-primary">+ Agregar al Catálogo</button>
        </form>
      </div>
    </div>
  `;

  // Eventos de actualizaciones en vivo
  document.getElementById('btn-check-updates-now').addEventListener('click', () => {
    ctx.triggerUpdateCheck({ manual: true, simulate: false });
  });

  document.getElementById('btn-simulate-live-update').addEventListener('click', () => {
    ctx.triggerUpdateCheck({ manual: true, simulate: true });
  });

  document.getElementById('update-config-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    db.settings.updateConfig = {
      ...(db.settings.updateConfig || {}),
      checkOnStartup: document.getElementById('cfg-check-startup').checked,
      githubOwner: document.getElementById('cfg-gh-owner').value.trim(),
      githubRepo: document.getElementById('cfg-gh-repo').value.trim(),
      manifestUrl: document.getElementById('cfg-manifest-url').value.trim()
    };
    await ctx.persistAndRender('Configuración de actualizaciones en vivo guardada');
  });

  // Eventos de respaldos locales
  document.getElementById('btn-create-backup').addEventListener('click', async () => {
    await Backend.createBackup('recepcion');
    showToast('Copia de seguridad creada correctamente en disco');
    renderMaintenanceView(ctx);
  });

  document.getElementById('btn-export-json').addEventListener('click', async () => {
    if (Backend.isElectron && window.hotelDesktop.exportFile) {
      const res = await window.hotelDesktop.exportFile();
      if (!res.canceled) showToast(`Respaldo guardado en: ${res.filePath}`);
      return;
    }
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Respaldo-Hotel-Aris-III-${db.settings.activeDate}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Archivo de respaldo descargado');
  });

  document.getElementById('input-import-json').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed.rooms)) throw new Error('Formato inválido');
      await Backend.createBackup('antes-importar');
      ctx.replaceDb(parsed);
      await ctx.persistAndRender('Respaldo restaurado exitosamente');
    } catch (err) {
      showToast('No se pudo importar el archivo: verifica que sea un respaldo JSON válido.');
    }
  });

  container.querySelectorAll('[data-restore-file]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const fname = btn.dataset.restoreFile;
      if (!(await askConfirm(`¿Restaurar ${fname}? Se reemplazarán los datos actuales.`))) return;
      const restored = await Backend.restoreBackup(fname);
      ctx.replaceDb(restored);
      ctx.renderAll();
      showToast(`Base de datos restaurada desde ${fname}`);
    });
  });

  document.getElementById('btn-reset-clean').addEventListener('click', async () => {
    if (!(await askConfirm('¿Vaciar las habitaciones y los reportes? Antes se guardará un respaldo.'))) return;
    const cleanDb = await Backend.resetClean();
    ctx.replaceDb(cleanDb);
    ctx.renderAll();
    showToast('Hotel iniciado en limpio: las 30 habitaciones están disponibles (se guardó respaldo previo).');
  });

  document.getElementById('btn-reset-demo').addEventListener('click', async () => {
    if (!(await askConfirm('¿Reemplazar los datos reales por datos de ejemplo? Antes se guardará un respaldo.'))) return;
    const demoDb = await Backend.resetDemo();
    ctx.replaceDb(demoDb);
    ctx.renderAll();
    showToast('Datos de ejemplo de las hojas Excel restaurados.');
  });

  // Edición del catálogo de bebidas
  container.querySelectorAll('[data-prod-price]').forEach((inp) => {
    inp.addEventListener('change', async () => {
      const pid = inp.dataset.prodPrice;
      const price = Math.max(0, parseFloat(inp.value) || 0);
      const prod = db.products.find((x) => x.id === pid);
      if (prod) {
        prod.price = price;
        const dayRep = db.beverageReports?.[db.settings.activeDate];
        if (dayRep) {
          for (const s of ['A', 'B', 'C']) {
            if (dayRep[s]?.items?.[pid]) dayRep[s].items[pid].price = price;
          }
        }
        await ctx.persistAndRender(`Precio de ${prod.name} actualizado a ${formatMoneyAlways(price)}`);
      }
    });
  });

  container.querySelectorAll('[data-toggle-prod]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const pid = btn.dataset.toggleProd;
      const prod = db.products.find((x) => x.id === pid);
      if (prod) {
        prod.active = prod.active === false;
        await ctx.persistAndRender(`Estado de ${prod.name} actualizado`);
      }
    });
  });

  document.getElementById('add-product-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('new-prod-name').value.trim().toUpperCase();
    const price = Math.max(0.5, parseFloat(document.getElementById('new-prod-price').value) || 4);
    if (!name) return;
    db.products.push({
      id: uid('bev'),
      name,
      price,
      active: true
    });
    await ctx.persistAndRender(`Producto ${name} añadido al catálogo`);
  });
}
