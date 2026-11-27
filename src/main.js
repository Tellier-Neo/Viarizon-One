const { app, BrowserWindow, Menu, globalShortcut, ipcMain, dialog, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
// Démarrage serveur interne
let serverConfig = null;
const server = require('./server');

let mainWindow;
let activeStorageProfile = null;
const DEFAULT_APP_PREFERENCES = Object.freeze({
  appearance: Object.freeze({ theme: 'light', density: 'compact', startFullscreen: true }),
  company: Object.freeze({
    name: '', legalForm: '', contactName: '', siret: '', vatNumber: '',
    address: '', email: '', phone: '', logoDataUrl: ''
  }),
  documents: Object.freeze({
    locale: 'fr-FR', currency: 'EUR', jurisdiction: 'FR', timezone: 'Europe/Paris', fiscalYearStartMonth: 1, defaultTaxRate: 0,
    quoteValidityDays: 30, paymentTermsDays: 30,
    styles: Object.freeze({ quote: 'professional', invoice: 'professional', contract: 'professional' }),
    numbering: Object.freeze({
      quote: Object.freeze({ prefixEnabled: true, prefix: 'DEV', mode: 'yearly' }),
      invoice: Object.freeze({ prefixEnabled: true, prefix: 'FAC', mode: 'yearly' }),
      contract: Object.freeze({ prefixEnabled: true, prefix: 'CTR', mode: 'yearly' })
    })
  })
});
let applicationPreferences = null;

function normalizeApplicationPreferences(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('Préférences invalides.');
  }
  const appearance = input.appearance || {};
  const company = input.company || {};
  const documents = input.documents || {};
  const styles = documents.styles || {};
  const numbering = documents.numbering || {};
  const text = (value, maximum, label) => {
    if (value === undefined || value === null) return '';
    if (typeof value !== 'string' || value.length > maximum) throw new Error(`${label} invalide.`);
    return value.trim();
  };
  const integer = (value, fallback, minimum, maximum, label) => {
    const candidate = value === undefined || value === '' ? fallback : Number(value);
    if (!Number.isInteger(candidate) || candidate < minimum || candidate > maximum) {
      throw new Error(`${label} invalide.`);
    }
    return candidate;
  };
  const taxRate = documents.defaultTaxRate === undefined || documents.defaultTaxRate === ''
    ? DEFAULT_APP_PREFERENCES.documents.defaultTaxRate
    : Number(documents.defaultTaxRate);
  if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100 || Math.round(taxRate * 100) !== taxRate * 100) {
    throw new Error('Taux de taxe par défaut invalide.');
  }

  const theme = appearance.theme || DEFAULT_APP_PREFERENCES.appearance.theme;
  const density = appearance.density || DEFAULT_APP_PREFERENCES.appearance.density;
  const locale = documents.locale || DEFAULT_APP_PREFERENCES.documents.locale;
  const currency = documents.currency || DEFAULT_APP_PREFERENCES.documents.currency;
  const jurisdiction = documents.jurisdiction || DEFAULT_APP_PREFERENCES.documents.jurisdiction;
  const timezone = text(documents.timezone ?? DEFAULT_APP_PREFERENCES.documents.timezone, 80, 'Fuseau horaire');
  if (!['light', 'dark'].includes(theme)) throw new Error('Thème invalide.');
  if (!['compact', 'comfortable'].includes(density)) throw new Error('Densité d’affichage invalide.');
  if (!['fr-FR', 'en-GB', 'de-DE', 'es-ES', 'nl-NL'].includes(locale)) throw new Error('Langue invalide.');
  if (!['EUR', 'USD', 'GBP', 'CHF', 'CAD', 'AUD'].includes(currency)) throw new Error('Devise invalide.');
  if (!['FR', 'BE', 'DE', 'ES', 'NL', 'LU', 'IE', 'IT', 'PT', 'AT'].includes(jurisdiction)) throw new Error('Juridiction invalide.');
  try { new Intl.DateTimeFormat('fr-FR', { timeZone: timezone }); } catch { throw new Error('Fuseau horaire invalide.'); }
  const allowedStyles = ['professional', 'classic', 'modern', 'minimal'];
  const normalizedNumbering = {};
  for (const type of ['quote', 'invoice', 'contract']) {
    const source = numbering[type] || {};
    const mode = source.mode || 'yearly';
    if (!['manual', 'sequential', 'yearly', 'fiscal', 'monthly', 'daily', 'random'].includes(mode)) throw new Error('Mode de numérotation invalide.');
    const prefixEnabled = source.prefixEnabled !== false;
    const prefix = text(source.prefix ?? DEFAULT_APP_PREFERENCES.documents.numbering[type].prefix, 16, `Préfixe ${type}`).replace(/[^A-Za-z0-9._/-]/g, '').toUpperCase();
    if (prefixEnabled && !prefix) throw new Error(`Saisissez un préfixe pour ${type} ou désactivez l’option.`);
    normalizedNumbering[type] = {
      prefixEnabled,
      prefix,
      mode
    };
  }
  const logoDataUrl = text(company.logoDataUrl, 2_000_000, 'Logo');
  if (logoDataUrl && !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(logoDataUrl)) throw new Error('Logo invalide (PNG, JPEG ou WebP uniquement).');
  const normalizedStyles = {};
  for (const type of ['quote', 'invoice', 'contract']) {
    const style = styles[type] || 'professional';
    if (!allowedStyles.includes(style)) throw new Error('Style de document invalide.');
    normalizedStyles[type] = style;
  }

  return {
    appearance: {
      theme,
      density,
      startFullscreen: appearance.startFullscreen === undefined
        ? DEFAULT_APP_PREFERENCES.appearance.startFullscreen
        : appearance.startFullscreen === true
    },
    company: {
      name: text(company.name, 255, 'Nom de l’entreprise'),
      legalForm: text(company.legalForm, 64, 'Forme juridique'),
      contactName: text(company.contactName, 255, 'Nom du contact'),
      siret: text(company.siret, 64, 'SIRET'),
      vatNumber: text(company.vatNumber, 64, 'Numéro de TVA'),
      address: text(company.address, 1000, 'Adresse'),
      email: text(company.email, 320, 'Adresse e-mail'),
      phone: text(company.phone, 64, 'Téléphone'),
      logoDataUrl
    },
    documents: {
      locale,
      currency,
      jurisdiction,
      timezone,
      fiscalYearStartMonth: integer(documents.fiscalYearStartMonth, 1, 1, 12, 'Mois de début d’exercice'),
      defaultTaxRate: Math.round(taxRate * 100) / 100,
      quoteValidityDays: integer(documents.quoteValidityDays, 30, 1, 365, 'Durée de validité du devis'),
      paymentTermsDays: integer(documents.paymentTermsDays, 30, 0, 365, 'Délai de paiement'),
      styles: normalizedStyles,
      numbering: normalizedNumbering
    }
  };
}

