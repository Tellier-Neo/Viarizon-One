const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { DEFAULT_PREFIXES, formatDocumentNumber, formatConfiguredDocumentNumber, calculateDocumentTotalMinor } = require('./document-numbering');

const EMPTY_STATE = () => ({
  schemaVersion: 1,
  clients: [],
  contacts: [],
  addresses: [],
  projects: [],
  documentReferences: [],
  files: [],
  documents: [],
  documentLines: [],
  payments: [],
  activities: [],
  tasks: [],
  settings: {},
  sequences: {},
  pipelineStages: [
    { id: 'new', name: 'Nouveau', position: 0, isWon: false, isLost: false, enabled: true },
    { id: 'qualified', name: 'Qualifié', position: 1, isWon: false, isLost: false, enabled: true },
    { id: 'proposal', name: 'Proposition', position: 2, isWon: false, isLost: false, enabled: true },
    { id: 'won', name: 'Gagné', position: 3, isWon: true, isLost: false, enabled: true },
    { id: 'lost', name: 'Perdu', position: 4, isWon: false, isLost: true, enabled: true }
  ]
});

class JsonStore {
  constructor(filePath) {
    this.filePath = path.resolve(filePath);
    this.lockPath = `${this.filePath}.lock`;
  }

  async initialize() {
    await fs.promises.mkdir(path.dirname(this.filePath), { recursive: true });
    try {
      await fs.promises.access(this.filePath, fs.constants.F_OK);
      const state = await this.readState();
      validateState(state);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      await this.writeState(EMPTY_STATE());
    }
  }

  async readState() {
    let text;
    try {
      text = await fs.promises.readFile(this.filePath, 'utf8');
    } catch (error) {
      throw new Error(`Impossible de lire le stockage JSON : ${error.message}`, { cause: error });
    }
    let state;
    try {
      state = JSON.parse(text);
    } catch (error) {
      throw new Error('Le fichier de stockage JSON est invalide.', { cause: error });
    }
    validateState(state);
    return state;
  }

  async writeState(state) {
    validateState(state);
    const temporaryPath = `${this.filePath}.${crypto.randomUUID()}.tmp`;
    let handle;
    try {
      handle = await fs.promises.open(temporaryPath, 'wx', 0o600);
      await handle.writeFile(JSON.stringify(state), 'utf8');
      await handle.sync();
      await handle.close();
      handle = null;
      await fs.promises.rename(temporaryPath, this.filePath);
    } catch (error) {
      if (handle) await handle.close();
      await fs.promises.rm(temporaryPath, { force: true });
      throw new Error(`Impossible d’écrire le stockage JSON : ${error.message}`, { cause: error });
    }
  }

  async withLock(callback) {
    const started = Date.now();
    let lockHandle;
    while (!lockHandle) {
      try {
        lockHandle = await fs.promises.open(this.lockPath, 'wx', 0o600);
        await lockHandle.writeFile(JSON.stringify({ pid: process.pid, createdAt: Date.now() }));
      } catch (error) {
        if (error.code !== 'EEXIST') throw error;
        try {
          const lock = JSON.parse(await fs.promises.readFile(this.lockPath, 'utf8'));
          if (Date.now() - lock.createdAt > 60000) {
            await fs.promises.rm(this.lockPath, { force: true });
            continue;
          }
        } catch (readError) {
          if (readError.code === 'ENOENT') continue;
          if (readError instanceof SyntaxError) {
            await fs.promises.rm(this.lockPath, { force: true });
            continue;
          }
          throw readError;
        }
        if (Date.now() - started > 10000) {
          throw new Error('Le stockage JSON est utilisé par une autre instance.');
        }
        await new Promise(resolve => setTimeout(resolve, 50));
      }
    }

    try {
      return await callback();
    } finally {
      await lockHandle.close();
      await fs.promises.rm(this.lockPath, { force: true });
    }
  }

  async mutate(callback) {
    return this.withLock(async () => {
      const state = await this.readState();
      const result = await callback(state);
      await this.writeState(state);
      return result;
    });
  }

  async health() {
    await this.readState();
    return { connected: true, engine: 'json' };
  }

