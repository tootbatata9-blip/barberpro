const { contextBridge, ipcRenderer } = require('electron');

// Exposes a small, explicit API surface to the renderer — the renderer can
// only call these exact methods, never reach into Node/filesystem/SQLite
// directly. This is what keeps contextIsolation meaningful.
contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  dbLoadAll: () => ipcRenderer.invoke('db:loadAll'),
  dbSaveAll: (data) => ipcRenderer.invoke('db:saveAll', data),
  dbIsEmpty: () => ipcRenderer.invoke('db:isEmpty'),
  dbMigrateFromLocalStorage: (oldData) => ipcRenderer.invoke('db:migrateFromLocalStorage', oldData),
  openCashDrawer: (config) => ipcRenderer.invoke('hardware:openCashDrawer', config),
});
