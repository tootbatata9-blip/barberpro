const { app, BrowserWindow, Menu, ipcMain, dialog, globalShortcut } = require('electron');
const path = require('path');
const fs = require('fs');
const db = require('./db');
const cashDrawer = require('./cashDrawer');

const isDev = !app.isPackaged;

function createWindow() {
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    backgroundColor: '#101216',
    icon: path.join(__dirname, '..', 'build', 'icon.ico'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  Menu.setApplicationMenu(null);

  // Ctrl/Cmd+Shift+I opens DevTools even in a packaged build, since the menu
  // bar (and its usual DevTools entry) is hidden above. This is the fastest
  // way to see the real error behind a blank/black window instead of guessing.
  globalShortcut.register('CommandOrControl+Shift+I', () => {
    if (win && !win.isDestroyed()) win.webContents.toggleDevTools();
  });

  // If the page itself fails to load (e.g. dist/index.html is missing
  // because the app was packaged without running the build step first),
  // loadFile() fails silently and the window just shows its plain
  // background color forever. Surface that instead of leaving it blank.
  win.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    dialog.showErrorBox(
      'Échec du chargement / فشل تحميل التطبيق',
      `Le fichier de l'application n'a pas pu être chargé.\n\n` +
      `URL: ${validatedURL}\nErreur: ${errorDescription} (${errorCode})\n\n` +
      `Vérifiez que le dossier "dist" existe et contient index.html ` +
      `(lancez "npm run build" avant "electron-builder" si besoin).`
    );
  });

  // Any uncaught error in the renderer's JS is otherwise invisible in a
  // packaged app (no terminal, no menu → DevTools) — it just leaves a
  // blank window. Log it to the main-process console at least, and it will
  // also show in DevTools opened via the shortcut above.
  win.webContents.on('console-message', (_event, level, message, line, sourceId) => {
    if (level >= 2) {
      console.error(`[renderer] ${message} (${sourceId}:${line})`);
    }
  });

  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    win.loadURL(process.env.VITE_DEV_SERVER_URL);
    win.webContents.openDevTools({ mode: 'detach' });
  } else {
    const indexPath = path.join(__dirname, '..', 'dist', 'index.html');
    if (!fs.existsSync(indexPath)) {
      dialog.showErrorBox(
        'Fichier introuvable / ملف مفقود',
        `dist/index.html introuvable à:\n${indexPath}\n\n` +
        `Le build web n'a pas été généré. Lancez "npm run build" ` +
        `avant de construire/lancer l'application.`
      );
    }
    win.loadFile(indexPath);
  }

  return win;
}

// --- SQLite IPC bridge -----------------------------------------------
// The renderer (React/useStore.ts) never touches the database directly;
// it only ever sends/receives plain JS objects through these handlers.
// This keeps all SQL and file-system logic isolated to the main process,
// which is both the Electron-recommended pattern and what contextIsolation
// requires.

ipcMain.handle('db:loadAll', () => {
  return db.loadAll();
});

ipcMain.handle('db:saveAll', (_event, data) => {
  return db.saveAll(data);
});

ipcMain.handle('db:isEmpty', () => {
  return db.isEmpty();
});

ipcMain.handle('db:migrateFromLocalStorage', (_event, oldData) => {
  return db.migrateFromLocalStorage(oldData);
});

// --- Cash drawer -------------------------------------------------------
// Triggered right when the cashier hits "Collect" — pulses the physical
// drawer open via its printer connection (network or serial COM port).
ipcMain.handle('hardware:openCashDrawer', (_event, config) => {
  return cashDrawer.openCashDrawer(config);
});

app.whenReady().then(() => {
  try {
    db.initDb();
  } catch (err) {
    // The most common real-world cause of this: better-sqlite3 (a native
    // C++ module) was compiled against a different Node/Electron ABI than
    // the one this app is running on — happens when the installer was
    // built without "electron-builder install-app-deps" rebuilding it for
    // Electron. Without this catch, this throw happens before any window
    // opens, so the app would just silently do nothing / crash — no window,
    // no message. Show the real reason and keep going with in-memory data
    // (via the renderer's localStorage fallback) instead of dying silently.
    console.error('Failed to initialize SQLite database:', err);
    dialog.showErrorBox(
      'Erreur base de données / خطأ في قاعدة البيانات',
      `${err.message}\n\n` +
      `Cause probable: le module natif "better-sqlite3" n'a pas été ` +
      `recompilé pour cette version d'Electron. Depuis le dossier du ` +
      `projet, lancez:\n\n  npx electron-builder install-app-deps\n\n` +
      `puis reconstruisez l'application.`
    );
  }
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  db.closeDb();
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  db.closeDb();
});
