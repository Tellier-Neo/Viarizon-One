const express = require('express');
const crypto = require('crypto');
const os = require('os');
const path = require('path');
const { openStorage } = require('./storage');
const { DEFAULT_PREFIXES, calculateDocumentTotalMinor } = require('./storage/document-numbering');

const app = express();
const MAX_PDF_SIZE = 8 * 1024 * 1024;
let apiToken = null;
let storage = null;
let storageError = null;
let serverInstance = null;
let storageDirectory = path.join(os.homedir(), '.crm-desktop');
let storageProfile = null;
let contractClauseWriteQueue = Promise.resolve();

const SHARED_PREFERENCES_KEY = 'sharedApplicationPreferences';
const CONTRACT_CLAUSES_KEY = 'contractClauseLibrary';
const CONTRACT_CLAUSE_SETTING_PREFIX = 'contractClause:';
const CONTRACT_CLAUSE_LIBRARY_INITIALIZED_KEY = 'contractClauseLibraryInitialized';
const CONTRACT_CLAUSE_LIBRARY_RESET_KEY = 'contractClauseLibraryReset20261127';

app.use('/api', (req, res, next) => {
  const origin = req.get('Origin');
  if (origin && origin !== 'null') {
    return res.status(403).json({ error: 'Origine API non autorisée.' });
  }
  if (origin === 'null') {
    res.setHeader('Access-Control-Allow-Origin', 'null');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-CRM-Token');
    res.setHeader('Access-Control-Max-Age', '600');
    res.setHeader('Vary', 'Origin');
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  const supplied = Buffer.from(req.get('X-CRM-Token') || '');
  const expected = Buffer.from(apiToken || '');
  if (!apiToken || supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) {
    return res.status(401).json({ error: 'Accès API non autorisé.' });
  }
  next();
});
app.use(express.json({ limit: '12mb' }));
app.use(express.urlencoded({ limit: '1mb', extended: true }));

function endpoint(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

function profileFromEnvironment() {
  if (process.env.MYSQL_USER && process.env.MYSQL_DATABASE) {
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
  return { engine: 'json', filePath: path.join(storageDirectory, 'crm-data.json') };
}

function safeStorageError(error) {
  const knownMessages = [
    'Hôte MySQL requis.',
    'Utilisateur MySQL requis.',
    'Base MySQL requis.',
    'Port MySQL invalide.',
    'Configuration MySQL invalide.',
    'Connexion MySQL distante doit utiliser TLS.',
    'Les connexions MySQL distantes doivent utiliser TLS.',
    'Moteur de stockage non pris en charge.',
    'Les données existantes doivent être exportées avant de changer de stockage.',
    'Les données existantes doivent être transférées avant de changer de stockage.',
    'Le stockage cible est déjà actif.',
    'Confirmez l’initialisation du schéma avant de continuer.',
    'La restauration est autorisée uniquement dans un profil vide.',
    'Le stockage cible doit être vide pour recevoir les données.',
    'Le stockage cible doit être vide pour recevoir les paramètres.',
    'La validation des données après transfert a échoué.',
    'Le chemin de stockage doit rester dans le dossier utilisateur de l’application.'
  ];
  if (knownMessages.includes(error.message)) return error.message;
  if (error.code === 'ECONNREFUSED') return 'Connexion refusée. Vérifiez que le serveur de base de données est démarré.';
  if (error.code === 'ER_ACCESS_DENIED_ERROR') return 'Accès refusé. Vérifiez l’utilisateur et le mot de passe de la base.';
  if (error.code === 'ER_BAD_DB_ERROR') return 'Base de données introuvable. Vérifiez son nom et son existence.';
  if (error.code === 'ETIMEDOUT' || error.code === 'ECONNRESET') return 'Connexion interrompue ou expirée. Vérifiez le réseau et le serveur.';
  return 'Impossible de se connecter au stockage. Vérifiez sa configuration.';
}

function normalizeContractClauses(input) {
  if (!Array.isArray(input) || input.length > 600) {
    throw Object.assign(new Error('La bibliothèque doit contenir au maximum 600 clauses.'), { status: 400 });
  }
  const ids = new Set();
  return input.map((item, index) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw Object.assign(new Error(`Clause ${index + 1} invalide.`), { status: 400 });
    }
    let id = optionalString(item.id, `Identifiant de clause ${index + 1}`, 110)
      .replace(/[^A-Za-z0-9._:-]/g, '-');
    const nom = optionalString(item.nom ?? item.name, `Nom de clause ${index + 1}`, 255);
    const texte = optionalString(item.texte ?? item.text, `Texte de clause ${index + 1}`, 16000);
    const category = optionalString(item.category ?? item.categorie, `Catégorie de clause ${index + 1}`, 120) || 'Général';
    const rawNature = item.nature ?? item.kind ?? item.type;
    const nature = ['anti-clause', 'anti_clause', 'anti'].includes(String(rawNature || '').toLowerCase())
      ? 'anti-clause'
      : 'clause';
    let clientType = item.clientType ?? item.audience;
    if (!['Commun', 'B2B', 'B2C'].includes(clientType)) {
      const upperName = nom.toUpperCase();
      clientType = upperName.includes('(B2B)') ? 'B2B' : upperName.includes('(B2C)') ? 'B2C' : 'Commun';
    }
    if (!id) id = crypto.randomUUID();
    if (!nom || !texte) {
      throw Object.assign(new Error(`Le nom et le texte de la clause ${index + 1} sont obligatoires.`), { status: 400 });
    }
    if (ids.has(id)) throw Object.assign(new Error(`Identifiant de clause en double : ${id}.`), { status: 400 });
    ids.add(id);
    return { id, nom, texte, category, nature, clientType };
  });
}

async function getContractClauses() {
  const store = getStorage();
  if (!await store.getSetting(CONTRACT_CLAUSE_LIBRARY_RESET_KEY, false)) {
    const existing = await store.listSettings(CONTRACT_CLAUSE_SETTING_PREFIX);
    for (const entry of existing) await store.deleteSetting(entry.key);
    await store.deleteSetting(CONTRACT_CLAUSES_KEY);
    await store.deleteSetting(CONTRACT_CLAUSE_LIBRARY_INITIALIZED_KEY);
    await store.setSetting(CONTRACT_CLAUSE_LIBRARY_RESET_KEY, true);
    return [];
  }
  const storedEntries = await store.listSettings(CONTRACT_CLAUSE_SETTING_PREFIX);
  return normalizeContractClauses(storedEntries.map(entry => entry.value));
}

async function saveContractClauses(clauses) {
  const normalized = normalizeContractClauses(clauses);
  const store = getStorage();
  const retained = new Set(normalized.map(clause => `${CONTRACT_CLAUSE_SETTING_PREFIX}${clause.id}`));
  const current = await store.listSettings(CONTRACT_CLAUSE_SETTING_PREFIX);
  for (const entry of current) {
    if (!retained.has(entry.key)) await store.deleteSetting(entry.key);
  }
  await store.setSettings(normalized.map(clause => ({ key: `${CONTRACT_CLAUSE_SETTING_PREFIX}${clause.id}`, value: clause })));
  await store.deleteSetting(CONTRACT_CLAUSES_KEY);
  await store.setSetting(CONTRACT_CLAUSE_LIBRARY_INITIALIZED_KEY, true);
  return normalized;
}

function serializeContractClauseWrite(callback) {
  const operation = contractClauseWriteQueue.then(callback, callback);
  contractClauseWriteQueue = operation.catch(() => {});
  return operation;
}

async function mergeContractClauses(clauses) {
  const incoming = normalizeContractClauses(clauses);
  return serializeContractClauseWrite(async () => {
    const current = await getContractClauses();
    const merged = new Map(current.map(clause => [clause.id, clause]));
    incoming.forEach(clause => merged.set(clause.id, clause));
    if (merged.size > 600) {
      throw Object.assign(new Error('La bibliothèque doit contenir au maximum 600 clauses.'), { status: 400 });
    }
    const store = getStorage();
    await store.setSettings(incoming.map(clause => ({ key: `${CONTRACT_CLAUSE_SETTING_PREFIX}${clause.id}`, value: clause })));
    await store.setSetting(CONTRACT_CLAUSE_LIBRARY_INITIALIZED_KEY, true);
    return [...merged.values()];
  });
}

async function deleteContractClause(id) {
  return serializeContractClauseWrite(async () => {
    const current = await getContractClauses();
    const filtered = current.filter(clause => clause.id !== id);
    if (filtered.length === current.length) return current;
    await getStorage().deleteSetting(`${CONTRACT_CLAUSE_SETTING_PREFIX}${id}`);
    await getStorage().setSetting(CONTRACT_CLAUSE_LIBRARY_INITIALIZED_KEY, true);
    return filtered;
  });
}

async function getSharedApplicationPreferences(fallback = null) {
  return getStorage().getSetting(SHARED_PREFERENCES_KEY, fallback);
}

async function initializeSharedApplicationPreferences(defaults) {
  if (!defaults || typeof defaults !== 'object' || Array.isArray(defaults)) {
    throw Object.assign(new Error('Préférences partagées invalides.'), { status: 400 });
  }
  const store = getStorage();
  let preferences = await store.getSetting(SHARED_PREFERENCES_KEY, null);
  if (!preferences) {
    preferences = { company: defaults.company || {}, documents: defaults.documents || {} };
    await store.setSetting(SHARED_PREFERENCES_KEY, preferences);
  }
  return preferences;
}

async function saveSharedApplicationPreferences(preferences) {
  if (!preferences || typeof preferences !== 'object' || Array.isArray(preferences)) {
    throw Object.assign(new Error('Préférences partagées invalides.'), { status: 400 });
  }
  const shared = { company: preferences.company || {}, documents: preferences.documents || {} };
  await getStorage().setSetting(SHARED_PREFERENCES_KEY, shared);
  return shared;
}

function storageIdentity(profile, directory) {
  const engine = profile?.engine || 'json';
  if (engine === 'json' || engine === 'sqlite') {
    const defaultName = engine === 'json' ? 'crm-data.json' : 'crm-data.sqlite';
    const requestedPath = typeof profile.filePath === 'string' && profile.filePath.trim()
      ? profile.filePath.trim()
      : path.join(directory, defaultName);
    return { engine, filePath: path.resolve(requestedPath) };
  }
  if (engine === 'mysql') {
    return {
      engine,
      host: String(profile.host || '').toLowerCase(),
      port: Number(profile.port || 3306),
      user: String(profile.user || ''),
      database: String(profile.database || '')
    };
  }
  return { engine };
}

async function configureStorage(profile, directory = storageDirectory, options = {}) {
  let settingsOnlySnapshot = null;
  if (
    storage &&
    JSON.stringify(storageIdentity(profile, directory)) !== JSON.stringify(storageIdentity(storageProfile, storageDirectory))
  ) {
    const current = await storage.exportData();
    const hasCrmRecords = ['clients', 'contacts', 'addresses', 'projects', 'documentReferences',
      'files', 'documents', 'documentLines', 'payments', 'activities', 'tasks']
      .some(collection => Array.isArray(current[collection]) && current[collection].length > 0);
    if (hasCrmRecords) {
      throw Object.assign(new Error('Les données existantes doivent être transférées avant de changer de stockage.'), { status: 409 });
    }
    settingsOnlySnapshot = current;
  }
  const nextStore = await openStorage(profile, directory, options);
  try {
    if (settingsOnlySnapshot) {
      if (!(await nextStore.isEmpty())) {
        throw Object.assign(new Error('Le stockage cible doit être vide pour recevoir les paramètres.'), { status: 409 });
      }
      await nextStore.importData(settingsOnlySnapshot);
    }
  } catch (error) {
    await nextStore.close();
    throw error;
  }
  const previousStore = storage;
  storage = nextStore;
  storageError = null;
  storageDirectory = directory;
  storageProfile = profile;
  if (previousStore && previousStore !== nextStore) await previousStore.close();
  return storage;
}

async function testStorage(profile, directory = storageDirectory) {
  const testStore = await openStorage(profile, directory, { initialize: false });
  try {
    if ((profile?.engine || 'json') === 'json') return { connected: true, engine: 'json' };
    return await testStore.health();
  } finally {
    await testStore.close();
  }
}

function getStorage() {
  if (!storage) {
    const error = new Error('Stockage indisponible. Vérifiez la configuration.');
    error.status = 503;
    throw error;
  }
  return storage;
}

async function getStorageStatus() {
  if (!storage) return { configured: false, engine: null, error: storageError };
  try {
    const health = await storage.health();
    return { configured: true, engine: health.engine, error: null };
  } catch (error) {
    return { configured: false, engine: storage.dialect || 'json', error: safeStorageError(error) };
  }
}

async function exportData() {
  const data = await getStorage().exportData();
  return {
    format: 'crm-desktop-backup',
    formatVersion: 1,
    createdAt: new Date().toISOString(),
    data
  };
}

async function importData(backup) {
  if (!backup || backup.format !== 'crm-desktop-backup' ||
      backup.formatVersion !== 1 || !backup.data) {
    throw Object.assign(new Error('Format de sauvegarde non pris en charge.'), { status: 400 });
  }
  const store = getStorage();
  if (!(await store.isEmpty())) {
    throw Object.assign(new Error('La restauration est autorisée uniquement dans un profil vide.'), { status: 409 });
  }
  await store.importData(backup.data);
  return summarizeBackupData(backup.data);
}

async function transferStorage(profile, directory = storageDirectory) {
  const source = getStorage();
  if (JSON.stringify(storageIdentity(profile, directory)) === JSON.stringify(storageIdentity(storageProfile, storageDirectory))) {
    throw Object.assign(new Error('Le stockage cible est déjà actif.'), { status: 400 });
  }
  const data = await source.exportData();
  const target = await openStorage(profile, directory);
  try {
    if (!(await target.isEmpty())) {
      throw Object.assign(new Error('Le stockage cible doit être vide pour recevoir les données.'), { status: 409 });
    }
    await target.importData(data);
    const copied = await target.exportData();
    if (canonicalBackupData(data) !== canonicalBackupData(copied)) {
      throw new Error('La validation des données après transfert a échoué.');
    }
    const previousStore = storage;
    storage = target;
    storageProfile = profile;
    storageDirectory = directory;
    storageError = null;
    await previousStore.close();
    return summarizeBackupData(copied);
  } catch (error) {
    if (storage !== target) await target.close();
    throw error;
  }
}

function summarizeBackupData(data) {
  const collections = [
    'clients', 'contacts', 'addresses', 'projects', 'documentReferences', 'files',
    'documents', 'documentLines', 'payments', 'activities', 'tasks'
  ];
  return Object.fromEntries(collections.map(name => [name, data[name].length]));
}

function canonicalBackupData(data) {
  function normalize(value, key = '') {
    if (Array.isArray(value)) {
      const normalized = value.map(item => normalize(item));
      return normalized.sort((left, right) => JSON.stringify(left).localeCompare(JSON.stringify(right)));
    }
    if (!value || typeof value !== 'object') {
      if (typeof value === 'string' && key.endsWith('At')) {
        const timestamp = Date.parse(value);
        if (Number.isFinite(timestamp)) return new Date(timestamp).toISOString();
      }
      return value;
    }
    const output = {};
    for (const name of Object.keys(value).sort()) {
      if (name === 'createdAt' || name === 'updatedAt') continue;
      output[name] = normalize(value[name], name);
    }
    return output;
  }
  return JSON.stringify(normalize(data));
}

function decodePdfUpload(dataBase64, mime, filename) {
  if (typeof dataBase64 !== 'string' || typeof filename !== 'string' || !filename.trim()) {
    throw Object.assign(new Error('Fichier invalide.'), { status: 400 });
  }
  if (mime !== 'application/pdf') {
    throw Object.assign(new Error('Seuls les fichiers PDF sont acceptés.'), { status: 415 });
  }
  if (filename.length > 255 || /[\u0000-\u001f\u007f]/.test(filename)) {
    throw Object.assign(new Error('Nom de fichier invalide.'), { status: 400 });
  }
  const maximumEncodedSize = Math.ceil(MAX_PDF_SIZE / 3) * 4;
  const paddingIndex = dataBase64.indexOf('=');
  if (
    dataBase64.length % 4 !== 0 ||
    dataBase64.length > maximumEncodedSize ||
    !/^[A-Za-z0-9+/]*={0,2}$/.test(dataBase64) ||
    (paddingIndex !== -1 && paddingIndex < dataBase64.length - 2)
  ) {
    throw Object.assign(new Error('Contenu de fichier invalide.'), { status: 400 });
  }
  const buffer = Buffer.from(dataBase64, 'base64');
  if (buffer.length > MAX_PDF_SIZE) {
    throw Object.assign(new Error('Fichier trop volumineux (maximum 8 Mo).'), { status: 413 });
  }
  if (buffer.length < 5 || buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
    throw Object.assign(new Error('Le contenu du fichier n’est pas un PDF valide.'), { status: 415 });
  }
  return buffer;
}

function safeFilename(filename) {
  const normalized = String(filename).replace(/[\\/]/g, path.sep);
  const basename = path.basename(normalized).replace(/[\\/"\r\n]/g, '_');
  return basename || 'document.pdf';
}

function integerQuery(value, fallback, maximum) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0 ? Math.min(parsed, maximum) : fallback;
}

function optionalString(value, label, maximum) {
  if (value === undefined || value === null || value === '') return '';
  if (typeof value !== 'string' || value.length > maximum) {
    throw Object.assign(new Error(`${label} invalide.`), { status: 400 });
  }
  return value.trim();
}

function isClientFlag(value) {
  return [true, false, 0, 1, '0', '1'].includes(value);
}

function optionalDateTime(value, label) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) {
    throw Object.assign(new Error(`${label} invalide.`), { status: 400 });
  }
  return new Date(value).toISOString();
}

