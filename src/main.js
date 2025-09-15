const { app, BrowserWindow, ipcMain, Menu } = require('electron');
const path = require('path');

// Single instance lock (optional good practice)
if (!app.requestSingleInstanceLock()) {
  app.quit();
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1000,
    height: 700,
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: true
    }
  });

  win.once('ready-to-show', () => win.show());

  // Load local HTML file
  win.loadFile(path.join(__dirname, 'index.html'));

  // Open devtools in dev environments
  if (!app.isPackaged) {
    // win.webContents.openDevTools();
  }
}

// Example: simple IPC handler
ipcMain.handle('ping', async () => {
  return 'pong';
});

app.whenReady().then(() => {
  // Remove default app menu
  Menu.setApplicationMenu(null);
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