async function writeApplicationPreferences(preferences) {
  const filePath = path.join(app.getPath('userData'), 'app-preferences.json');
  await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
  const temporaryPath = `${filePath}.${process.pid}.tmp`;
  try {
    await fs.promises.writeFile(temporaryPath, JSON.stringify({ appearance: preferences.appearance }, null, 2), { encoding: 'utf8', mode: 0o600 });
    await fs.promises.rename(temporaryPath, filePath);
  } catch (error) {
    await fs.promises.rm(temporaryPath, { force: true });
    throw error;
  }
}

async function readApplicationPreferences() {
  const filePath = path.join(app.getPath('userData'), 'app-preferences.json');
  try {
    const contents = await fs.promises.readFile(filePath, 'utf8');
    return normalizeApplicationPreferences(JSON.parse(contents));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const defaults = normalizeApplicationPreferences(DEFAULT_APP_PREFERENCES);
    await writeApplicationPreferences(defaults);
    return defaults;
  }
}

function assertMainWindowSender(event) {
  if (!mainWindow || event.sender !== mainWindow.webContents) {
    throw new Error('Appel IPC non autorisé');
  }
}

function publicStorageProfile(profile) {
  if (!profile) return null;
  const { password, ...publicProfile } = profile;
  return {
    ...publicProfile,
    passwordConfigured: typeof password === 'string' && password.length > 0
  };
}

function sameMysqlTarget(left, right) {
  return left?.engine === 'mysql' && right?.engine === 'mysql' &&
    String(left.host || '').toLowerCase() === String(right.host || '').toLowerCase() &&
    Number(left.port || 3306) === Number(right.port || 3306) &&
    String(left.user || '') === String(right.user || '') &&
    String(left.database || '') === String(right.database || '');
}

function environmentStorageProfile() {
  if (!process.env.MYSQL_USER || !process.env.MYSQL_DATABASE) return null;
  return {
    engine: 'mysql',
    host: process.env.MYSQL_HOST || '127.0.0.1',
    port: process.env.MYSQL_PORT ? Number(process.env.MYSQL_PORT) : 3306,
    user: process.env.MYSQL_USER,
    password: process.env.MYSQL_PASSWORD || '',
    database: process.env.MYSQL_DATABASE,
    ssl: process.env.MYSQL_SSL === 'true'
  };
}