function optionalDate(value, label) {
  if (value === undefined || value === null || value === '') return null;
  const timestamp = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? Date.parse(`${value}T00:00:00.000Z`)
    : NaN;
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== value) {
    throw Object.assign(new Error(`${label} invalide.`), { status: 400 });
  }
  return value;
}

function documentLineInput(value, index) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw Object.assign(new Error(`Ligne de document ${index + 1} invalide.`), { status: 400 });
  }
  const description = optionalString(value.description, 'Description de ligne', 2000);
  const unit = optionalString(value.unit, 'Unité', 32) || 'unité';
  const quantity = Number(value.quantity);
  const unitPriceMinor = Number(value.unitPriceMinor);
  const discountPercent = value.discountPercent === undefined ? 0 : Number(value.discountPercent);
  const taxPercent = value.taxPercent === undefined ? 0 : Number(value.taxPercent);
  if (!description || !Number.isFinite(quantity) || quantity <= 0 || quantity > 1000000 ||
      !Number.isInteger(quantity * 10000) ||
      !Number.isSafeInteger(unitPriceMinor) || unitPriceMinor < 0 ||
      !Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100 ||
      !Number.isInteger(discountPercent * 10000) ||
      !Number.isFinite(taxPercent) || taxPercent < 0 || taxPercent > 100 ||
      !Number.isInteger(taxPercent * 10000)) {
    throw Object.assign(new Error(`Valeurs de ligne de document ${index + 1} invalides.`), { status: 400 });
  }
  return { description, unit, quantity, unitPriceMinor, discountPercent, taxPercent };
}