  async dashboardSummary() {
    const state = await this.readState();
    const now = new Date();
    const nowIso = now.toISOString();
    const today = nowIso.slice(0, 10);
    const activeClients = state.clients.filter(client => !client.archivedAt);
    const clients = activeClients.filter(client => client.isClient);
    const projects = state.projects.filter(project => !project.archivedAt);
    const activeTasks = state.tasks.filter(task => ['open', 'in_progress'].includes(task.status));
    const dueTasks = activeTasks.filter(task => task.dueAt).sort((a, b) => a.dueAt.localeCompare(b.dueAt));
    const clientNames = new Map(state.clients.map(client => [client.UC_id, client.nom]));
    const taskSummary = task => ({
      id: task.id,
      title: task.title,
      dueAt: task.dueAt,
      status: task.status,
      priority: task.priority,
      clientName: clientNames.get(task.clientId) || ''
    });
    const overdueInvoices = state.documents.filter(document =>
      document.type === 'invoice' && document.status === 'issued' && document.dueDate && document.dueDate < today
    ).length;
    return {
      clients: clients.length,
      prospects: activeClients.filter(client => !client.isClient).length,
      activeProjects: projects.filter(project => Number(project.status) === 0).length,
      openTasks: activeTasks.length,
      overdueTasks: dueTasks.filter(task => task.dueAt < nowIso).length,
      overdueInvoices,
      draftDocuments: state.documents.filter(document => document.status === 'draft' && !document.archivedAt).length,
      overdueTaskList: dueTasks.filter(task => task.dueAt < nowIso).slice(0, 8).map(taskSummary),
      upcomingTasks: dueTasks.filter(task => task.dueAt >= nowIso).slice(0, 8).map(taskSummary)
    };
  }

  async isEmpty() {
    const state = await this.readState();
    return isStateEmpty(state);
  }

  async exportData() {
    return this.readState();
  }

  async listPipelineStages() {
    const state = await this.readState();
    return [...state.pipelineStages].sort((a, b) => a.position - b.position);
  }

  async savePipelineStages(stages) {
    return this.mutate(state => {
      const ids = new Set(stages.map(stage => stage.id));
      if (state.clients.some(client => client.pipelineStage && !ids.has(client.pipelineStage))) return false;
      state.pipelineStages = stages.map((stage, position) => ({ ...stage, position }));
      return true;
    });
  }

  async importData(state) {
    validateState(state);
    for (const file of state.files) {
      if (!/^[A-Za-z0-9+/]*={0,2}$/.test(file.contentBase64)) {
        throw new Error('Contenu de fichier invalide dans la sauvegarde.');
      }
      const content = Buffer.from(file.contentBase64, 'base64');
      if (content.length > 8 * 1024 * 1024 ||
          content.toString('base64') !== file.contentBase64 ||
          content.subarray(0, 5).toString('ascii') !== '%PDF-' ||
          crypto.createHash('sha256').update(content).digest('hex') !== file.hash) {
        throw new Error('Le contenu ou la somme de contrôle d’un fichier de sauvegarde est invalide.');
      }
    }
    return this.withLock(async () => {
      const current = await this.readState();
      if (!isStateEmpty(current)) throw new Error('La restauration est autorisée uniquement dans un profil vide.');
      await this.writeState(state);
      return true;
    });
  }

  async listClients({ q = '', type = '', isClient = '', limit = 100, offset = 0, includeArchived = false } = {}) {
    const state = await this.readState();
    const term = q.toLocaleLowerCase();
    const filtered = state.clients.filter(client => {
      if (!includeArchived && client.archivedAt) return false;
      if (type && client.type !== type) return false;
      if (isClient !== '' && Number(client.isClient) !== Number(isClient)) return false;
      if (!term) return true;
      return [client.nom, client.prenom, client.UC_id, client.mail, client.telephone, client.siret]
        .some(value => String(value || '').toLocaleLowerCase().includes(term));
    }).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
    return { rows: filtered.slice(offset, offset + limit), total: filtered.length };
  }

  async getClient(id, { includeArchived = true } = {}) {
    const state = await this.readState();
    const client = state.clients.find(item => item.UC_id === id && (includeArchived || !item.archivedAt));
    if (!client) return null;
    const addresses = state.addresses.filter(item => item.clientId === id);
    return {
      ...client,
      adresse: addresses.find(item => item.isPrimary)?.street || addresses[0]?.street || '',
      contacts: state.contacts.filter(item => item.clientId === id),
      addresses
    };
  }

  async importClients(clients) {
    return this.mutate(state => {
      const ids = new Set(state.clients.map(client => client.UC_id));
      if (clients.some(client => ids.has(client.UC_id))) {
        throw Object.assign(new Error('Un identifiant client existe déjà.'), { code: 'ER_DUP_ENTRY' });
      }
      const now = new Date().toISOString();
      for (const client of clients) {
        state.clients.push({
          ...client,
          isClient: client.isClient ? 1 : 0,
          pipelineStage: client.pipelineStage || (client.isClient ? 'won' : 'new'),
          archivedAt: null,
          createdAt: now,
          updatedAt: now
        });
      }
      return clients.length;
    });
  }