async function loadStorageProfile() {
  const filePath = path.join(app.getPath('userData'), 'storage-profile.json');
  let contents;
  try {
    contents = await fs.promises.readFile(filePath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }

  const stored = JSON.parse(contents);
  if (stored.engine === 'mysql') {
    if (!safeStorage.isEncryptionAvailable() || typeof stored.encryptedPassword !== 'string') {
      throw new Error('Configuration MySQL protégée indisponible.');
    }
    stored.password = safeStorage.decryptString(Buffer.from(stored.encryptedPassword, 'base64'));
    delete stored.encryptedPassword;
  }
  return stored;
}

async function saveStorageProfile(profile) {
  const filePath = path.join(app.getPath('userData'), 'storage-profile.json');
  const stored = { ...profile };
  if (stored.engine === 'mysql') {
    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error('Le stockage sécurisé des identifiants n’est pas disponible sur cet appareil.');
    }
    stored.encryptedPassword = safeStorage.encryptString(stored.password || '').toString('base64');
    delete stored.password;
  }
  const temporaryPath = `${filePath}.${process.pid}.tmp`;
  try {
    await fs.promises.writeFile(temporaryPath, JSON.stringify(stored), { encoding: 'utf8', mode: 0o600 });
    await fs.promises.rename(temporaryPath, filePath);
  } catch (error) {
    await fs.promises.rm(temporaryPath, { force: true });
    throw error;
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    icon: path.join(__dirname, 'assets', 'Viarizon-One-Photoroom.ico'),
    fullscreen: applicationPreferences?.appearance?.startFullscreen !== false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true
    }
  });

  const mainPageUrl = pathToFileURL(path.join(__dirname, 'main.html')).href;
  mainWindow.loadFile(path.join(__dirname, 'main.html'));
  mainWindow.webContents.setWindowOpenHandler(({ url }) => ({
    action: url === 'about:blank' ? 'allow' : 'deny',
    overrideBrowserWindowOptions: {
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true
      }
    }
  }));
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url !== mainPageUrl) event.preventDefault();
  });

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
ipcMain.handle('toggle-fullscreen', (event) => {
  assertMainWindowSender(event);
  if (mainWindow) {
    mainWindow.setFullScreen(!mainWindow.isFullScreen());
    return mainWindow.isFullScreen();
  }
  return false;
});

// IPC pour sauvegarder le PDF
ipcMain.handle('save-pdf', async (event, payload) => {
  assertMainWindowSender(event);
  const { path: suggestedPath, html, crmAssociation: association } = payload || {};
  if (typeof suggestedPath !== 'string' || typeof html !== 'string') {
    throw new Error('Paramètres PDF invalides');
  }
  try {
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
      defaultPath: path.basename(suggestedPath),
      filters: [{ name: 'Fichiers PDF', extensions: ['pdf'] }]
    });

    if (canceled) {
      return { success: false, cancelled: true };
    }

    // Créer une fenêtre invisible pour l'impression PDF
    const printWindow = new BrowserWindow({
      show: false,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true
      }
    });

    let data;
    try {
      await printWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
      data = await printWindow.webContents.printToPDF({
        pageSize: 'A4',
        printBackground: true,
        margin: {
          top: 1,
          bottom: 1,
          left: 1,
          right: 1
        }
      });
      fs.writeFileSync(filePath, data);
    } finally {
      if (!printWindow.isDestroyed()) printWindow.close();
    }

    let crmAssociation;
    if (association !== undefined && association !== null) {
      try {
        crmAssociation = await server.saveGeneratedPdf({
          ...association,
          filename: path.basename(filePath),
          content: data
        });
      } catch (error) {
        crmAssociation = {
          success: false,
          error: Number.isInteger(error.status) && error.status < 500
            ? error.message
            : server.safeStorageError(error)
        };
      }
    }

    return { success: true, path: filePath, ...(crmAssociation ? { crmAssociation } : {}) };
  } catch (error) {
    console.error('Erreur lors de la sauvegarde PDF:', error);
    return { success: false, error: error.message };
  }
});

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  const dataDirectory = app.getPath('userData');
  try {
    applicationPreferences = await readApplicationPreferences();
  } catch (error) {
    console.error('[PREFERENCES] Impossible de lire les préférences utilisateur.');
    applicationPreferences = normalizeApplicationPreferences(DEFAULT_APP_PREFERENCES);
  }
  try {
    activeStorageProfile = await loadStorageProfile();
  } catch (error) {
    console.error('[STORAGE] Impossible de lire la configuration enregistrée.');
    activeStorageProfile = { engine: 'unsupported' };
  }
  try {
    const profile = activeStorageProfile || environmentStorageProfile() || {
      engine: 'json',
      filePath: path.join(dataDirectory, 'crm-data.json')
    };
    activeStorageProfile = profile;
    serverConfig = await server.start({ profile, dataDirectory });
    try {
      const shared = await server.initializeSharedApplicationPreferences({
        company: applicationPreferences.company,
        documents: applicationPreferences.documents
      });
      applicationPreferences = normalizeApplicationPreferences({ ...applicationPreferences, ...shared });
      await server.getContractClauses();
    } catch (error) {
      console.warn('[PREFERENCES] Le profil partagé n’a pas pu être initialisé:', error.message);
    }
  } catch (e) {
    console.warn('[SERVER] Impossible de démarrer le serveur interne:', e.message);
  }
  createWindow();
});