async function documentInput(body, store, expectedVersion) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw Object.assign(new Error('Contenu de document invalide.'), { status: 400 });
  }
  const type = body.type;
  if (!['quote', 'invoice', 'contract', 'specification', 'credit_note'].includes(type)) {
    throw Object.assign(new Error('Type de document invalide.'), { status: 400 });
  }
  if (!Array.isArray(body.lines) || body.lines.length > 500) {
    throw Object.assign(new Error('La liste de lignes est invalide.'), { status: 400 });
  }
  const payload = body.payload === undefined ? {} : body.payload;
  if (!payload || typeof payload !== 'object' || Array.isArray(payload) ||
      Buffer.byteLength(JSON.stringify(payload), 'utf8') > 512 * 1024) {
    throw Object.assign(new Error('Données de document invalides ou trop volumineuses.'), { status: 400 });
  }
  const clientId = optionalString(body.clientId, 'Identifiant client', 128);
  let projectId = optionalString(body.projectId, 'Identifiant projet', 64);
  if (clientId && !(await store.getClient(clientId, { includeArchived: false }))) {
    throw Object.assign(new Error('Client introuvable.'), { status: 404 });
  }
  if (projectId) {
    const project = await store.getProject(projectId, { includeArchived: false });
    if (!project) throw Object.assign(new Error('Projet introuvable.'), { status: 404 });
    const projectClientId = project.clientId || project.UC_id;
    if (clientId && projectClientId !== clientId) {
      throw Object.assign(new Error('Le projet ne dépend pas du client sélectionné.'), { status: 400 });
    }
    if (!clientId) return documentInput({ ...body, clientId: projectClientId }, store, expectedVersion);
  }
  const jurisdiction = optionalString(body.jurisdiction, 'Juridiction', 2).toUpperCase() || 'FR';
  const currency = optionalString(body.currency, 'Devise', 3).toUpperCase() || 'EUR';
  const locale = optionalString(body.locale, 'Langue', 35) || 'fr-FR';
  if (!/^[A-Z]{2}$/.test(jurisdiction) || !/^[A-Z]{3}$/.test(currency)) {
    throw Object.assign(new Error('Juridiction ou devise invalide.'), { status: 400 });
  }
  const input = {
    type,
    clientId,
    projectId,
    jurisdiction,
    currency,
    locale,
    issueDate: optionalDate(body.issueDate, 'Date du document'),
    dueDate: optionalDate(body.dueDate, 'Date d’échéance'),
    payload,
    lines: body.lines.map(documentLineInput)
  };
  if (expectedVersion !== undefined) {
    if (!Number.isInteger(body.expectedVersion) || body.expectedVersion < 1) {
      throw Object.assign(new Error('Version du document invalide.'), { status: 400 });
    }
    input.expectedVersion = body.expectedVersion;
  }
  return input;
}

function parseCsv(text) {
  if (typeof text !== 'string') {
    throw Object.assign(new Error('Le contenu CSV est requis.'), { status: 400 });
  }
  if (Buffer.byteLength(text, 'utf8') > 1024 * 1024) {
    throw Object.assign(new Error('Le fichier CSV dépasse la taille maximale de 1 Mo.'), { status: 413 });
  }
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  let closedQuote = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
        closedQuote = true;
      } else {
        field += character;
      }
      continue;
    }
    if (closedQuote && character !== ',' && character !== '\r' && character !== '\n') {
      throw Object.assign(new Error('Format CSV invalide après un champ entre guillemets.'), { status: 400 });
    }
    if (character === '"') {
      if (field) throw Object.assign(new Error('Guillemet inattendu dans le fichier CSV.'), { status: 400 });
      quoted = true;
    } else if (character === ',') {
      row.push(field);
      field = '';
      closedQuote = false;
    } else if (character === '\r' || character === '\n') {
      row.push(field);
      if (row.some(value => value.trim())) rows.push(row);
      row = [];
      field = '';
      closedQuote = false;
      if (character === '\r' && text[index + 1] === '\n') index += 1;
    } else {
      field += character;
    }
  }
  if (quoted) throw Object.assign(new Error('Champ CSV entre guillemets non terminé.'), { status: 400 });
  if (row.length || field || closedQuote) {
    row.push(field);
    if (row.some(value => value.trim())) rows.push(row);
  }
  if (rows.length < 2) throw Object.assign(new Error('Le CSV doit contenir un en-tête et au moins une ligne.'), { status: 400 });
  if (rows.length > 501) throw Object.assign(new Error('Le CSV est limité à 500 clients par import.'), { status: 413 });
  const headers = rows[0].map((header, index) =>
    header.trim().replace(index === 0 ? /^\uFEFF/ : /$^/, '').toLowerCase()
  );
  if (new Set(headers).size !== headers.length || headers.some(header => !header)) {
    throw Object.assign(new Error('Les en-têtes CSV doivent être renseignés et uniques.'), { status: 400 });
  }
  return { headers, rows: rows.slice(1) };
}

function csvCell(value) {
  let text = String(value ?? '');
  if (/^\s*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function normalizePipelineStages(values) {
  if (!Array.isArray(values) || values.length < 3 || values.length > 30) {
    throw Object.assign(new Error('Le pipeline doit contenir entre 3 et 30 étapes.'), { status: 400 });
  }
  const ids = new Set();
  const names = new Set();
  const stages = values.map((value, position) => {
    if (!value || typeof value !== 'object' || Array.isArray(value) ||
        typeof value.id !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,63}$/i.test(value.id) ||
        typeof value.name !== 'string' || !value.name.trim() || value.name.trim().length > 128 ||
        typeof value.enabled !== 'boolean' || typeof value.isWon !== 'boolean' ||
        typeof value.isLost !== 'boolean' || (value.isWon && value.isLost)) {
      throw Object.assign(new Error(`Étape de pipeline ${position + 1} invalide.`), { status: 400 });
    }
    const id = value.id.toLowerCase();
    const name = value.name.trim().toLocaleLowerCase();
    if (ids.has(id) || names.has(name)) {
      throw Object.assign(new Error('Les identifiants et noms d’étape doivent être uniques.'), { status: 400 });
    }
    ids.add(id);
    names.add(name);
    return { id, name: value.name.trim(), position, enabled: value.enabled, isWon: value.isWon, isLost: value.isLost };
  });
  if (stages.filter(stage => stage.enabled && stage.isWon).length !== 1 ||
      stages.filter(stage => stage.enabled && stage.isLost).length !== 1 ||
      !stages.some(stage => stage.enabled && !stage.isWon && !stage.isLost)) {
    throw Object.assign(new Error('Le pipeline doit comporter des étapes actives en cours, gagnée et perdue.'), { status: 400 });
  }
  return stages;
}

function projectStatusLabel(status) {
  const labels = { 0: 'En cours', 1: 'Terminé', 2: 'Suspendu' };
  return labels[Number(status)] || 'Inconnu';
}

function mapProject(project) {
  return { ...project, statusLabel: projectStatusLabel(project.status) };
}

app.get('/api/health', endpoint(async (req, res) => {
  const health = {
    status: 'ok',
    database: {
      connected: Boolean(storage),
      engine: storage ? storage.dialect || 'json' : null,
      error: storage ? null : storageError || 'Stockage non configuré ou indisponible.'
    },
    timestamp: new Date().toISOString()
  };
  if (storage) {
    try {
      Object.assign(health.database, await storage.health());
    } catch (error) {
      health.database.connected = false;
      health.database.error = 'Test du stockage échoué.';
      console.error('[STORAGE] Échec du test de santé', { code: error.code });
    }
  }
  res.json(health);
}));

app.get('/api/dashboard', endpoint(async (req, res) => {
  res.json(await getStorage().dashboardSummary());
}));

app.get('/api/storage/status', endpoint(async (req, res) => {
  res.json({
    configured: Boolean(storage),
    engine: storage ? storage.dialect || 'json' : null,
    error: storageError
  });
}));

app.post('/api/storage/test', endpoint(async (req, res) => {
  if (!req.body || typeof req.body !== 'object' || !req.body.profile) {
    return res.status(400).json({ error: 'Profil de stockage requis.' });
  }
  try {
    await testStorage(req.body.profile, storageDirectory);
    res.json({ success: true });
  } catch (error) {
    res.status(400).json({ error: safeStorageError(error) });
  }
}));

app.post('/api/storage/configure', endpoint(async (req, res) => {
  if (!req.body || typeof req.body !== 'object' || !req.body.profile) {
    return res.status(400).json({ error: 'Profil de stockage requis.' });
  }
  if (['sqlite', 'mysql'].includes(req.body.profile.engine) && req.body.confirmSchema !== true) {
    return res.status(400).json({ error: 'Confirmez l’initialisation du schéma avant de continuer.' });
  }
  try {
    await configureStorage(req.body.profile, storageDirectory);
    res.json({ success: true, engine: storage.dialect || 'json' });
  } catch (error) {
    res.status(error.status || 400).json({ error: safeStorageError(error) });
  }
}));

app.get('/api/pipeline-stages', endpoint(async (req, res) => {
  res.json({ stages: await getStorage().listPipelineStages() });
}));

app.put('/api/pipeline-stages', endpoint(async (req, res) => {
  const stages = normalizePipelineStages(req.body && req.body.stages);
  const saved = await getStorage().savePipelineStages(stages);
  if (!saved) {
    return res.status(409).json({ error: 'Une étape utilisée par un client ne peut pas être supprimée.' });
  }
  res.json({ success: true, stages });
}));

app.get('/api/document-numbering', endpoint(async (req, res) => {
  res.json({ prefixes: await getStorage().getDocumentNumbering() });
}));

app.put('/api/document-numbering', endpoint(async (req, res) => {
  const body = req.body && req.body.prefixes;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return res.status(400).json({ error: 'Préfixes de numérotation invalides.' });
  }
  const prefixes = {};
  for (const type of Object.keys(DEFAULT_PREFIXES)) {
    const prefix = optionalString(body[type], `Préfixe ${type}`, 20).toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9._/-]{0,19}$/.test(prefix)) {
      return res.status(400).json({ error: `Préfixe ${type} invalide.` });
    }
    prefixes[type] = prefix;
  }
  await getStorage().saveDocumentNumbering(prefixes);
  res.json({ success: true, prefixes });
}));

