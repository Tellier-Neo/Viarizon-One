const { app, BrowserWindow, Menu, globalShortcut, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
// Démarrage serveur interne
let serverPort = null;
const server = require('./server');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    fullscreen: true,
    autoHideMenuBar: true,
    icon: path.resolve(__dirname, 'assets/logo.ico'), // Chemin absolu pour compatibilité
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'index.html'));

  // Raccourci F11 pour basculer plein écran/fenêtre
  globalShortcut.register('F11', () => {
    if (mainWindow) {
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
    }
  });

  // Raccourci Échap pour sortir du plein écran
  globalShortcut.register('Escape', () => {
    if (mainWindow && mainWindow.isFullScreen()) {
      mainWindow.setFullScreen(false);
    }
  });
}

// IPC pour basculer le plein écran depuis l'interface
ipcMain.handle('toggle-fullscreen', () => {
  if (mainWindow) {
    mainWindow.setFullScreen(!mainWindow.isFullScreen());
    return mainWindow.isFullScreen();
  }
  return false;
});

// IPC pour sauvegarder le PDF
ipcMain.handle('save-pdf', async (event, { path: filePath, html }) => {
  try {
    // Créer une fenêtre invisible pour l'impression PDF
    const printWindow = new BrowserWindow({
      show: false,
      webPreferences: {
        nodeIntegration: true,
        contextIsolation: false
      }
    });

    // Charger le contenu HTML
    await printWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);

    // Générer le PDF
    const data = await printWindow.webContents.printToPDF({
      pageSize: 'A4',
      printBackground: true,
      margin: {
        top: 1,
        bottom: 1,
        left: 1,
        right: 1
      }
    });

    // Sauvegarder le fichier
    fs.writeFileSync(filePath, data);

    // Fermer la fenêtre
    printWindow.close();

    return { success: true, path: filePath };
  } catch (error) {
    console.error('Erreur lors de la sauvegarde PDF:', error);
    return { success: false, error: error.message };
  }
});

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  try {
    const { port } = await server.start();
    serverPort = port;
  } catch (e) {
    console.warn('[SERVER] Impossible de démarrer le serveur interne:', e.message);
  }
  createWindow();
});

app.on('window-all-closed', () => {
  app.quit();
});

app.on('will-quit', () => {
  // Nettoyer les raccourcis globaux
  globalShortcut.unregisterAll();
});

// IPC pour récupérer le port du serveur interne
ipcMain.handle('get-server-port', () => serverPort);



