# Hotel Aris III — Sistema de Administración y Control Hotelero (Electron)

Aplicación de escritorio instalable para **Hotel Aris III (Hotel Aris E.I.R.LTDA.)** que reemplaza las 3 hojas operativas de Excel:

1. **Rooming List Diario (`101` al `604`)**: Las 30 habitaciones reales organizadas por sus 6 pisos (*Planta Baja, 2do, 3er, 4to, 5to y 6to Piso*), estados con código de color (*Disponible, Ocupada, Sucio, Reserva, Bloqueado/Uso interno*), vista Hoja Oficial y vista Mapa por Pisos.
2. **Reporte de Recepción Ari's III**: Secciones de **INGRESO**, **SALIDAS** y **CAMBIOS (con motivo)** sincronizadas automáticamente con las acciones del Rooming List y con soporte de registros manuales.
3. **Reporte de Bebidas Ari's Hotel (Turnos A, B y C)**: Control de inventario y ventas por turno con arrastre automático de `Stock de Cierre → Stock de Inicio` entre Turno A, Turno B, Turno C y el día siguiente, además de bitácora de consumos por habitación.
4. **Actualizaciones en Vivo ("Actualizar ahora / Hacerlo más tarde")**: Verificador integrado al abrir el programa mediante `electron-updater` (GitHub Releases) o URL de manifiesto JSON en vivo (`version.json`), con respaldo automático previo a cada actualización.

---

## 1. Ejecutar o Previsualizar Localmente

### En modo Escritorio (Electron):
```bash
npm install
npm start
```

### En modo Servidor Local (solo en la misma PC):
> Nota: la vista web guarda los datos en cada navegador; no se comparten entre PCs.

```bash
node server/server.js
```
Abre `http://localhost:4173`.

---

## 2. Generar el Instalador `.exe` para Windows

### Opción A — Desde Windows:
```bash
npm install
npm run dist:win
```
Esto generará `release/Hotel-Aris-III-Setup-1.0.0.exe` (instalador con acceso directo en Escritorio y Menú Inicio).

### Opción B — Automático en la Nube con GitHub Actions (y Actualizaciones en Vivo):
El proyecto ya incluye `.github/workflows/release-windows.yml`.

1. Sube esta carpeta a un repositorio de GitHub y pon tu usuario/repositorio en `package.json` (`build.publish.owner` y `build.publish.repo`) y en la pestaña **Actualizaciones y Respaldos** del programa.
2. Cada vez que hagas mantenimiento o agregues mejoras:
   - Sube el número de `"version"` en `package.json` (por ejemplo de `"1.0.0"` a `"1.1.0"`).
   - Publica el tag:
     ```bash
     git add .
     git commit -m "Mantenimiento v1.1.0"
     git tag v1.1.0
     git push origin main --tags
     ```
3. GitHub compilará automáticamente el nuevo `.exe` y `latest.yml`.
4. Cuando recepción abra **Hotel Aris III**, aparecerá automáticamente la ventana **"Nueva versión disponible (v1.1.0)"** con los botones **"Actualizar ahora"** y **"Hacerlo más tarde"** sin perder ningún dato local.