app.post('/api/document-numbers/next', endpoint(async (req, res) => {
  const type = optionalString(req.body?.type, 'Type de document', 32);
  if (!['quote', 'invoice', 'contract', 'specification', 'credit_note'].includes(type)) {
    return res.status(400).json({ error: 'Type de document invalide.' });
  }
  const issueDate = optionalDate(req.body?.date, 'Date du document') || new Date().toISOString().slice(0, 10);
  const preferences = await getSharedApplicationPreferences({});
  const savedConfig = preferences?.documents?.numbering?.[type];
  const legacyPrefixes = type === 'specification' ? await getStorage().getDocumentNumbering() : null;
  const config = savedConfig || {
    prefixEnabled: true,
    prefix: legacyPrefixes?.[type]?.replace(/-$/, '') || ({ quote: 'DEV', invoice: 'FAC', contract: 'CTR', specification: 'CDC', credit_note: 'AVOIR' })[type],
    mode: 'yearly'
  };
  if (config.mode === 'manual') return res.status(409).json({ error: 'Ce type de document utilise une numérotation manuelle.' });
  if (!['sequential', 'yearly', 'fiscal', 'monthly', 'daily', 'random'].includes(config.mode)) {
    return res.status(400).json({ error: 'Mode de numérotation invalide.' });
  }
  const prefix = typeof config.prefix === 'string' ? config.prefix.replace(/[^A-Za-z0-9._/-]/g, '').toUpperCase() : '';
  if (config.prefixEnabled !== false && !prefix) {
    return res.status(400).json({ error: 'Le préfixe est vide alors que son utilisation est activée.' });
  }
  const number = await getStorage().reserveDocumentNumber(type, {
    mode: config.mode,
    prefix,
    prefixEnabled: config.prefixEnabled !== false,
    fiscalYearStartMonth: preferences?.documents?.fiscalYearStartMonth || 1
  }, issueDate);
  res.json({ number, type, issueDate });
}));

app.post('/api/document-numbers/claim', endpoint(async (req, res) => {
  const type = optionalString(req.body?.type, 'Type de document', 32);
  const number = optionalString(req.body?.number, 'Numéro de document', 128).toUpperCase();
  if (!['quote', 'invoice', 'contract', 'specification', 'credit_note'].includes(type) || !number) {
    return res.status(400).json({ error: 'Type ou numéro de document invalide.' });
  }
  const claimed = await getStorage().claimDocumentNumber(type, number);
  if (!claimed) return res.status(409).json({ error: 'Ce numéro est déjà utilisé ou réservé pour ce type de document.' });
  res.json({ success: true, type, number });
}));

app.get('/api/contract-clauses', endpoint(async (req, res) => {
  res.json({ clauses: await getContractClauses() });
}));

app.put('/api/contract-clauses', endpoint(async (req, res) => {
  const clauses = await saveContractClauses(req.body && req.body.clauses);
  res.json({ success: true, clauses });
}));

app.post('/api/contract-clauses', endpoint(async (req, res) => {
  const clauses = await mergeContractClauses(req.body && req.body.clauses);
  res.json({ success: true, clauses });
}));

app.delete('/api/contract-clauses/:id', endpoint(async (req, res) => {
  const id = optionalString(req.params.id, 'Identifiant de clause', 120);
  const clauses = await deleteContractClause(id);
  res.json({ success: true, clauses });
}));

app.get('/api/catalog-items', endpoint(async (_req, res) => {
  const entries = await getStorage().listSettings('catalog.item.');
  res.json({ items: entries.map(({ key, value }) => ({ id: key.slice('catalog.item.'.length), ...value }))
    .sort((left, right) => left.name.localeCompare(right.name, 'fr')) });
}));

app.post('/api/catalog-items', endpoint(async (req, res) => {
  const body = req.body || {};
  const id = optionalString(body.id, 'Identifiant', 80) || `item-${crypto.randomUUID()}`;
  const name = optionalString(body.name, 'Nom', 255);
  const category = optionalString(body.category, 'Catégorie', 120) || 'Général';
  const description = optionalString(body.description, 'Description', 2000);
  const unit = optionalString(body.unit, 'Unité', 32) || 'unité';
  const priceMinor = Number(body.priceMinor);
  const taxPercent = Number(body.taxPercent ?? 0);
  if (!/^[A-Za-z0-9._-]{1,80}$/.test(id) || !name || !Number.isSafeInteger(priceMinor) || priceMinor < 0 ||
      !Number.isFinite(taxPercent) || taxPercent < 0 || taxPercent > 100) {
    return res.status(400).json({ error: 'Nom, prix ou taxe du produit/prestation invalide.' });
  }
  await getStorage().setSetting(`catalog.item.${id}`, { name, category, description, unit, priceMinor, taxPercent });
  const items = (await getStorage().listSettings('catalog.item.')).map(({ key, value }) => ({ id: key.slice('catalog.item.'.length), ...value }));
  res.status(201).json({ success: true, items });
}));

app.delete('/api/catalog-items/:id', endpoint(async (req, res) => {
  const id = optionalString(req.params.id, 'Identifiant', 80);
  const removed = await getStorage().deleteSetting(`catalog.item.${id}`);
  if (!removed) return res.status(404).json({ error: 'Élément du catalogue introuvable.' });
  res.json({ success: true });
}));

app.get('/api/clients', endpoint(async (req, res) => {
  const { rows, total } = await getStorage().listClients({
    q: typeof req.query.q === 'string' ? req.query.q.slice(0, 200) : '',
    type: ['B2B', 'B2C'].includes(req.query.type) ? req.query.type : '',
    isClient: ['0', '1'].includes(req.query.isClient) ? req.query.isClient : '',
    includeArchived: req.query.includeArchived === '1',
    limit: integerQuery(req.query.limit, 500, 500),
    offset: integerQuery(req.query.offset, 0, 100000)
  });
  res.json({ clients: rows, count: total, db: true });
}));

app.get('/api/clients/export.csv', endpoint(async (req, res) => {
  const { rows } = await getStorage().listClients({
    includeArchived: req.query.includeArchived === '1',
    limit: 100000,
    offset: 0
  });
  const columns = ['UC_id', 'type', 'nom', 'prenom', 'mail', 'telephone', 'siret', 'isClient', 'source', 'notes'];
  const csv = [
    columns.map(csvCell).join(','),
    ...rows.map(client => columns.map(column => csvCell(client[column])).join(','))
  ].join('\r\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="clients.csv"');
  res.send(`\uFEFF${csv}`);
}));