app.on('window-all-closed', () => {
  app.quit();
});

let stopping = false;
app.on('before-quit', (event) => {
  if (stopping) return;
  event.preventDefault();
  stopping = true;
  server.stop().catch(error => {
    console.error('[SERVER] Erreur à l’arrêt du serveur local:', error.message);
  }).finally(() => app.quit());
});

app.on('will-quit', () => {
  // Nettoyer les raccourcis globaux
  globalShortcut.unregisterAll();
});

ipcMain.handle('get-server-config', (event) => {
  assertMainWindowSender(event);
  return serverConfig;
});

ipcMain.handle('get-app-preferences', async event => {
  assertMainWindowSender(event);
  let preferences = applicationPreferences || normalizeApplicationPreferences(DEFAULT_APP_PREFERENCES);
  try {
    const shared = await server.getSharedApplicationPreferences();
    if (shared) {
      preferences = normalizeApplicationPreferences({ ...preferences, ...shared });
      applicationPreferences = preferences;
    }
  } catch (_) {
    // Les préférences locales restent disponibles si la base partagée est indisponible.
  }
  const storageStatus = await server.getStorageStatus();
  return {
    preferences,
    settingsPath: path.join(app.getPath('userData'), 'app-preferences.json'),
    sharedStorageEngine: storageStatus.configured ? storageStatus.engine : null
  };
});

ipcMain.handle('save-app-preferences', async (event, preferences) => {
  assertMainWindowSender(event);
  try {
    const normalized = normalizeApplicationPreferences(preferences);
    await server.saveSharedApplicationPreferences({ company: normalized.company, documents: normalized.documents });
    await writeApplicationPreferences(normalized);
    applicationPreferences = normalized;
    const storageStatus = await server.getStorageStatus();
    return {
      success: true,
      preferences: normalized,
      settingsPath: path.join(app.getPath('userData'), 'app-preferences.json'),
      sharedStorageEngine: storageStatus.configured ? storageStatus.engine : null
    };
  } catch (error) {
    return { success: false, error: error.message || 'Impossible d’enregistrer les préférences.' };
  }
});

ipcMain.handle('get-storage-settings', async event => {
  assertMainWindowSender(event);
  return {
    profile: publicStorageProfile(activeStorageProfile),
    status: await server.getStorageStatus()
  };
});

ipcMain.handle('test-storage', async (event, profile) => {
  assertMainWindowSender(event);
  const candidate = { ...profile };
  if (candidate.engine === 'mysql' && !candidate.password && sameMysqlTarget(candidate, activeStorageProfile)) {
    candidate.password = activeStorageProfile.password || '';
  }
  try {
    const result = await server.testStorage(candidate, app.getPath('userData'));
    return { success: true, engine: result.engine };
  } catch (error) {
    return { success: false, error: server.safeStorageError(error) };
  }
});