  async createClient(client) {
    await this.mutate(state => {
      if (state.clients.some(item => item.UC_id === client.UC_id)) {
        throw Object.assign(new Error('Identifiant client déjà existant'), { code: 'ER_DUP_ENTRY' });
      }
      state.clients.push({
        UC_id: client.UC_id,
        type: client.type,
        nom: client.nom,
        prenom: client.prenom || null,
        siret: client.siret || null,
        mail: client.mail || '',
        telephone: client.telephone || '',
        isClient: client.isClient ? 1 : 0,
        pipelineStage: client.pipelineStage || (client.isClient ? 'won' : 'new'),
        source: client.source || '',
        notes: client.notes || '',
        customFields: client.customFields || {},
        archivedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      if (client.contact) state.contacts.push(makeContact(client.UC_id, client.contact));
      if (client.address) state.addresses.push(makeAddress(client.UC_id, client.address));
    });
  }

  async updateClient(id, patch) {
    return this.mutate(state => {
      const client = state.clients.find(item => item.UC_id === id && !item.archivedAt);
      if (!client) return false;
      const fields = {
        nom: 'nom', prenom: 'prenom', siret: 'siret', mail: 'mail',
        telephone: 'telephone', pipelineStage: 'pipelineStage', source: 'source', notes: 'notes',
        isClient: 'isClient'
      };
      for (const [input, key] of Object.entries(fields)) {
        if (Object.prototype.hasOwnProperty.call(patch, input)) {
          client[key] = input === 'isClient' ? (patch[input] ? 1 : 0) : patch[input] || '';
        }
      }
      if (Object.prototype.hasOwnProperty.call(patch, 'adresse')) {
        let address = state.addresses.find(item => item.clientId === id && item.isPrimary);
        if (!address && patch.adresse) {
          address = makeAddress(id, { street: patch.adresse, isPrimary: true });
          state.addresses.push(address);
        } else if (address) {
          address.street = patch.adresse || '';
        }
      }
      client.updatedAt = new Date().toISOString();
      return true;
    });
  }

  async setClientStatus(id, isClient) {
    return this.mutate(state => {
      const client = state.clients.find(item => item.UC_id === id && !item.archivedAt);
      if (!client) return false;
      client.isClient = isClient ? 1 : 0;
      client.pipelineStage = isClient ? 'won' : 'new';
      client.updatedAt = new Date().toISOString();
      return true;
    });
  }

  async archiveClient(id) {
    return this.mutate(state => {
      const client = state.clients.find(item => item.UC_id === id && !item.archivedAt);
      if (!client) return false;
      client.archivedAt = new Date().toISOString();
      return true;
    });
  }

  async restoreClient(id) {
    return this.mutate(state => {
      const client = state.clients.find(item => item.UC_id === id && item.archivedAt);
      if (!client) return false;
      client.archivedAt = null;
      return true;
    });
  }

  async permanentlyDeleteClient(id) {
    return this.mutate(state => {
      const before = state.clients.length;
      const projectIds = new Set(state.projects.filter(item => item.clientId === id).map(item => item.id));
      const documentIds = new Set(state.documents
        .filter(item => item.clientId === id || projectIds.has(item.projectId))
        .map(item => item.id));
      state.clients = state.clients.filter(item => item.UC_id !== id);
      if (state.clients.length === before) return false;
      state.contacts = state.contacts.filter(item => item.clientId !== id);
      state.addresses = state.addresses.filter(item => item.clientId !== id);
      state.projects = state.projects.filter(item => !projectIds.has(item.id));
      state.documentReferences = state.documentReferences.filter(item => item.clientId !== id);
      state.files = state.files.filter(item => item.clientId !== id);
      state.documents = state.documents.filter(item => !documentIds.has(item.id));
      state.documentLines = state.documentLines.filter(item => !documentIds.has(item.documentId));
      state.payments = state.payments.filter(item => !documentIds.has(item.documentId));
      state.activities = state.activities.filter(item => item.clientId !== id && !projectIds.has(item.projectId));
      state.tasks = state.tasks.filter(item => item.clientId !== id && !projectIds.has(item.projectId));
      return true;
    });
  }

  async createContact(clientId, contact) {
    return this.mutate(state => {
      if (!state.clients.some(item => item.UC_id === clientId)) throw new Error('Client introuvable.');
      if (contact.isPrimary) {
        state.contacts.filter(item => item.clientId === clientId).forEach(item => { item.isPrimary = false; });
      }
      const record = makeContact(clientId, contact);
      state.contacts.push(record);
      return record.id;
    });
  }

  async createAddress(clientId, address) {
    return this.mutate(state => {
      if (!state.clients.some(item => item.UC_id === clientId)) throw new Error('Client introuvable.');
      if (address.isPrimary) {
        state.addresses.filter(item => item.clientId === clientId).forEach(item => { item.isPrimary = false; });
      }
      const record = makeAddress(clientId, address);
      state.addresses.push(record);
      return record.id;
    });
  }

  async deleteContact(clientId, contactId) {
    return this.mutate(state => {
      const before = state.contacts.length;
      const removed = state.contacts.find(item => item.clientId === clientId && item.id === contactId);
      state.contacts = state.contacts.filter(item => item.clientId !== clientId || item.id !== contactId);
      if (removed?.isPrimary) {
        const nextPrimary = state.contacts.find(item => item.clientId === clientId);
        if (nextPrimary) nextPrimary.isPrimary = true;
      }
      return state.contacts.length !== before;
    });
  }

  async deleteAddress(clientId, addressId) {
    return this.mutate(state => {
      const before = state.addresses.length;
      const removed = state.addresses.find(item => item.clientId === clientId && item.id === addressId);
      state.addresses = state.addresses.filter(item => item.clientId !== clientId || item.id !== addressId);
      if (removed?.isPrimary) {
        const nextPrimary = state.addresses.find(item => item.clientId === clientId);
        if (nextPrimary) nextPrimary.isPrimary = true;
      }
      return state.addresses.length !== before;
    });
  }

  async listDocumentReferences(clientId) {
    const state = await this.readState();
    return state.documentReferences.filter(item => item.clientId === clientId).map(item => ({
      id: item.id, UC_id: item.clientId, type: item.type, ref: item.ref
    }));
  }

  async listAllDocumentReferences({ limit = 500, offset = 0 } = {}) {
    const state = await this.readState();
    const clients = new Map(state.clients.map(client => [client.UC_id, client]));
    return state.documentReferences
      .slice()
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .slice(offset, offset + limit)
      .map(item => ({
        id: item.id,
        UC_id: item.clientId,
        type: item.type,
        ref: item.ref,
        clientName: clients.get(item.clientId)?.nom || 'Client archivé',
        clientType: clients.get(item.clientId)?.type || ''
      }));
  }

  async createDocumentReference(clientId, type, reference) {
    return this.mutate(state => {
      if (!state.clients.some(item => item.UC_id === clientId)) throw new Error('Client introuvable.');
      if (state.documentReferences.some(item => item.clientId === clientId && item.type === type && item.ref === reference)) {
        throw Object.assign(new Error('Référence déjà existante'), { code: 'ER_DUP_ENTRY' });
      }
      const record = { id: crypto.randomUUID(), clientId, type, ref: reference, createdAt: new Date().toISOString() };
      state.documentReferences.push(record);
      return record.id;
    });
  }

  async deleteDocumentReference(id) {
    return this.mutate(state => {
      const before = state.documentReferences.length;
      state.documentReferences = state.documentReferences.filter(item => item.id !== id);
      return before !== state.documentReferences.length;
    });
  }

  async listProjects({ clientId = '', q = '', status = '', limit = 100, offset = 0, includeArchived = false } = {}) {
    const state = await this.readState();
    const term = q.toLocaleLowerCase();
    const rows = state.projects.filter(project => {
      if (!includeArchived && project.archivedAt) return false;
      if (clientId && project.clientId !== clientId) return false;
      if (status !== '' && String(project.status) !== String(status)) return false;
      if (term && ![project.projectName, project.devisRef, project.contratRef].some(value => String(value || '').toLocaleLowerCase().includes(term))) return false;
      return true;
    }).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const clients = new Map(state.clients.map(client => [client.UC_id, client]));
    return {
      rows: rows.slice(offset, offset + limit).map(project => ({
        ...project,
        UC_id: project.clientId,
        clientName: clients.get(project.clientId)?.nom || '',
        clientType: clients.get(project.clientId)?.type || '',
        startDate: project.startDate || null,
        dueDate: project.dueDate || null,
        budgetMinor: project.budgetMinor ?? null
      })),
      total: rows.length
    };
  }

  async getProject(id, { includeArchived = true } = {}) {
    const state = await this.readState();
    const project = state.projects.find(item => item.id === id && (includeArchived || !item.archivedAt));
    if (!project) return null;
    const client = state.clients.find(item => item.UC_id === project.clientId);
    return {
      ...project,
      UC_id: project.clientId,
      clientName: client?.nom || '',
      clientType: client?.type || ''
    };
  }

  async createProject(clientId, project) {
    return this.mutate(state => {
      if (!state.clients.some(item => item.UC_id === clientId && !item.archivedAt)) throw new Error('Client introuvable.');
      const record = {
        id: crypto.randomUUID(),
        clientId,
        projectName: project.projectName,
        status: String(project.status ?? '0'),
        techRef: project.techRef || '',
        devisRef: project.devisRef || '',
        contratRef: project.contratRef || '',
        startDate: project.startDate || null,
        dueDate: project.dueDate || null,
        budgetMinor: project.budgetMinor ?? null,
        notes: project.notes || '',
        finishedDate: null,
        archivedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      state.projects.push(record);
      return record.id;
    });
  }

  async updateProject(id, patch) {
    return this.mutate(state => {
      const project = state.projects.find(item => item.id === id);
      if (!project) return false;
      const fields = ['projectName', 'status', 'techRef', 'devisRef', 'contratRef', 'startDate', 'dueDate', 'finishedDate', 'budgetMinor', 'notes'];
      for (const key of fields) {
        if (Object.prototype.hasOwnProperty.call(patch, key)) {
          project[key] = key === 'status' ? String(patch[key]) : patch[key];
        }
      }
      project.updatedAt = new Date().toISOString();
      return true;
    });
  }

  async archiveProject(id) {
    return this.mutate(state => {
      const project = state.projects.find(item => item.id === id && !item.archivedAt);
      if (!project) return false;
      project.archivedAt = new Date().toISOString();
      return true;
    });
  }

  async restoreProject(id) {
    return this.mutate(state => {
      const project = state.projects.find(item => item.id === id && item.archivedAt);
      if (!project) return false;
      project.archivedAt = null;
      return true;
    });
  }

  async listDocuments({ clientId = '', projectId = '', type = '', status = '', limit = 100, offset = 0 } = {}) {
    const state = await this.readState();
    const rows = state.documents.filter(document =>
      !document.archivedAt &&
      (!clientId || document.clientId === clientId) &&
      (!projectId || document.projectId === projectId) &&
      (!type || document.type === type) &&
      (!status || document.status === status)
    ).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    return { rows: rows.slice(offset, offset + limit), total: rows.length };
  }

  async getDocumentNumbering() {
    const state = await this.readState();
    return { ...DEFAULT_PREFIXES, ...(state.settings.documentNumbering || {}) };
  }

  async saveDocumentNumbering(prefixes) {
    return this.mutate(state => {
      state.settings.documentNumbering = { ...prefixes };
      return true;
    });
  }

  async getSetting(key, fallback = null) {
    const state = await this.readState();
    return Object.prototype.hasOwnProperty.call(state.settings, key) ? state.settings[key] : fallback;
  }

  async setSetting(key, value) {
    if (typeof key !== 'string' || !key.trim()) throw new Error('Clé de paramètre invalide.');
    return this.mutate(state => {
      state.settings[key] = value;
      return true;
    });
  }

  async setSettings(entries) {
    return this.mutate(state => {
      for (const { key, value } of entries) state.settings[key] = value;
      return true;
    });
  }

  async listSettings(prefix = '') {
    const state = await this.readState();
    return Object.entries(state.settings)
      .filter(([key]) => key.startsWith(prefix))
      .map(([key, value]) => ({ key, value }));
  }

  async deleteSetting(key) {
    return this.mutate(state => delete state.settings[key]);
  }

  async reserveDocumentNumber(type, config, issueDate = new Date()) {
    return this.mutate(state => {
      const date = issueDate instanceof Date ? issueDate : new Date(`${String(issueDate).slice(0, 10)}T00:00:00`);
      if (Number.isNaN(date.getTime())) throw new Error('Date de numérotation invalide.');
      const reservations = state.settings.documentNumberReservations || [];
      const used = number => reservations.some(item => item.type === type && item.number === number) ||
        state.documents.some(item => item.type === type && item.number === number);
      const mode = config.mode || 'yearly';
      if (mode === 'random') {
        for (let attempt = 0; attempt < 100; attempt += 1) {
          const number = formatConfiguredDocumentNumber({ ...config, mode, date });
          if (!used(number)) {
            reservations.push({ type, number, createdAt: new Date().toISOString() });
            state.settings.documentNumberReservations = reservations;
            return number;
          }
        }
        throw new Error('Impossible de réserver un numéro de document aléatoire.');
      }
      const year = String(date.getFullYear());
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      const fiscalMonth = Number(config.fiscalYearStartMonth) || 1;
      const fiscalYear = date.getMonth() + 1 >= fiscalMonth ? year : String(date.getFullYear() - 1);
      const period = mode === 'yearly' ? year : mode === 'fiscal' ? `FY${fiscalYear}` : mode === 'monthly' ? `${year}${month}` : mode === 'daily' ? `${year}${month}${day}` : 'all';
      const sequenceKey = `generator:${type}:${mode}:${period}`;
      const sequence = state.sequences[sequenceKey] || { nextValue: 1 };
      let number = '';
      while (used(number = formatConfiguredDocumentNumber({ ...config, mode, date, value: sequence.nextValue }))) {
        sequence.nextValue += 1;
      }
      sequence.nextValue += 1;
      state.sequences[sequenceKey] = sequence;
      reservations.push({ type, number, createdAt: new Date().toISOString() });
      state.settings.documentNumberReservations = reservations;
      return number;
    });
  }

  async claimDocumentNumber(type, number) {
    return this.mutate(state => {
      const normalized = String(number || '').trim();
      if (!normalized) return false;
      const reservations = state.settings.documentNumberReservations || [];
      if (reservations.some(item => item.type === type && item.number.toLowerCase() === normalized.toLowerCase()) ||
          state.documents.some(item => item.type === type && item.number && item.number.toLowerCase() === normalized.toLowerCase())) {
        return false;
      }
      reservations.push({ type, number: normalized, createdAt: new Date().toISOString() });
      state.settings.documentNumberReservations = reservations;
      return true;
    });
  }

  async issueDocument(id, reservedNumber = '') {
    return this.mutate(state => {
      const document = state.documents.find(item => item.id === id && !item.archivedAt);
      if (!document) return { notFound: true };
      if (document.status !== 'draft') return { locked: true };
      const lines = state.documentLines.filter(line => line.documentId === id);
      if (!lines.length || (document.type === 'invoice' && calculateDocumentTotalMinor(lines) <= 0)) {
        return { empty: true };
      }
      const issueDate = document.issueDate || new Date().toISOString().slice(0, 10);
      const year = issueDate.slice(0, 4);
      const sequenceKey = `${document.type}:${year}`;
      const prefixes = { ...DEFAULT_PREFIXES, ...(state.settings.documentNumbering || {}) };
      const sequence = state.sequences[sequenceKey] || { prefix: prefixes[document.type], nextValue: 1 };
      sequence.prefix = prefixes[document.type];
      const reservations = state.settings.documentNumberReservations || [];
      let number = reservedNumber;
      if (number) {
        const claimed = reservations.some(item => item.type === document.type && item.number.toLowerCase() === number.toLowerCase());
        const duplicateDocument = state.documents.some(item => item.id !== id && item.type === document.type && item.number?.toLowerCase() === number.toLowerCase());
        if (!claimed || duplicateDocument) return { conflict: true };
      } else {
        number = formatDocumentNumber(sequence.prefix, year, sequence.nextValue);
        while (state.documents.some(item => item.type === document.type && item.number === number) ||
          reservations.some(item => item.type === document.type && item.number.toLowerCase() === number.toLowerCase())) {
          sequence.nextValue += 1;
          number = formatDocumentNumber(sequence.prefix, year, sequence.nextValue);
        }
        sequence.nextValue += 1;
        state.sequences[sequenceKey] = sequence;
      }
      document.issueDate = issueDate;
      document.number = number;
      document.status = 'issued';
      document.issuedAt = new Date().toISOString();
      document.version += 1;
      document.updatedAt = document.issuedAt;
      if (!reservations.some(item => item.type === document.type && item.number.toLowerCase() === number.toLowerCase())) {
        reservations.push({ type: document.type, number, createdAt: document.issuedAt });
      }
      state.settings.documentNumberReservations = reservations;
      return { id: document.id, number, status: document.status, version: document.version };
    });
  }

  async getDocument(id) {
    const state = await this.readState();
    const document = state.documents.find(item => item.id === id && !item.archivedAt);
    if (!document) return null;
    return {
      ...document,
      lines: state.documentLines.filter(line => line.documentId === id).sort((a, b) => a.position - b.position),
      payments: state.payments.filter(payment => payment.documentId === id)
    };
  }

  async createPayment(id, payment) {
    return this.mutate(state => {
      const document = state.documents.find(item => item.id === id && !item.archivedAt);
      if (!document) return { notFound: true };
      if (document.type !== 'invoice' || !['issued', 'paid'].includes(document.status)) return { locked: true };
      const lines = state.documentLines.filter(line => line.documentId === id);
      const total = calculateDocumentTotalMinor(lines);
      const payments = state.payments.filter(item => item.documentId === id && item.status === 'paid');
      const paid = payments.reduce((sum, item) => sum + Number(item.amountMinor), 0);
      if (paid + payment.amountMinor > total) return { exceedsBalance: true };
      const record = {
        id: crypto.randomUUID(),
        documentId: id,
        amountMinor: payment.amountMinor,
        currency: document.currency,
        paidAt: payment.paidAt || new Date().toISOString(),
        method: payment.method || '',
        reference: payment.reference || '',
        status: 'paid',
        createdAt: new Date().toISOString()
      };
      state.payments.push(record);
      if (paid + payment.amountMinor === total) document.status = 'paid';
      document.updatedAt = new Date().toISOString();
      return { payment: record, totalMinor: total, paidMinor: paid + payment.amountMinor };
    });
  }

  async createDocument(input) {
    return this.mutate(state => {
      const now = new Date().toISOString();
      const id = crypto.randomUUID();
      state.documents.push({
        id,
        clientId: input.clientId || null,
        projectId: input.projectId || null,
        type: input.type,
        status: 'draft',
        number: null,
        jurisdiction: input.jurisdiction,
        currency: input.currency,
        locale: input.locale,
        issueDate: input.issueDate || null,
        dueDate: input.dueDate || null,
        version: 1,
        payload: input.payload,
        issuedAt: null,
        archivedAt: null,
        createdAt: now,
        updatedAt: now
      });
      input.lines.forEach((line, position) => state.documentLines.push({
        id: crypto.randomUUID(),
        documentId: id,
        position,
        ...line,
        createdAt: now
      }));
      return id;
    });
  }

  async updateDocument(id, input) {
    return this.mutate(state => {
      const document = state.documents.find(item => item.id === id && !item.archivedAt);
      if (!document) return { notFound: true };
      if (document.status !== 'draft') return { locked: true };
      if (document.version !== input.expectedVersion) return { conflict: true };
      document.type = input.type;
      document.clientId = input.clientId || null;
      document.projectId = input.projectId || null;
      document.jurisdiction = input.jurisdiction;
      document.currency = input.currency;
      document.locale = input.locale;
      document.issueDate = input.issueDate || null;
      document.dueDate = input.dueDate || null;
      document.payload = input.payload;
      document.version += 1;
      document.updatedAt = new Date().toISOString();
      state.documentLines = state.documentLines.filter(line => line.documentId !== id);
      input.lines.forEach((line, position) => state.documentLines.push({
        id: crypto.randomUUID(),
        documentId: id,
        position,
        ...line,
        createdAt: new Date().toISOString()
      }));
      return { updated: true, version: document.version };
    });
  }

  async listFiles({ clientId = '', limit = 100, offset = 0 } = {}) {
    const state = await this.readState();
    return state.files
      .filter(file => !clientId || file.clientId === clientId)
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .slice(offset, offset + limit)
      .map(({ contentBase64, ...file }) => ({ ...file, UC_id: file.clientId }));
  }

  async storeFile(file) {
    return this.mutate(state => {
      if (state.files.some(item => item.ref === file.ref)) {
        throw Object.assign(new Error('Référence déjà existante'), { code: 'ER_DUP_ENTRY' });
      }
      state.files.push({
        ref: file.ref,
        clientId: file.clientId || null,
        filename: file.filename,
        mime: 'application/pdf',
        documentType: file.documentType || 'AUTRE',
        size: file.content.length,
        hash: file.hash,
        contentBase64: file.content.toString('base64'),
        createdAt: new Date().toISOString()
      });
    });
  }

  async findDuplicateFile(hash) {
    const state = await this.readState();
    const file = state.files.find(item => item.hash === hash);
    return file ? { ref: file.ref } : null;
  }

  async getFile(ref) {
    const state = await this.readState();
    const file = state.files.find(item => item.ref === ref);
    if (!file) return null;
    const { contentBase64, ...metadata } = file;
    return {
      ...metadata,
      UC_id: file.clientId,
      content: Buffer.from(contentBase64, 'base64')
    };
  }

  async deleteFile(ref) {
    return this.mutate(state => {
      const before = state.files.length;
      state.files = state.files.filter(item => item.ref !== ref);
      return before !== state.files.length;
    });
  }

  async listActivities({ clientId = '', projectId = '', limit = 100, offset = 0 } = {}) {
    const state = await this.readState();
    const rows = state.activities.filter(item =>
      (!clientId || item.clientId === clientId) && (!projectId || item.projectId === projectId)
    ).sort((a, b) => String(b.occurredAt).localeCompare(String(a.occurredAt)));
    return { rows: rows.slice(offset, offset + limit), total: rows.length };
  }

  async createActivity(activity) {
    return this.mutate(state => {
      if (activity.clientId && !state.clients.some(item => item.UC_id === activity.clientId && !item.archivedAt)) {
        throw new Error('Client introuvable.');
      }
      if (activity.projectId && !state.projects.some(item => item.id === activity.projectId && !item.archivedAt)) {
        throw new Error('Projet introuvable.');
      }
      const record = {
        id: crypto.randomUUID(),
        clientId: activity.clientId || null,
        projectId: activity.projectId || null,
        type: activity.type,
        title: activity.title,
        description: activity.description || '',
        occurredAt: activity.occurredAt || new Date().toISOString(),
        createdAt: new Date().toISOString()
      };
      state.activities.push(record);
      return record.id;
    });
  }

  async listTasks({ clientId = '', projectId = '', status = '', limit = 100, offset = 0 } = {}) {
    const state = await this.readState();
    const rows = state.tasks.filter(item =>
      (!clientId || item.clientId === clientId) &&
      (!projectId || item.projectId === projectId) &&
      (!status || item.status === status)
    ).sort((a, b) => String(a.dueAt || '').localeCompare(String(b.dueAt || '')));
    return { rows: rows.slice(offset, offset + limit), total: rows.length };
  }

  async createTask(task) {
    return this.mutate(state => {
      if (task.clientId && !state.clients.some(item => item.UC_id === task.clientId && !item.archivedAt)) {
        throw new Error('Client introuvable.');
      }
      if (task.projectId && !state.projects.some(item => item.id === task.projectId && !item.archivedAt)) {
        throw new Error('Projet introuvable.');
      }
      const record = {
        id: crypto.randomUUID(),
        clientId: task.clientId || null,
        projectId: task.projectId || null,
        title: task.title,
        description: task.description || '',
        status: task.status || 'open',
        priority: task.priority || 'normal',
        dueAt: task.dueAt || null,
        completedAt: task.status === 'completed' ? new Date().toISOString() : null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      state.tasks.push(record);
      return record.id;
    });
  }

  async updateTask(id, patch) {
    return this.mutate(state => {
      const task = state.tasks.find(item => item.id === id);
      if (!task) return false;
      if (Object.prototype.hasOwnProperty.call(patch, 'status')) {
        task.status = patch.status;
        task.completedAt = patch.status === 'completed' ? new Date().toISOString() : null;
      }
      if (Object.prototype.hasOwnProperty.call(patch, 'priority')) task.priority = patch.priority;
      if (Object.prototype.hasOwnProperty.call(patch, 'dueAt')) task.dueAt = patch.dueAt || null;
      task.updatedAt = new Date().toISOString();
      return true;
    });
  }

  async deleteClientData(id) {
    return this.permanentlyDeleteClient(id);
  }

  async close() {}
}

function makeContact(clientId, contact) {
  return {
    id: contact.id || crypto.randomUUID(),
    clientId,
    firstName: contact.firstName || '',
    lastName: contact.lastName || '',
    role: contact.role || '',
    email: contact.email || '',
    phone: contact.phone || '',
    isPrimary: Boolean(contact.isPrimary),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
}

function makeAddress(clientId, address) {
  return {
    id: address.id || crypto.randomUUID(),
    clientId,
    label: address.label || '',
    street: address.street || '',
    postalCode: address.postalCode || '',
    city: address.city || '',
    region: address.region || '',
    countryCode: address.countryCode || 'FR',
    isPrimary: Boolean(address.isPrimary),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
}

function validateState(state) {
  if (!state || typeof state !== 'object' || !Number.isInteger(state.schemaVersion)) {
    throw new Error('Le fichier de stockage JSON ne contient pas une version de schéma valide.');
  }
  const requiredCollections = [
    'clients', 'contacts', 'addresses', 'projects', 'documentReferences', 'files',
    'documents', 'documentLines', 'payments', 'activities', 'tasks', 'pipelineStages'
  ];
  for (const collection of requiredCollections) {
    if (!Array.isArray(state[collection])) {
      throw new Error(`Collection de stockage JSON invalide : ${collection}.`);
    }
  }
  if (!state.settings || typeof state.settings !== 'object' || Array.isArray(state.settings)) {
    throw new Error('Paramètres de stockage JSON invalides.');
  }
  if (!state.sequences || typeof state.sequences !== 'object' || Array.isArray(state.sequences)) {
    throw new Error('Séquences de stockage JSON invalides.');
  }
  const clientIds = new Set();
  for (const client of state.clients) {
    if (!client || typeof client.UC_id !== 'string' || !client.UC_id.trim() ||
        !['B2B', 'B2C'].includes(client.type) || typeof client.nom !== 'string' || !client.nom.trim()) {
      throw new Error('Enregistrement client invalide dans le stockage JSON.');
    }
    if (clientIds.has(client.UC_id)) throw new Error('Identifiant client dupliqué dans le stockage JSON.');
    clientIds.add(client.UC_id);
  }
  const projectIds = new Set();
  for (const project of state.projects) {
    if (!project || typeof project.id !== 'string' || !clientIds.has(project.clientId) ||
        typeof project.projectName !== 'string' || !project.projectName.trim()) {
      throw new Error('Enregistrement projet invalide dans le stockage JSON.');
    }
    if (projectIds.has(project.id)) throw new Error('Identifiant projet dupliqué dans le stockage JSON.');
    projectIds.add(project.id);
  }
  for (const collection of ['contacts', 'addresses', 'documentReferences']) {
    if (state[collection].some(item => !item || !clientIds.has(item.clientId))) {
      throw new Error(`Relation client invalide dans la collection ${collection}.`);
    }
  }
  for (const file of state.files) {
    if (!file || typeof file.ref !== 'string' || typeof file.contentBase64 !== 'string' ||
        (file.clientId && !clientIds.has(file.clientId))) {
      throw new Error('Enregistrement fichier invalide dans le stockage JSON.');
    }
  }
  const documentIds = new Set();
  for (const document of state.documents) {
    if (!document || typeof document.id !== 'string' ||
        (document.clientId && !clientIds.has(document.clientId)) ||
        (document.projectId && !projectIds.has(document.projectId))) {
      throw new Error('Enregistrement document invalide dans le stockage JSON.');
    }
    if (documentIds.has(document.id)) throw new Error('Identifiant document dupliqué dans le stockage JSON.');
    documentIds.add(document.id);
  }
  for (const collection of ['documentLines', 'payments']) {
    if (state[collection].some(item => !item || !documentIds.has(item.documentId))) {
      throw new Error(`Relation document invalide dans la collection ${collection}.`);
    }
  }
  for (const collection of ['activities', 'tasks']) {
    if (state[collection].some(item =>
      !item ||
      (item.clientId && !clientIds.has(item.clientId)) ||
      (item.projectId && !projectIds.has(item.projectId))
    )) {
      throw new Error(`Relation CRM invalide dans la collection ${collection}.`);
    }
  }
}

function isStateEmpty(state) {
  return ['clients', 'contacts', 'addresses', 'projects', 'documentReferences', 'files',
    'documents', 'documentLines', 'payments', 'activities', 'tasks']
    .every(collection => state[collection].length === 0) &&
    Object.keys(state.settings).length === 0 &&
    Object.keys(state.sequences).length === 0;
}

module.exports = { JsonStore, EMPTY_STATE, validateState, isStateEmpty };