app.post('/api/clients/import.csv', endpoint(async (req, res) => {
  const { headers, rows } = parseCsv(req.body && req.body.csv);
  const columns = {
    UC_id: ['uc_id', 'id', 'client_id'],
    type: ['type', 'client_type'],
    nom: ['nom', 'name'],
    prenom: ['prenom', 'first_name'],
    mail: ['mail', 'email'],
    telephone: ['telephone', 'phone'],
    siret: ['siret', 'business_id'],
    isClient: ['isclient', 'is_client'],
    source: ['source'],
    notes: ['notes']
  };
  const indexFor = key => headers.findIndex(header => columns[key].includes(header));
  for (const required of ['UC_id', 'type', 'nom']) {
    if (indexFor(required) < 0) {
      return res.status(400).json({ error: `Colonne CSV obligatoire absente : ${required}.` });
    }
  }
  const stages = await getStorage().listPipelineStages();
  const prospectStage = stages.find(stage => stage.enabled && !stage.isWon && !stage.isLost);
  const wonStage = stages.find(stage => stage.enabled && stage.isWon);
  if (!prospectStage || !wonStage) {
    return res.status(409).json({ error: 'Le pipeline ne comporte pas d’étape active pour chaque statut client.' });
  }
  const clients = [];
  const clientRows = [];
  const errors = [];
  rows.forEach((values, index) => {
    const rowNumber = index + 2;
    if (values.length !== headers.length) {
      errors.push({ row: rowNumber, error: 'Nombre de champs différent de l’en-tête.' });
      return;
    }
    const value = key => {
      const columnIndex = indexFor(key);
      return columnIndex < 0 ? '' : values[columnIndex];
    };
    try {
      const type = value('type').trim().toUpperCase();
      const UC_id = optionalString(value('UC_id'), 'Identifiant client', 128);
      const nom = optionalString(value('nom'), 'Nom client', 255);
      const prenom = optionalString(value('prenom'), 'Prénom', 255);
      const mail = optionalString(value('mail'), 'Adresse e-mail', 320);
      const isClientText = value('isClient').trim().toLowerCase();
      if (!UC_id || !nom || !['B2B', 'B2C'].includes(type)) {
        throw Object.assign(new Error('Identifiant, nom ou type de client invalide.'), { status: 400 });
      }
      if (type === 'B2C' && !prenom) {
        throw Object.assign(new Error('Le prénom est requis pour un client B2C.'), { status: 400 });
      }
      if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
        throw Object.assign(new Error('Adresse e-mail invalide.'), { status: 400 });
      }
      const clientStatus = isClientText === '' || ['0', 'false', 'non'].includes(isClientText)
        ? false
        : ['1', 'true', 'oui'].includes(isClientText);
      if (isClientText && !['0', 'false', 'non', '1', 'true', 'oui'].includes(isClientText)) {
        throw Object.assign(new Error('Statut client invalide.'), { status: 400 });
      }
      clients.push({
        UC_id,
        type,
        nom,
        prenom,
        mail,
        telephone: optionalString(value('telephone'), 'Téléphone', 64),
        siret: optionalString(value('siret'), 'Identifiant entreprise', 64),
        isClient: clientStatus,
        pipelineStage: clientStatus ? wonStage.id : prospectStage.id,
        source: optionalString(value('source'), 'Source', 255),
        notes: optionalString(value('notes'), 'Notes', 10000),
        customFields: {}
      });
      clientRows.push(rowNumber);
    } catch (error) {
      errors.push({ row: rowNumber, error: error.message });
    }
  });

  const existing = await getStorage().listClients({ includeArchived: true, limit: 100000, offset: 0 });
  const knownIds = new Set(existing.rows.map(client => client.UC_id.toLocaleLowerCase()));
  const knownEmails = new Set(existing.rows
    .map(client => String(client.mail || '').trim().toLocaleLowerCase())
    .filter(Boolean));
  const duplicateRows = [];
  const inputIds = new Set();
  const inputEmails = new Set();
  clients.forEach((client, index) => {
    const fields = [];
    const id = client.UC_id.toLocaleLowerCase();
    const email = client.mail.trim().toLocaleLowerCase();
    if (knownIds.has(id) || inputIds.has(id)) fields.push('UC_id');
    if (email && (knownEmails.has(email) || inputEmails.has(email))) fields.push('mail');
    if (fields.length) duplicateRows.push({ row: clientRows[index], fields });
    inputIds.add(id);
    if (email) inputEmails.add(email);
  });
  const report = { validCount: clients.length, errors, duplicates: duplicateRows };
  if (req.body.confirm !== true) return res.json({ ...report, ready: !errors.length && !duplicateRows.length });
  if (errors.length || duplicateRows.length) {
    return res.status(409).json({ error: 'Le fichier contient des erreurs ou des doublons.', ...report });
  }
  if (!clients.length) return res.status(400).json({ error: 'Aucun client à importer.' });
  const imported = await getStorage().importClients(clients);
  res.status(201).json({ success: true, imported });
}));

app.get('/api/clients/:ucId/full', endpoint(async (req, res) => {
  const store = getStorage();
  const client = await store.getClient(req.params.ucId, { includeArchived: false });
  if (!client) return res.status(404).json({ error: 'Client introuvable.' });
  const [documents, projectResult] = await Promise.all([
    store.listDocumentReferences(req.params.ucId),
    store.listProjects({ clientId: req.params.ucId, limit: 200 })
  ]);
  const projects = projectResult.rows.map(mapProject);
  res.json({
    client,
    documents,
    projects,
    meta: { countDocuments: documents.length, countProjects: projects.length }
  });
}));

app.get('/api/clients/:ucId/documents', endpoint(async (req, res) => {
  const documents = await getStorage().listDocumentReferences(req.params.ucId);
  res.json({ documents });
}));

app.post('/api/clients/:ucId/documents', endpoint(async (req, res) => {
  const { type, ref } = req.body || {};
  if (typeof type !== 'string' || !type.trim() || type.length > 32 ||
      typeof ref !== 'string' || !ref.trim() || ref.length > 128) {
    return res.status(400).json({ error: 'Type de document ou référence invalide.' });
  }
  const client = await getStorage().getClient(req.params.ucId, { includeArchived: false });
  if (!client) return res.status(404).json({ error: 'Client introuvable.' });
  await getStorage().createDocumentReference(req.params.ucId, type.trim(), ref.trim());
  res.json({ success: true });
}));

app.get('/api/clients/:ucId/projects', endpoint(async (req, res) => {
  const { rows } = await getStorage().listProjects({ clientId: req.params.ucId, limit: 200 });
  res.json({ projects: rows.map(mapProject) });
}));

app.post('/api/clients/:ucId/projects', endpoint(async (req, res) => {
  const body = req.body || {};
  if (typeof body.projectName !== 'string' || !body.projectName.trim() || body.projectName.length > 255) {
    return res.status(400).json({ error: 'Le nom du projet est obligatoire.' });
  }
  const status = body.status === undefined || body.status === null || body.status === '' ? 0 : Number(body.status);
  if (!Number.isInteger(status) || ![0, 1, 2].includes(status)) {
    return res.status(400).json({ error: 'Statut de projet invalide.' });
  }
  const techRef = optionalString(body.techRef, 'Référence technique', 255);
  const devisRef = optionalString(body.devisRef, 'Référence de devis', 255);
  const contratRef = optionalString(body.contratRef, 'Référence de contrat', 255);
  const client = await getStorage().getClient(req.params.ucId, { includeArchived: false });
  if (!client) return res.status(404).json({ error: 'Client introuvable.' });
  const id = await getStorage().createProject(req.params.ucId, {
    projectName: body.projectName.trim(),
    techRef,
    devisRef,
    contratRef,
    status
  });
  res.status(201).json({ success: true, id });
}));

app.get('/api/clients/:ucId', endpoint(async (req, res) => {
  const client = await getStorage().getClient(req.params.ucId, { includeArchived: false });
  if (!client) return res.status(404).json({ error: 'Client introuvable.' });
  res.json({ client });
}));

app.post('/api/clients/:ucId/contacts', endpoint(async (req, res) => {
  const body = req.body || {};
  const firstName = optionalString(body.firstName, 'Prénom du contact', 255);
  const lastName = optionalString(body.lastName, 'Nom du contact', 255);
  if (!firstName && !lastName) return res.status(400).json({ error: 'Le nom du contact est requis.' });
  if (body.isPrimary !== undefined && typeof body.isPrimary !== 'boolean') {
    return res.status(400).json({ error: 'Le statut de contact principal est invalide.' });
  }
  const store = getStorage();
  if (!(await store.getClient(req.params.ucId, { includeArchived: false }))) {
    return res.status(404).json({ error: 'Client introuvable.' });
  }
  const id = await store.createContact(req.params.ucId, {
    firstName,
    lastName,
    role: optionalString(body.role, 'Fonction du contact', 255),
    email: optionalString(body.email, 'E-mail du contact', 320),
    phone: optionalString(body.phone, 'Téléphone du contact', 64),
    isPrimary: body.isPrimary === true
  });
  res.status(201).json({ success: true, id });
}));

app.delete('/api/clients/:ucId/contacts/:contactId', endpoint(async (req, res) => {
  const deleted = await getStorage().deleteContact(req.params.ucId, req.params.contactId);
  if (!deleted) return res.status(404).json({ error: 'Contact introuvable.' });
  res.json({ success: true });
}));

app.post('/api/clients/:ucId/addresses', endpoint(async (req, res) => {
  const body = req.body || {};
  const street = optionalString(body.street, 'Adresse', 500);
  if (!street) return res.status(400).json({ error: 'L’adresse est requise.' });
  if (body.isPrimary !== undefined && typeof body.isPrimary !== 'boolean') {
    return res.status(400).json({ error: 'Le statut d’adresse principale est invalide.' });
  }
  const store = getStorage();
  if (!(await store.getClient(req.params.ucId, { includeArchived: false }))) {
    return res.status(404).json({ error: 'Client introuvable.' });
  }
  const id = await store.createAddress(req.params.ucId, {
    label: optionalString(body.label, 'Libellé d’adresse', 100),
    street,
    postalCode: optionalString(body.postalCode, 'Code postal', 32),
    city: optionalString(body.city, 'Ville', 255),
    region: optionalString(body.region, 'Région', 255),
    countryCode: optionalString(body.countryCode || 'FR', 'Code pays', 2),
    isPrimary: body.isPrimary === true
  });
  res.status(201).json({ success: true, id });
}));

app.delete('/api/clients/:ucId/addresses/:addressId', endpoint(async (req, res) => {
  const deleted = await getStorage().deleteAddress(req.params.ucId, req.params.addressId);
  if (!deleted) return res.status(404).json({ error: 'Adresse introuvable.' });
  res.json({ success: true });
}));