ipcMain.handle('configure-storage', async (event, payload) => {
  assertMainWindowSender(event);
  const { profile, confirmSchema } = payload || {};
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) {
    return { success: false, error: 'Profil de stockage invalide.' };
  }
  if (['sqlite', 'mysql'].includes(profile.engine) && confirmSchema !== true) {
    return { success: false, error: 'Confirmez l’initialisation du schéma avant de continuer.' };
  }
  const candidate = { ...profile };
  if (candidate.engine === 'mysql' && !candidate.password && sameMysqlTarget(candidate, activeStorageProfile)) {
    candidate.password = activeStorageProfile.password || '';
  }
  const previousProfile = activeStorageProfile;
  try {
    await server.configureStorage(candidate, app.getPath('userData'));
    try {
      await saveStorageProfile(candidate);
    } catch (error) {
      if (previousProfile) await server.configureStorage(previousProfile, app.getPath('userData'));
      throw error;
    }
    activeStorageProfile = candidate;
    const shared = await server.initializeSharedApplicationPreferences({
      company: applicationPreferences.company,
      documents: applicationPreferences.documents
    });
    applicationPreferences = normalizeApplicationPreferences({ ...applicationPreferences, ...shared });
    return { success: true, engine: candidate.engine || 'json', preferences: applicationPreferences };
  } catch (error) {
    return { success: false, error: server.safeStorageError(error) };
  }
});

ipcMain.handle('transfer-storage', async (event, payload) => {
  assertMainWindowSender(event);
  const { profile, confirmSchema } = payload || {};
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) {
    return { success: false, error: 'Profil de stockage invalide.' };
  }
  if (['sqlite', 'mysql'].includes(profile.engine) && confirmSchema !== true) {
    return { success: false, error: 'Confirmez l’initialisation du schéma avant de continuer.' };
  }
  const candidate = { ...profile };
  if (candidate.engine === 'mysql' && !candidate.password && sameMysqlTarget(candidate, activeStorageProfile)) {
    candidate.password = activeStorageProfile.password || '';
  }
  const previousProfile = activeStorageProfile;
  try {
    await saveStorageProfile(candidate);
    try {
      const collections = await server.transferStorage(candidate, app.getPath('userData'));
      activeStorageProfile = candidate;
      const shared = await server.initializeSharedApplicationPreferences({
        company: applicationPreferences.company,
        documents: applicationPreferences.documents
      });
      applicationPreferences = normalizeApplicationPreferences({ ...applicationPreferences, ...shared });
      return { success: true, engine: candidate.engine || 'json', collections, preferences: applicationPreferences };
    } catch (error) {
      if (previousProfile) await saveStorageProfile(previousProfile);
      throw error;
    }
  } catch (error) {
    return {
      success: false,
      error: error.status === 409 || error.status === 400
        ? error.message
        : server.safeStorageError(error)
    };
  }
});

ipcMain.handle('save-data-backup', async event => {
  assertMainWindowSender(event);
  const date = new Date().toISOString().slice(0, 10);
  const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
    defaultPath: `crm-backup-${date}.json`,
    filters: [{ name: 'Sauvegarde CRM', extensions: ['json'] }]
  });
  if (canceled) return { success: false, cancelled: true };
  try {
    const backup = await server.exportData();
    await fs.promises.writeFile(filePath, JSON.stringify(backup), { encoding: 'utf8', mode: 0o600 });
    return { success: true };
  } catch (error) {
    console.error('[BACKUP] Export impossible', { code: error.code });
    return { success: false, error: 'Impossible de créer la sauvegarde.' };
  }
});

ipcMain.handle('restore-data-backup', async event => {
  assertMainWindowSender(event);
  const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    filters: [{ name: 'Sauvegarde CRM', extensions: ['json'] }]
  });
  if (canceled || !filePaths.length) return { success: false, cancelled: true };
  try {
    const backupStats = await fs.promises.stat(filePaths[0]);
    if (!backupStats.isFile() || backupStats.size > 250 * 1024 * 1024) {
      return { success: false, error: 'Le fichier de sauvegarde dépasse la limite autorisée.' };
    }
    const backup = JSON.parse(await fs.promises.readFile(filePaths[0], 'utf8'));
    const confirmation = await dialog.showMessageBox(mainWindow, {
      type: 'warning',
      buttons: ['Annuler', 'Restaurer'],
      defaultId: 0,
      cancelId: 0,
      title: 'Restaurer une sauvegarde',
      message: 'La restauration ajoute les données dans un profil vide et ne remplace jamais un profil contenant déjà des données.',
      detail: 'Vérifiez que le stockage actif est bien la destination souhaitée.'
    });
    if (confirmation.response !== 1) return { success: false, cancelled: true };
    const collections = await server.importData(backup);
    return { success: true, collections };
  } catch (error) {
    return {
      success: false,
      error: error.status === 409 || error.status === 400
        ? error.message
        : 'La sauvegarde est invalide ou n’a pas pu être restaurée.'
    };
  }
});


