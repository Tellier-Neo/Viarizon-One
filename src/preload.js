const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('crmBridge', Object.freeze({
  getServerConfig: () => ipcRenderer.invoke('get-server-config'),
  getAppPreferences: () => ipcRenderer.invoke('get-app-preferences'),
  saveAppPreferences: (preferences) => ipcRenderer.invoke('save-app-preferences', preferences),
  getStorageSettings: () => ipcRenderer.invoke('get-storage-settings'),
  testStorage: (profile) => ipcRenderer.invoke('test-storage', profile),
  configureStorage: (payload) => ipcRenderer.invoke('configure-storage', payload),
  transferStorage: (payload) => ipcRenderer.invoke('transfer-storage', payload),
  saveDataBackup: () => ipcRenderer.invoke('save-data-backup'),
  restoreDataBackup: () => ipcRenderer.invoke('restore-data-backup'),
  savePdf: (payload) => ipcRenderer.invoke('save-pdf', payload),
  toggleFullscreen: () => ipcRenderer.invoke('toggle-fullscreen')
}));