app.patch('/api/clients/:ucId/status', endpoint(async (req, res) => {
  const { isClient } = req.body || {};
  if (!isClientFlag(isClient)) {
    return res.status(400).json({ error: 'isClient invalide.' });
  }
  const store = getStorage();
  const value = Number(isClient) === 1;
  const stages = await store.listPipelineStages();
  const stage = value
    ? stages.find(item => item.enabled && item.isWon)
    : stages.find(item => item.enabled && !item.isWon && !item.isLost);
  if (!stage) return res.status(409).json({ error: 'Aucune étape commerciale correspondante n’est configurée.' });
  const updated = await store.updateClient(req.params.ucId, { isClient: value, pipelineStage: stage.id });
  if (!updated) return res.status(404).json({ error: 'Client introuvable.' });
  res.json({ success: true, isClient: Number(value), pipelineStage: stage.id });
}));

app.patch('/api/clients/:ucId/pipeline', endpoint(async (req, res) => {
  const stageId = optionalString(req.body && req.body.stageId, 'Étape commerciale', 64);
  const store = getStorage();
  const stage = (await store.listPipelineStages()).find(item => item.id === stageId && item.enabled);
  if (!stage) return res.status(400).json({ error: 'Étape commerciale indisponible.' });
  const patch = { pipelineStage: stage.id, isClient: stage.isWon };
  if (req.body.source !== undefined) patch.source = optionalString(req.body.source, 'Source', 255);
  if (req.body.notes !== undefined) patch.notes = optionalString(req.body.notes, 'Notes', 10000);
  const updated = await store.updateClient(req.params.ucId, patch);
  if (!updated) return res.status(404).json({ error: 'Client introuvable.' });
  res.json({ success: true, pipelineStage: stage.id, isClient: Number(stage.isWon) });
}));

app.post('/api/clients', endpoint(async (req, res) => {
  const body = req.body || {};
  const UC_id = optionalString(body.UC_id, 'Identifiant client', 128);
  const nom = optionalString(body.nom, 'Nom client', 255);
  if (!UC_id || !nom) {
    return res.status(400).json({ error: 'Identifiant et nom du client requis.' });
  }
  if (!['B2B', 'B2C'].includes(body.type)) return res.status(400).json({ error: 'Type de client invalide.' });
  const prenom = optionalString(body.prenom, 'Prénom', 255);
  if (body.type === 'B2C' && !prenom) {
    return res.status(400).json({ error: 'Prénom requis pour un client B2C.' });
  }
  if (body.isClient !== undefined && !isClientFlag(body.isClient)) {
    return res.status(400).json({ error: 'Statut client invalide.' });
  }
  const store = getStorage();
  const isClient = body.isClient === undefined ? false : Number(body.isClient) === 1;
  const stages = await store.listPipelineStages();
  const defaultStage = isClient
    ? stages.find(stage => stage.enabled && stage.isWon)
    : stages.find(stage => stage.enabled && !stage.isWon && !stage.isLost);
  const pipelineStage = optionalString(body.pipelineStage, 'Étape commerciale', 64) || defaultStage?.id;
  const selectedStage = stages.find(stage => stage.id === pipelineStage && stage.enabled);
  if (!selectedStage) return res.status(400).json({ error: 'Étape commerciale indisponible.' });
  if (selectedStage.isWon !== isClient) {
    return res.status(400).json({ error: 'Le statut client doit correspondre à l’étape gagnée du pipeline.' });
  }
  await store.createClient({
    UC_id,
    type: body.type,
    nom,
    prenom,
    siret: optionalString(body.siret, 'SIRET', 64),
    telephone: optionalString(body.telephone, 'Téléphone', 64),
    mail: optionalString(body.mail, 'Adresse e-mail', 320),
    adresse: optionalString(body.adresse, 'Adresse', 500),
    address: body.adresse ? { street: optionalString(body.adresse, 'Adresse', 500), isPrimary: true } : undefined,
    isClient,
    pipelineStage,
    source: optionalString(body.source, 'Source', 255),
    notes: optionalString(body.notes, 'Notes', 10000)
  });
  res.json({ success: true, UC_id });
}));

app.put('/api/clients/:ucId', endpoint(async (req, res) => {
  const body = req.body || {};
  const nom = optionalString(body.nom, 'Nom client', 255);
  if (!nom) {
    return res.status(400).json({ error: 'Le nom est requis.' });
  }
  const store = getStorage();
  const client = await store.getClient(req.params.ucId, { includeArchived: false });
  if (!client) return res.status(404).json({ error: 'Client introuvable.' });
  if (client.type === 'B2C' && typeof body.prenom !== 'string') {
    return res.status(400).json({ error: 'Prénom requis pour un client B2C.' });
  }
  await store.updateClient(req.params.ucId, {
    nom,
    prenom: optionalString(body.prenom, 'Prénom', 255),
    telephone: optionalString(body.telephone, 'Téléphone', 64),
    mail: optionalString(body.mail, 'Adresse e-mail', 320),
    siret: optionalString(body.siret, 'SIRET', 64),
    adresse: optionalString(body.adresse, 'Adresse', 500)
  });
  res.json({ success: true, message: 'Client modifié.' });
}));

app.get('/api/clients/:ucId/files', endpoint(async (req, res) => {
  const files = await getStorage().listFiles({ clientId: req.params.ucId, limit: 500 });
  res.json({ files });
}));

async function savePdf(store, clientId, body) {
  if (typeof body.ref !== 'string' || !body.ref.trim() || body.ref.length > 128) {
    throw Object.assign(new Error('Référence de fichier invalide.'), { status: 400 });
  }
  const content = decodePdfUpload(body.dataBase64, body.mime, body.filename);
  const hash = crypto.createHash('sha256').update(content).digest('hex');
  const duplicate = await store.findDuplicateFile(hash);
  if (duplicate) {
    throw Object.assign(new Error(`Fichier identique déjà stocké avec la référence : ${duplicate.ref}`), { status: 409 });
  }
  await store.storeFile({
    ref: body.ref.trim(),
    clientId,
    filename: safeFilename(body.filename),
    documentType: typeof body.documentType === 'string' ? body.documentType.slice(0, 32) : 'AUTRE',
    hash,
    content
  });
  return { ref: body.ref.trim(), size: content.length, hash };
}

app.post('/api/clients/:ucId/files', endpoint(async (req, res) => {
  const store = getStorage();
  const client = await store.getClient(req.params.ucId, { includeArchived: false });
  if (!client) return res.status(404).json({ error: 'Client introuvable.' });
  const result = await savePdf(store, req.params.ucId, req.body || {});
  res.json({ success: true, ...result });
}));

async function saveGeneratedPdf({ clientId, projectId, documentType, reference, filename, content }) {
  if (typeof clientId !== 'string' || !clientId.trim() || clientId.length > 128) {
    throw Object.assign(new Error('Client associé invalide.'), { status: 400 });
  }
  const normalizedType = typeof documentType === 'string' ? documentType.trim().toUpperCase() : '';
  if (!['DEVIS', 'FACTURE', 'CONTRAT', 'CAHIER_DES_CHARGES'].includes(normalizedType)) {
    throw Object.assign(new Error('Type de document invalide.'), { status: 400 });
  }
  if (typeof reference !== 'string' || !/^[a-z0-9_-]{1,128}$/i.test(reference.trim())) {
    throw Object.assign(new Error('Référence de document invalide.'), { status: 400 });
  }
  if (!Buffer.isBuffer(content) || content.length > MAX_PDF_SIZE ||
      content.length < 5 || content.subarray(0, 5).toString('ascii') !== '%PDF-') {
    throw Object.assign(new Error('Le PDF généré est vide, invalide ou dépasse 8 Mo.'), { status: 415 });
  }

  const store = getStorage();
  const normalizedClientId = clientId.trim();
  const normalizedReference = reference.trim();
  const client = await store.getClient(normalizedClientId, { includeArchived: false });
  if (!client) throw Object.assign(new Error('Client introuvable.'), { status: 404 });
  if (projectId !== undefined) {
    if (typeof projectId !== 'string' || projectId.length > 64) {
      throw Object.assign(new Error('Projet associé invalide.'), { status: 400 });
    }
    const project = await store.getProject(projectId, { includeArchived: false });
    if (!project || (project.clientId || project.UC_id) !== normalizedClientId) {
      throw Object.assign(new Error('Le projet ne dépend pas du client choisi.'), { status: 400 });
    }
  }

  const fileRef = `GEN-${crypto.randomUUID()}`;
  const result = await savePdf(store, normalizedClientId, {
    ref: fileRef,
    filename,
    documentType: normalizedType,
    mime: 'application/pdf',
    dataBase64: content.toString('base64')
  });
  try {
    await store.createDocumentReference(normalizedClientId, normalizedType, normalizedReference);
    if (projectId) {
      const projectField = normalizedType === 'DEVIS' ? 'devisRef'
        : normalizedType === 'CONTRAT' ? 'contratRef'
          : normalizedType === 'CAHIER_DES_CHARGES' ? 'techRef' : '';
      if (projectField) await store.updateProject(projectId, { [projectField]: normalizedReference });
    }
  } catch (error) {
    try {
      await store.deleteFile(fileRef);
    } catch (cleanupError) {
      error.cleanupError = cleanupError;
    }
    if (['ER_DUP_ENTRY', 'SQLITE_CONSTRAINT_UNIQUE', 'SQLITE_CONSTRAINT_PRIMARYKEY'].includes(error.code) &&
        !Number.isInteger(error.status)) error.status = 409;
    throw error;
  }
  return {
    success: true,
    fileRef: result.ref,
    documentType: normalizedType,
    documentReference: normalizedReference
  };
}

app.get('/api/projects', endpoint(async (req, res) => {
  const { rows, total } = await getStorage().listProjects({
    q: typeof req.query.q === 'string' ? req.query.q.slice(0, 200) : '',
    status: ['0', '1', '2'].includes(req.query.status) ? req.query.status : '',
    includeArchived: req.query.includeArchived === '1',
    limit: integerQuery(req.query.limit, 100, 500),
    offset: integerQuery(req.query.offset, 0, 100000)
  });
  res.json({ projects: rows.map(mapProject), count: total });
}));

app.patch('/api/projects/:id', endpoint(async (req, res) => {
  const body = req.body || {};
  if (body.status !== undefined && ![0, 1, 2, '0', '1', '2'].includes(body.status)) {
    return res.status(400).json({ error: 'Statut de projet invalide.' });
  }
  const updated = await getStorage().updateProject(req.params.id, body);
  if (!updated) return res.status(404).json({ error: 'Projet introuvable.' });
  res.json({ success: true });
}));

app.delete('/api/projects/:id', endpoint(async (req, res) => {
  const archived = await getStorage().archiveProject(req.params.id);
  if (!archived) return res.status(404).json({ error: 'Projet introuvable.' });
  res.json({ success: true, archived: true });
}));

app.post('/api/projects/:id/restore', endpoint(async (req, res) => {
  const restored = await getStorage().restoreProject(req.params.id);
  if (!restored) return res.status(404).json({ error: 'Projet archivé introuvable.' });
  res.json({ success: true });
}));

app.get('/api/tasks', endpoint(async (req, res) => {
  const { rows, total } = await getStorage().listTasks({
    clientId: typeof req.query.clientId === 'string' ? req.query.clientId : '',
    projectId: typeof req.query.projectId === 'string' ? req.query.projectId : '',
    status: ['open', 'in_progress', 'completed', 'cancelled'].includes(req.query.status) ? req.query.status : '',
    limit: integerQuery(req.query.limit, 100, 500),
    offset: integerQuery(req.query.offset, 0, 100000)
  });
  res.json({ tasks: rows, count: total });
}));

app.post('/api/tasks', endpoint(async (req, res) => {
  const body = req.body || {};
  const title = optionalString(body.title, 'Titre de tâche', 255);
  if (!title) return res.status(400).json({ error: 'Le titre de la tâche est requis.' });
  const status = body.status || 'open';
  const priority = body.priority || 'normal';
  if (!['open', 'in_progress', 'completed', 'cancelled'].includes(status)) {
    return res.status(400).json({ error: 'Statut de tâche invalide.' });
  }
  if (!['low', 'normal', 'high', 'urgent'].includes(priority)) {
    return res.status(400).json({ error: 'Priorité de tâche invalide.' });
  }
  const store = getStorage();
  const clientId = optionalString(body.clientId, 'Identifiant client', 128);
  const projectId = optionalString(body.projectId, 'Identifiant projet', 64);
  if (clientId && !(await store.getClient(clientId, { includeArchived: false }))) {
    return res.status(404).json({ error: 'Client introuvable.' });
  }
  if (projectId && !(await store.getProject(projectId, { includeArchived: false }))) {
    return res.status(404).json({ error: 'Projet introuvable.' });
  }
  const id = await store.createTask({
    clientId,
    projectId,
    title,
    description: optionalString(body.description, 'Description de tâche', 5000),
    status,
    priority,
    dueAt: optionalDateTime(body.dueAt, 'Échéance')
  });
  res.status(201).json({ success: true, id });
}));

app.patch('/api/tasks/:id', endpoint(async (req, res) => {
  const body = req.body || {};
  const patch = {};
  if (body.status !== undefined) {
    if (!['open', 'in_progress', 'completed', 'cancelled'].includes(body.status)) {
      return res.status(400).json({ error: 'Statut de tâche invalide.' });
    }
    patch.status = body.status;
  }
  if (body.priority !== undefined) {
    if (!['low', 'normal', 'high', 'urgent'].includes(body.priority)) {
      return res.status(400).json({ error: 'Priorité de tâche invalide.' });
    }
    patch.priority = body.priority;
  }
  if (body.dueAt !== undefined) patch.dueAt = optionalDateTime(body.dueAt, 'Échéance');
  if (!Object.keys(patch).length) return res.status(400).json({ error: 'Aucune modification fournie.' });
  const updated = await getStorage().updateTask(req.params.id, patch);
  if (!updated) return res.status(404).json({ error: 'Tâche introuvable.' });
  res.json({ success: true });
}));

app.get('/api/activities', endpoint(async (req, res) => {
  const { rows, total } = await getStorage().listActivities({
    clientId: typeof req.query.clientId === 'string' ? req.query.clientId : '',
    projectId: typeof req.query.projectId === 'string' ? req.query.projectId : '',
    limit: integerQuery(req.query.limit, 100, 500),
    offset: integerQuery(req.query.offset, 0, 100000)
  });
  res.json({ activities: rows, count: total });
}));

app.post('/api/activities', endpoint(async (req, res) => {
  const body = req.body || {};
  const title = optionalString(body.title, 'Titre d’activité', 255);
  if (!title) return res.status(400).json({ error: 'Le titre de l’activité est requis.' });
  const type = body.type || 'note';
  if (!['note', 'call', 'email', 'meeting', 'other'].includes(type)) {
    return res.status(400).json({ error: 'Type d’activité invalide.' });
  }
  const store = getStorage();
  const clientId = optionalString(body.clientId, 'Identifiant client', 128);
  const projectId = optionalString(body.projectId, 'Identifiant projet', 64);
  if (clientId && !(await store.getClient(clientId, { includeArchived: false }))) {
    return res.status(404).json({ error: 'Client introuvable.' });
  }
  if (projectId) {
    if (!(await store.getProject(projectId, { includeArchived: false }))) {
      return res.status(404).json({ error: 'Projet introuvable.' });
    }
  }
  const id = await store.createActivity({
    clientId,
    projectId,
    type,
    title,
    description: optionalString(body.description, 'Description d’activité', 5000),
    occurredAt: optionalDateTime(body.occurredAt, 'Date d’activité')
  });
  res.status(201).json({ success: true, id });
}));

app.get('/api/documents/all', endpoint(async (req, res) => {
  const documents = await getStorage().listAllDocumentReferences({ limit: 500 });
  res.json({ documents });
}));

app.get('/api/documents', endpoint(async (req, res) => {
  const { rows, total } = await getStorage().listDocuments({
    clientId: typeof req.query.clientId === 'string' ? req.query.clientId.slice(0, 128) : '',
    projectId: typeof req.query.projectId === 'string' ? req.query.projectId.slice(0, 64) : '',
    type: ['quote', 'invoice', 'contract', 'specification', 'credit_note'].includes(req.query.type) ? req.query.type : '',
    status: ['draft', 'issued', 'paid'].includes(req.query.status) ? req.query.status : '',
    limit: integerQuery(req.query.limit, 100, 500),
    offset: integerQuery(req.query.offset, 0, 100000)
  });
  res.json({ documents: rows, count: total });
}));

app.post('/api/documents', endpoint(async (req, res) => {
  const store = getStorage();
  const input = await documentInput(req.body, store);
  const id = await store.createDocument(input);
  res.status(201).json({ success: true, id });
}));

app.get('/api/documents/:id', endpoint(async (req, res) => {
  const document = await getStorage().getDocument(req.params.id);
  if (!document) return res.status(404).json({ error: 'Document introuvable.' });
  const totalMinor = calculateDocumentTotalMinor(document.lines);
  const paidMinor = document.payments
    .filter(payment => payment.status === 'paid')
    .reduce((sum, payment) => sum + BigInt(payment.amountMinor), 0n);
  res.json({
    document: {
      ...document,
      totalMinor,
      paidMinor: Number(paidMinor),
      outstandingMinor: Math.max(0, totalMinor - Number(paidMinor))
    }
  });
}));

app.post('/api/documents/:id/issue', endpoint(async (req, res) => {
  if (!req.body || req.body.confirm !== true) {
    return res.status(400).json({ error: 'Confirmez l’émission définitive du document.' });
  }
  const store = getStorage();
  const current = await store.getDocument(req.params.id);
  if (!current) return res.status(404).json({ error: 'Document introuvable.' });
  if (current.status !== 'draft') return res.status(409).json({ error: 'Seul un brouillon peut être émis.' });
  if (!current.lines.length || (current.type === 'invoice' && calculateDocumentTotalMinor(current.lines) <= 0)) {
    return res.status(400).json({ error: 'Ajoutez des lignes et un montant avant l’émission.' });
  }
  const preferences = await getSharedApplicationPreferences({});
  const config = preferences?.documents?.numbering?.[current.type] || {};
  const issueDate = current.issueDate || new Date().toISOString().slice(0, 10);
  let number;
  if (config.mode === 'manual') {
    number = String(req.body.number || '').trim();
    const prefix = config.prefixEnabled === false ? '' : String(config.prefix || '').trim().toUpperCase();
    if (!number || (prefix && ![prefix, `${prefix}-`].some(value => number.toUpperCase() === value || number.toUpperCase().startsWith(`${value}-`)))) {
      return res.status(400).json({ error: prefix ? `Saisissez un numéro commençant par ${prefix}.` : 'Saisissez le numéro à attribuer.' });
    }
    if (!(await store.claimDocumentNumber(current.type, number))) {
      return res.status(409).json({ error: 'Ce numéro est déjà utilisé.' });
    }
  } else {
    if (config.mode && !['sequential', 'yearly', 'fiscal', 'monthly', 'daily', 'random'].includes(config.mode)) {
      return res.status(400).json({ error: 'Mode de numérotation invalide.' });
    }
    const legacy = await store.getDocumentNumbering();
    const mode = config.mode || 'yearly';
    const prefix = config.prefix ?? String(legacy[current.type] || DEFAULT_PREFIXES[current.type] || '').replace(/-$/, '');
    number = await store.reserveDocumentNumber(current.type, {
      mode, prefix,
      prefixEnabled: config.prefixEnabled !== false,
      fiscalYearStartMonth: preferences?.documents?.fiscalYearStartMonth || 1
    }, issueDate);
  }
  const result = await store.issueDocument(req.params.id, number);
  if (result.notFound) return res.status(404).json({ error: 'Document introuvable.' });
  if (result.locked) return res.status(409).json({ error: 'Seul un brouillon peut être émis.' });
  if (result.empty) return res.status(400).json({ error: 'Ajoutez des lignes et un montant avant l’émission.' });
  if (result.conflict) return res.status(409).json({ error: 'Le numéro a déjà été attribué à un autre document.' });
  res.json({ success: true, ...result });
}));

app.post('/api/documents/:id/payments', endpoint(async (req, res) => {
  const body = req.body || {};
  const amountMinor = Number(body.amountMinor);
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) {
    return res.status(400).json({ error: 'Le montant du paiement est invalide.' });
  }
  const result = await getStorage().createPayment(req.params.id, {
    amountMinor,
    paidAt: optionalDateTime(body.paidAt, 'Date du paiement'),
    method: optionalString(body.method, 'Mode de paiement', 64),
    reference: optionalString(body.reference, 'Référence de paiement', 128)
  });
  if (result.notFound) return res.status(404).json({ error: 'Facture introuvable.' });
  if (result.locked) return res.status(409).json({ error: 'Un paiement ne peut être enregistré que sur une facture émise.' });
  if (result.exceedsBalance) return res.status(409).json({ error: 'Le paiement dépasse le solde de la facture.' });
  res.status(201).json({ success: true, ...result });
}));

app.post('/api/documents/:id/credit-notes', endpoint(async (req, res) => {
  const store = getStorage();
  const original = await store.getDocument(req.params.id);
  if (!original) return res.status(404).json({ error: 'Facture d’origine introuvable.' });
  if (original.type !== 'invoice' || !['issued', 'paid'].includes(original.status)) {
    return res.status(409).json({ error: 'Un avoir ne peut être créé que depuis une facture émise.' });
  }
  const id = await store.createDocument({
    type: 'credit_note', clientId: original.clientId, projectId: original.projectId,
    jurisdiction: original.jurisdiction, currency: original.currency, locale: original.locale,
    issueDate: new Date().toISOString().slice(0, 10), dueDate: null,
    payload: { title: `Avoir lié à ${original.number || original.id}`, sourceDocumentId: original.id, sourceNumber: original.number || '' },
    lines: original.lines.map(({ description, unit, quantity, unitPriceMinor, discountPercent, taxPercent }) => ({
      description, unit, quantity, unitPriceMinor, discountPercent, taxPercent
    }))
  });
  res.status(201).json({ success: true, id, sourceDocumentId: original.id });
}));

app.put('/api/documents/:id', endpoint(async (req, res) => {
  const store = getStorage();
  const input = await documentInput(req.body, store, true);
  const result = await store.updateDocument(req.params.id, input);
  if (result.notFound) return res.status(404).json({ error: 'Document introuvable.' });
  if (result.locked) return res.status(409).json({ error: 'Seuls les brouillons peuvent être modifiés.' });
  if (result.conflict) return res.status(409).json({ error: 'Le brouillon a été modifié. Rechargez-le avant de réessayer.' });
  res.json({ success: true, version: result.version });
}));

app.get('/api/files/all', endpoint(async (req, res) => {
  const store = getStorage();
  const files = await store.listFiles({ limit: 500 });
  const clients = await store.listClients({ includeArchived: true, limit: 500 });
  const names = new Map(clients.rows.map(client => [client.UC_id, client.nom]));
  res.json({
    files: files.map(file => ({
      ...file,
      clientName: file.UC_id ? `Client : ${names.get(file.UC_id) || file.UC_id}` : 'Document global'
    }))
  });
}));

app.post('/api/files/global', endpoint(async (req, res) => {
  const result = await savePdf(getStorage(), null, req.body || {});
  res.json({ success: true, ...result });
}));

app.get('/api/files/:ref', endpoint(async (req, res) => {
  const file = await getStorage().getFile(req.params.ref);
  if (!file) return res.status(404).json({ error: 'Fichier introuvable.' });
  res.setHeader('Content-Type', file.mime === 'application/pdf' ? 'application/pdf' : 'application/octet-stream');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `inline; filename="${safeFilename(file.filename)}"`);
  res.send(file.content);
}));

app.delete('/api/documents/:id', endpoint(async (req, res) => {
  const deleted = await getStorage().deleteDocumentReference(req.params.id);
  if (!deleted) return res.status(404).json({ error: 'Document introuvable.' });
  res.json({ success: true });
}));

app.delete('/api/files/:ref', endpoint(async (req, res) => {
  const deleted = await getStorage().deleteFile(req.params.ref);
  if (!deleted) return res.status(404).json({ error: 'Fichier introuvable.' });
  res.json({ success: true });
}));

app.post('/api/clients/:ucId/restore', endpoint(async (req, res) => {
  const restored = await getStorage().restoreClient(req.params.ucId);
  if (!restored) return res.status(404).json({ error: 'Client archivé introuvable.' });
  res.json({ success: true });
}));

app.delete('/api/clients/:ucId/permanent', endpoint(async (req, res) => {
  const id = req.params.ucId;
  if (req.body?.confirmation !== id) {
    return res.status(400).json({ error: 'Confirmation explicite requise.' });
  }
  const deleted = await getStorage().permanentlyDeleteClient(id);
  if (!deleted) return res.status(404).json({ error: 'Client introuvable.' });
  res.json({ success: true, permanentlyDeleted: true });
}));

app.delete('/api/clients/:ucId', endpoint(async (req, res) => {
  const store = getStorage();
  const id = req.params.ucId;
  const client = await store.getClient(id, { includeArchived: true });
  if (!client) return res.status(404).json({ error: 'Client introuvable.' });
  const dryRun = req.query.dryRun === '1' || req.query.dryRun === 'true';
  const [projects, documents, files] = await Promise.all([
    store.listProjects({ clientId: id, limit: 500, includeArchived: true }),
    store.listDocumentReferences(id),
    store.listFiles({ clientId: id, limit: 500 })
  ]);
  if (dryRun) {
    return res.json({
      dryRun: true,
      existsB2B: client.type === 'B2B',
      existsB2C: client.type === 'B2C',
      toDelete: {
        files: files.length,
        documentReferences: documents.length,
        projects: projects.total,
        clientRows: 1
      }
    });
  }
  const archived = await store.archiveClient(id);
  if (!archived) return res.status(404).json({ error: 'Client introuvable ou déjà archivé.' });
  res.json({ success: true, archived: true, preserved: { files: files.length, documents: documents.length, projects: projects.total } });
}));

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const status = Number.isInteger(error.status) ? error.status : error.code === 'ER_DUP_ENTRY' ? 409 : 500;
  console.error('[API] Requête échouée', { status, code: error.code });
  const message = status >= 500 ? 'Une erreur serveur est survenue.' : error.message;
  res.status(status).json({ error: message });
});

async function start(options = {}) {
  if (serverInstance) {
    const address = serverInstance.address();
    return { port: address.port, token: apiToken };
  }
  storageDirectory = options.dataDirectory || process.env.CRM_DATA_DIR || storageDirectory;
  const profile = options.profile || profileFromEnvironment();
  try {
    await configureStorage(profile, storageDirectory);
  } catch (error) {
    storageError = error;
    storage = null;
    storageError = safeStorageError(error);
    console.error('[STORAGE] Initialisation impossible', { code: error.code, error: storageError });
  }
  apiToken = crypto.randomBytes(32).toString('hex');
  return new Promise((resolve, reject) => {
    const instance = app.listen(0, '127.0.0.1', () => {
      serverInstance = instance;
      resolve({ port: instance.address().port, token: apiToken });
    });
    instance.once('error', reject);
  });
}

async function stop() {
  const instance = serverInstance;
  serverInstance = null;
  if (instance) {
    await new Promise((resolve, reject) => {
      instance.close(error => error ? reject(error) : resolve());
    });
  }
  const currentStore = storage;
  storage = null;
  storageProfile = null;
  if (currentStore) await currentStore.close();
  apiToken = null;
}

module.exports = {
  start,
  stop,
  configureStorage,
  testStorage,
  getStorageStatus,
  getSharedApplicationPreferences,
  initializeSharedApplicationPreferences,
  saveSharedApplicationPreferences,
  getContractClauses,
  exportData,
  importData,
  transferStorage,
  safeStorageError,
  decodePdfUpload,
  saveGeneratedPdf
};
