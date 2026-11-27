const crypto = require('crypto');
const { mysqlMigrations, sqliteMigrations } = require('./schema');
const { validateState } = require('./json-store');
const { DEFAULT_PREFIXES, formatDocumentNumber, formatConfiguredDocumentNumber, calculateDocumentTotalMinor } = require('./document-numbering');

const MIGRATION_TABLE = 'app_schema_migrations';

class SqlStore {
  constructor(driver, dialect) {
    this.driver = driver;
    this.dialect = dialect;
  }

  async initialize() {
    if (this.dialect === 'sqlite') {
      await this.execute('PRAGMA foreign_keys = ON');
      await this.execute(`CREATE TABLE IF NOT EXISTS ${MIGRATION_TABLE} (
        version INTEGER PRIMARY KEY,
        applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`);
    } else {
      await this.execute(`CREATE TABLE IF NOT EXISTS ${MIGRATION_TABLE} (
        version INT PRIMARY KEY,
        applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB`);
    }

    const migrations = this.dialect === 'sqlite' ? sqliteMigrations : mysqlMigrations;
    const rows = await this.query(`SELECT version FROM ${MIGRATION_TABLE}`);
    const applied = new Set(rows.map(row => Number(row.version)));
    for (let index = 0; index < migrations.length; index += 1) {
      const version = index + 1;
      if (applied.has(version)) continue;
      for (const statement of migrations[index]) await this.execute(statement);
      await this.execute(`INSERT INTO ${MIGRATION_TABLE} (version) VALUES (?)`, [version]);
    }

    if (this.dialect === 'mysql' && !applied.has(2)) {
      await this.migrateLegacyMysqlTables();
      await this.execute(`INSERT INTO ${MIGRATION_TABLE} (version) VALUES (2)`);
    }
    if (!applied.has(3)) {
      if (this.dialect === 'sqlite') {
        await this.execute(`CREATE TABLE IF NOT EXISTS document_number_reservations (
          document_type TEXT NOT NULL,
          number TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (document_type, number)
        )`);
        await this.execute(`INSERT OR IGNORE INTO document_number_reservations (document_type, number)
          SELECT document_type, number FROM documents WHERE number IS NOT NULL AND number <> ''`);
      } else {
        await this.execute(`CREATE TABLE IF NOT EXISTS document_number_reservations (
          document_type VARCHAR(32) NOT NULL,
          number VARCHAR(128) NOT NULL,
          created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (document_type, number)
        ) ENGINE=InnoDB`);
        await this.execute(`INSERT IGNORE INTO document_number_reservations (document_type, number)
          SELECT document_type, number FROM documents WHERE number IS NOT NULL AND number <> ''`);
      }
      await this.execute(`INSERT INTO ${MIGRATION_TABLE} (version) VALUES (3)`);
    }
    await this.seedDefaults();
  }

  async seedDefaults() {
    const stageRows = await this.query('SELECT id FROM pipeline_stages LIMIT 1');
    if (stageRows.length) return;
    const stages = [
      ['new', 'Nouveau', 0, 0, 0],
      ['qualified', 'Qualifié', 1, 0, 0],
      ['proposal', 'Proposition', 2, 0, 0],
      ['won', 'Gagné', 3, 1, 0],
      ['lost', 'Perdu', 4, 0, 1]
    ];
    for (const stage of stages) {
      await this.execute(
        'INSERT INTO pipeline_stages (id, name, position, is_won, is_lost, enabled) VALUES (?, ?, ?, ?, ?, 1)',
        stage
      );
    }
  }

  async listPipelineStages() {
    const rows = await this.query(
      'SELECT id, name, position, is_won AS isWon, is_lost AS isLost, enabled FROM pipeline_stages ORDER BY position'
    );
    return rows.map(row => ({
      id: row.id,
      name: row.name,
      position: Number(row.position),
      isWon: Boolean(row.isWon),
      isLost: Boolean(row.isLost),
      enabled: Boolean(row.enabled)
    }));
  }

  async savePipelineStages(stages) {
    if (!this.driver.transaction) throw new Error('Transactions de stockage indisponibles.');
    return this.driver.transaction(async transaction => {
      const usedRows = await transaction.query('SELECT DISTINCT pipeline_stage FROM clients');
      const ids = new Set(stages.map(stage => stage.id));
      if (usedRows.some(row => row.pipeline_stage && !ids.has(row.pipeline_stage))) return false;
      const currentRows = await transaction.query('SELECT id FROM pipeline_stages');
      for (const stage of stages) {
        const sql = this.dialect === 'sqlite'
          ? `INSERT INTO pipeline_stages (id, name, position, is_won, is_lost, enabled)
             VALUES (?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET name = excluded.name, position = excluded.position,
             is_won = excluded.is_won, is_lost = excluded.is_lost, enabled = excluded.enabled`
          : `INSERT INTO pipeline_stages (id, name, position, is_won, is_lost, enabled)
             VALUES (?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE name = VALUES(name), position = VALUES(position),
             is_won = VALUES(is_won), is_lost = VALUES(is_lost), enabled = VALUES(enabled)`;
        await transaction.execute(sql, [
          stage.id, stage.name, stage.position, stage.isWon ? 1 : 0,
          stage.isLost ? 1 : 0, stage.enabled ? 1 : 0
        ]);
      }
      for (const row of currentRows) {
        if (!ids.has(row.id)) await transaction.execute('DELETE FROM pipeline_stages WHERE id = ?', [row.id]);
      }
      return true;
    });
  }

  async migrateLegacyMysqlTables() {
    const names = new Set((await this.query(
      `SELECT TABLE_NAME AS table_name FROM information_schema.tables
       WHERE table_schema = DATABASE() AND table_name IN
       ('info_client_b2b', 'info_client_b2c', 'project', 'document_b2b', 'document_b2c', 'document_store')`
    )).map(row => row.table_name));

    if (names.has('info_client_b2b')) {
      await this.execute(
        `INSERT IGNORE INTO clients
         (UC_id, client_type, name, email, phone, siret, is_client, notes, custom_fields_json)
         SELECT UC_id, 'B2B', nom, COALESCE(mail, ''), COALESCE(telephone, ''),
                siret, COALESCE(isClient, 0), '', '{}'
         FROM info_client_b2b`
      );
    }
    if (names.has('info_client_b2c')) {
      await this.execute(
        `INSERT IGNORE INTO clients
         (UC_id, client_type, name, first_name, email, phone, is_client, notes, custom_fields_json)
         SELECT UC_id, 'B2C', nom, prenom, COALESCE(mail, ''), COALESCE(telephone, ''),
                COALESCE(isClient, 0), '', '{}'
         FROM info_client_b2c`
      );
    }
    if (names.has('project')) {
      await this.execute(
        `INSERT IGNORE INTO projects
         (id, client_id, name, status, technical_document_ref, quote_ref, contract_ref, finished_date)
         SELECT CONCAT('legacy-project-', p.id), p.UC_id, p.projectName, CAST(p.status AS CHAR),
                COALESCE(p.TechDocumentRef, ''), COALESCE(p.devisRef, ''),
                COALESCE(p.contratRef, ''), p.FinishedDate
         FROM project p JOIN clients c ON c.UC_id = p.UC_id`
      );
    }
    for (const [table, kind] of [['document_b2b', 'b2b'], ['document_b2c', 'b2c']]) {
      if (!names.has(table)) continue;
      await this.execute(
        `INSERT IGNORE INTO document_references (id, client_id, document_type, reference)
         SELECT CONCAT('legacy-${kind}-', d.id), d.UC_id, d.typeOfDocument, d.documentRef
         FROM ${table} d JOIN clients c ON c.UC_id = d.UC_id`
      );
    }
    if (names.has('document_store')) {
      await this.execute(
        `INSERT IGNORE INTO stored_files
         (ref, client_id, original_filename, mime_type, document_type, size, content_hash, content, created_at)
         SELECT d.ref, NULLIF(d.UC_id, 'GLOBAL'), d.original_filename, d.mime_type,
                COALESCE(d.document_type, 'AUTRE'), d.size,
                COALESCE(d.content_hash, SHA2(d.content, 256)), d.content, d.created_at
         FROM document_store d`
      );
    }
  }

  query(sql, params = []) {
    return this.driver.query(sql, params);
  }

  execute(sql, params = []) {
    return this.driver.execute(sql, params);
  }

  async health() {
    await this.query('SELECT 1 AS test');
    return { connected: true, engine: this.dialect };
  }

  async dashboardSummary() {
    const [
      clients, prospects, projects, openTasks, overdueTasks, overdueInvoices, draftDocuments,
      overdueTaskList, upcomingTasks
    ] = await Promise.all([
      this.query('SELECT COUNT(*) AS count FROM clients WHERE archived_at IS NULL AND is_client = 1'),
      this.query('SELECT COUNT(*) AS count FROM clients WHERE archived_at IS NULL AND is_client = 0'),
      this.query("SELECT COUNT(*) AS count FROM projects WHERE archived_at IS NULL AND status = '0'"),
      this.query("SELECT COUNT(*) AS count FROM tasks WHERE status IN ('open', 'in_progress')"),
      this.query("SELECT COUNT(*) AS count FROM tasks WHERE status IN ('open', 'in_progress') AND due_at < CURRENT_TIMESTAMP"),
      this.query("SELECT COUNT(*) AS count FROM documents WHERE document_type = 'invoice' AND status = 'issued' AND archived_at IS NULL AND due_date < CURRENT_DATE"),
      this.query("SELECT COUNT(*) AS count FROM documents WHERE status = 'draft' AND archived_at IS NULL"),
      this.query(
        `SELECT t.id, t.title, t.due_at AS dueAt, t.status, t.priority, c.name AS clientName
         FROM tasks t LEFT JOIN clients c ON c.UC_id = t.client_id
         WHERE t.status IN ('open', 'in_progress') AND t.due_at < CURRENT_TIMESTAMP
         ORDER BY t.due_at ASC LIMIT 8`
      ),
      this.query(
        `SELECT t.id, t.title, t.due_at AS dueAt, t.status, t.priority, c.name AS clientName
         FROM tasks t LEFT JOIN clients c ON c.UC_id = t.client_id
         WHERE t.status IN ('open', 'in_progress') AND t.due_at >= CURRENT_TIMESTAMP
         ORDER BY t.due_at ASC LIMIT 8`
      )
    ]);
    return {
      clients: Number(clients[0].count),
      prospects: Number(prospects[0].count),
      activeProjects: Number(projects[0].count),
      openTasks: Number(openTasks[0].count),
      overdueTasks: Number(overdueTasks[0].count),
      overdueInvoices: Number(overdueInvoices[0].count),
      draftDocuments: Number(draftDocuments[0].count),
      overdueTaskList: overdueTaskList.map(mapDashboardTask),
      upcomingTasks: upcomingTasks.map(mapDashboardTask)
    };
  }

  async isEmpty() {
    const tables = [
      'clients', 'client_contacts', 'client_addresses', 'projects', 'document_references',
      'stored_files', 'documents', 'document_lines', 'payments', 'activities', 'tasks',
      'app_settings', 'number_sequences'
    ];
    for (const table of tables) {
      if ((await this.query(`SELECT 1 FROM ${table} LIMIT 1`)).length) return false;
    }
    return true;
  }

  async exportData() {
    const [clients, contacts, addresses, projects, documentReferences, files, documents,
      documentLines, payments, activities, tasks, settings, sequences, pipelineStages] = await Promise.all([
      this.query('SELECT * FROM clients'),
      this.query('SELECT * FROM client_contacts'),
      this.query('SELECT * FROM client_addresses'),
      this.query('SELECT * FROM projects'),
      this.query('SELECT * FROM document_references'),
      this.query('SELECT * FROM stored_files'),
      this.query('SELECT * FROM documents'),
      this.query('SELECT * FROM document_lines'),
      this.query('SELECT * FROM payments'),
      this.query('SELECT * FROM activities'),
      this.query('SELECT * FROM tasks'),
      this.query('SELECT * FROM app_settings'),
      this.query('SELECT * FROM number_sequences'),
      this.query('SELECT * FROM pipeline_stages ORDER BY position')
    ]);

    const state = {
      schemaVersion: 1,
      clients: clients.map(row => ({
        UC_id: row.UC_id, type: row.client_type, nom: row.name, prenom: row.first_name,
        siret: row.siret, mail: row.email, telephone: row.phone, isClient: Number(row.is_client),
        pipelineStage: row.pipeline_stage, source: row.source || '', notes: row.notes,
        customFields: parseJson(row.custom_fields_json, {}), archivedAt: toIso(row.archived_at),
        createdAt: toIso(row.created_at), updatedAt: toIso(row.updated_at)
      })),
      contacts: contacts.map(row => ({
        id: row.id, clientId: row.client_id, firstName: row.first_name, lastName: row.last_name,
        role: row.role, email: row.email, phone: row.phone, isPrimary: Boolean(row.is_primary),
        createdAt: toIso(row.created_at), updatedAt: toIso(row.updated_at)
      })),
      addresses: addresses.map(row => ({
        id: row.id, clientId: row.client_id, label: row.label, street: row.street,
        postalCode: row.postal_code, city: row.city, region: row.region,
        countryCode: row.country_code, isPrimary: Boolean(row.is_primary),
        createdAt: toIso(row.created_at), updatedAt: toIso(row.updated_at)
      })),
      projects: projects.map(row => ({
        id: row.id, clientId: row.client_id, projectName: row.name, status: row.status,
        techRef: row.technical_document_ref, devisRef: row.quote_ref,
        contratRef: row.contract_ref, startDate: toIso(row.start_date), dueDate: toIso(row.due_date),
        finishedDate: toIso(row.finished_date), budgetMinor: row.budget_minor,
        notes: row.notes, archivedAt: toIso(row.archived_at),
        createdAt: toIso(row.created_at), updatedAt: toIso(row.updated_at)
      })),
      documentReferences: documentReferences.map(row => ({
        id: row.id, clientId: row.client_id, type: row.document_type, ref: row.reference,
        createdAt: toIso(row.created_at)
      })),
      files: files.map(row => ({
        ref: row.ref, clientId: row.client_id, filename: row.original_filename,
        mime: row.mime_type, documentType: row.document_type, size: Number(row.size),
        hash: row.content_hash, contentBase64: Buffer.from(row.content).toString('base64'),
        createdAt: toIso(row.created_at)
      })),
      documents: documents.map(row => ({
        id: row.id, clientId: row.client_id, projectId: row.project_id,
        type: row.document_type, status: row.status, number: row.number,
        jurisdiction: row.jurisdiction, currency: row.currency, locale: row.locale,
        issueDate: toIso(row.issue_date), dueDate: toIso(row.due_date), version: row.version,
        payload: parseJson(row.payload_json, {}), issuedAt: toIso(row.issued_at),
        archivedAt: toIso(row.archived_at), createdAt: toIso(row.created_at), updatedAt: toIso(row.updated_at)
      })),
      documentLines: documentLines.map(row => ({
        id: row.id, documentId: row.document_id, position: row.position,
        description: row.description, quantity: Number(row.quantity), unit: row.unit,
        unitPriceMinor: Number(row.unit_price_minor), discountPercent: Number(row.discount_percent),
        taxPercent: Number(row.tax_percent), createdAt: toIso(row.created_at)
      })),
      payments: payments.map(row => ({
        id: row.id, documentId: row.document_id, amountMinor: Number(row.amount_minor),
        currency: row.currency, paidAt: toIso(row.paid_at), method: row.method,
        reference: row.reference, status: row.status, createdAt: toIso(row.created_at)
      })),
      activities: activities.map(row => ({
        id: row.id, clientId: row.client_id, projectId: row.project_id,
        type: row.activity_type, title: row.title, description: row.description,
        occurredAt: toIso(row.occurred_at), createdAt: toIso(row.created_at)
      })),
      tasks: tasks.map(row => ({
        id: row.id, clientId: row.client_id, projectId: row.project_id,
        title: row.title, description: row.description, status: row.status,
        priority: row.priority, dueAt: toIso(row.due_at), completedAt: toIso(row.completed_at),
        createdAt: toIso(row.created_at), updatedAt: toIso(row.updated_at)
      })),
      settings: Object.fromEntries(settings.map(row => [row.setting_key, parseJson(row.value_json, null)])),
      sequences: Object.fromEntries(sequences.map(row => [row.sequence_key, {
        prefix: row.prefix, nextValue: Number(row.next_value)
      }])),
      pipelineStages: pipelineStages.map(row => ({
        id: row.id, name: row.name, position: row.position,
        isWon: Boolean(row.is_won), isLost: Boolean(row.is_lost), enabled: Boolean(row.enabled)
      }))
    };
    validateState(state);
    return state;
  }

  async importData(state) {
    validateState(state);
    if (!this.driver.transaction) throw new Error('Transactions de stockage indisponibles.');
    return this.driver.transaction(async transaction => {
      for (const table of [
        'clients', 'client_contacts', 'client_addresses', 'projects', 'document_references',
        'stored_files', 'documents', 'document_lines', 'payments', 'activities', 'tasks',
        'app_settings', 'number_sequences'
      ]) {
        if ((await transaction.query(`SELECT 1 FROM ${table} LIMIT 1`)).length) {
          throw new Error('La restauration est autorisée uniquement dans un profil vide.');
        }
      }

      for (const client of state.clients) {
        await transaction.execute(
          `INSERT INTO clients
           (UC_id, client_type, name, first_name, siret, email, phone, is_client, pipeline_stage,
            source, notes, custom_fields_json, archived_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [client.UC_id, client.type, client.nom, client.prenom || null, client.siret || null,
            client.mail || '', client.telephone || '', client.isClient ? 1 : 0,
            client.pipelineStage || 'new', client.source || null, client.notes || '',
            JSON.stringify(client.customFields || {}), client.archivedAt || null]
        );
      }
      for (const contact of state.contacts) {
        await transaction.execute(
          `INSERT INTO client_contacts (id, client_id, first_name, last_name, role, email, phone, is_primary)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [contact.id, contact.clientId, contact.firstName || '', contact.lastName || '',
            contact.role || '', contact.email || '', contact.phone || '', contact.isPrimary ? 1 : 0]
        );
      }
      for (const address of state.addresses) {
        await transaction.execute(
          `INSERT INTO client_addresses
           (id, client_id, label, street, postal_code, city, region, country_code, is_primary)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [address.id, address.clientId, address.label || '', address.street || '',
            address.postalCode || '', address.city || '', address.region || '',
            address.countryCode || 'FR', address.isPrimary ? 1 : 0]
        );
      }
      for (const project of state.projects) {
        await transaction.execute(
          `INSERT INTO projects
           (id, client_id, name, status, technical_document_ref, quote_ref, contract_ref,
            start_date, due_date, finished_date, budget_minor, notes, archived_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [project.id, project.clientId, project.projectName, String(project.status || '0'),
            project.techRef || '', project.devisRef || '', project.contratRef || '',
            project.startDate || null, project.dueDate || null, project.finishedDate || null,
            project.budgetMinor ?? null, project.notes || '', project.archivedAt || null]
        );
      }
      for (const reference of state.documentReferences) {
        await transaction.execute(
          'INSERT INTO document_references (id, client_id, document_type, reference) VALUES (?, ?, ?, ?)',
          [reference.id, reference.clientId, reference.type, reference.ref]
        );
      }
      for (const file of state.files) {
        if (typeof file.contentBase64 !== 'string' || !/^[A-Za-z0-9+/]*={0,2}$/.test(file.contentBase64)) {
          throw new Error('Contenu de fichier invalide dans la sauvegarde.');
        }
        const content = Buffer.from(file.contentBase64, 'base64');
        if (content.length > 8 * 1024 * 1024 || content.length !== Number(file.size) ||
            content.toString('base64') !== file.contentBase64 ||
            content.subarray(0, 5).toString('ascii') !== '%PDF-' ||
            crypto.createHash('sha256').update(content).digest('hex') !== file.hash) {
          throw new Error('Le contenu ou la somme de contrôle d’un fichier de sauvegarde est invalide.');
        }
        await transaction.execute(
          `INSERT INTO stored_files
           (ref, client_id, original_filename, mime_type, document_type, size, content_hash, content, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [file.ref, file.clientId || null, file.filename, file.mime || 'application/pdf',
            file.documentType || 'AUTRE', content.length, file.hash, content, file.createdAt || null]
        );
      }
      for (const document of state.documents) {
        await transaction.execute(
          `INSERT INTO documents
           (id, client_id, project_id, document_type, status, number, jurisdiction, currency, locale,
            issue_date, due_date, version, payload_json, issued_at, archived_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [document.id, document.clientId || null, document.projectId || null, document.type,
            document.status || 'draft', document.number || null, document.jurisdiction || 'FR',
            document.currency || 'EUR', document.locale || 'fr-FR', document.issueDate || null,
            document.dueDate || null, Number(document.version || 1),
            JSON.stringify(document.payload || {}), document.issuedAt || null, document.archivedAt || null]
        );
      }
      for (const line of state.documentLines) {
        await transaction.execute(
          `INSERT INTO document_lines
           (id, document_id, position, description, quantity, unit, unit_price_minor, discount_percent, tax_percent)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [line.id, line.documentId, line.position, line.description, line.quantity,
            line.unit || 'unit', line.unitPriceMinor, line.discountPercent || 0, line.taxPercent || 0]
        );
      }
      for (const payment of state.payments) {
        await transaction.execute(
          `INSERT INTO payments (id, document_id, amount_minor, currency, paid_at, method, reference, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [payment.id, payment.documentId, payment.amountMinor, payment.currency || 'EUR',
            payment.paidAt ? toSqlTimestamp(payment.paidAt) : null, payment.method || '',
            payment.reference || '', payment.status || 'pending']
        );
      }
      for (const activity of state.activities) {
        await transaction.execute(
          `INSERT INTO activities (id, client_id, project_id, activity_type, title, description, occurred_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [activity.id, activity.clientId || null, activity.projectId || null, activity.type,
            activity.title, activity.description || '', activity.occurredAt ? toSqlTimestamp(activity.occurredAt) : null]
        );
      }
      for (const task of state.tasks) {
        await transaction.execute(
          `INSERT INTO tasks
           (id, client_id, project_id, title, description, status, priority, due_at, completed_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [task.id, task.clientId || null, task.projectId || null, task.title,
            task.description || '', task.status || 'open', task.priority || 'normal',
            task.dueAt ? toSqlTimestamp(task.dueAt) : null,
            task.completedAt ? toSqlTimestamp(task.completedAt) : null]
        );
      }
      for (const [key, value] of Object.entries(state.settings)) {
        await transaction.execute(
          'INSERT INTO app_settings (setting_key, value_json) VALUES (?, ?)',
          [key, JSON.stringify(value)]
        );
      }
      for (const [key, sequence] of Object.entries(state.sequences)) {
        await transaction.execute(
          'INSERT INTO number_sequences (sequence_key, prefix, next_value) VALUES (?, ?, ?)',
          [key, sequence.prefix, sequence.nextValue]
        );
      }
      await transaction.execute('DELETE FROM pipeline_stages');
      for (const stage of state.pipelineStages) {
        await transaction.execute(
          'INSERT INTO pipeline_stages (id, name, position, is_won, is_lost, enabled) VALUES (?, ?, ?, ?, ?, ?)',
          [stage.id, stage.name, stage.position, stage.isWon ? 1 : 0, stage.isLost ? 1 : 0, stage.enabled ? 1 : 0]
        );
      }
      return true;
    });
  }

  async listClients({ q = '', type = '', isClient = '', limit = 100, offset = 0, includeArchived = false } = {}) {
    const clauses = [];
    const params = [];
    if (!includeArchived) clauses.push('archived_at IS NULL');
    if (q) {
      clauses.push('(name LIKE ? OR first_name LIKE ? OR UC_id LIKE ? OR email LIKE ? OR phone LIKE ? OR siret LIKE ?)');
      const pattern = `%${q}%`;
      params.push(pattern, pattern, pattern, pattern, pattern, pattern);
    }
    if (type === 'B2B' || type === 'B2C') {
      clauses.push('client_type = ?');
      params.push(type);
    }
    if (isClient === '0' || isClient === '1' || isClient === 0 || isClient === 1) {
      clauses.push('is_client = ?');
      params.push(Number(isClient));
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = await this.query(
      `SELECT UC_id, client_type, name, first_name, siret, email, phone, is_client,
              pipeline_stage, source, notes, archived_at
       FROM clients ${where}
       ORDER BY name ASC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    const countRows = await this.query(`SELECT COUNT(*) AS count FROM clients ${where}`, params);
    return { rows: rows.map(mapClient), total: Number(countRows[0].count) };
  }

  async getClient(id, { includeArchived = true } = {}) {
    const rows = await this.query(
      `SELECT UC_id, client_type, name, first_name, siret, email, phone, is_client,
              pipeline_stage, source, notes, archived_at
       FROM clients WHERE UC_id = ?${includeArchived ? '' : ' AND archived_at IS NULL'} LIMIT 1`,
      [id]
    );
    if (!rows.length) return null;
    const client = mapClient(rows[0]);
    client.contacts = await this.query(
      `SELECT id, first_name AS firstName, last_name AS lastName, role, email, phone, is_primary AS isPrimary
       FROM client_contacts WHERE client_id = ? ORDER BY is_primary DESC, last_name`,
      [id]
    );
    client.addresses = await this.query(
      `SELECT id, label, street, postal_code AS postalCode, city, region, country_code AS countryCode, is_primary AS isPrimary
       FROM client_addresses WHERE client_id = ? ORDER BY is_primary DESC, label`,
      [id]
    );
    client.adresse = client.addresses[0]?.street || '';
    return client;
  }

  async importClients(clients) {
    if (!this.driver.transaction) throw new Error('Transactions de stockage indisponibles.');
    return this.driver.transaction(async transaction => {
      for (const client of clients) {
        await transaction.execute(
          `INSERT INTO clients
           (UC_id, client_type, name, first_name, siret, email, phone, is_client,
            pipeline_stage, source, notes, custom_fields_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [client.UC_id, client.type, client.nom, client.prenom || null, client.siret || null,
            client.mail || '', client.telephone || '', client.isClient ? 1 : 0,
            client.pipelineStage || (client.isClient ? 'won' : 'new'), client.source || '',
            client.notes || '', JSON.stringify(client.customFields || {})]
        );
      }
      return clients.length;
    });
  }

  async createClient(client) {
    await this.execute(
      `INSERT INTO clients
       (UC_id, client_type, name, first_name, siret, email, phone, is_client,
        pipeline_stage, source, notes, custom_fields_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        client.UC_id, client.type, client.nom, client.prenom || null, client.siret || null,
        client.mail || '', client.telephone || '', client.isClient ? 1 : 0,
        client.pipelineStage || (client.isClient ? 'won' : 'new'), client.source || '',
        client.notes || '', JSON.stringify(client.customFields || {})
      ]
    );
    if (client.contact) await this.createContact(client.UC_id, client.contact);
    if (client.address) await this.createAddress(client.UC_id, client.address);
  }

  async updateClient(id, patch) {
    const existing = await this.query(
      'SELECT UC_id FROM clients WHERE UC_id = ? AND archived_at IS NULL LIMIT 1',
      [id]
    );
    if (!existing.length) return false;
    const allowed = {
      nom: 'name', prenom: 'first_name', siret: 'siret', mail: 'email', isClient: 'is_client',
      telephone: 'phone', adresse: null, pipelineStage: 'pipeline_stage',
      source: 'source', notes: 'notes'
    };
    const updates = [];
    const params = [];
    for (const [key, column] of Object.entries(allowed)) {
      if (Object.prototype.hasOwnProperty.call(patch, key) && column) {
        updates.push(`${column} = ?`);
        params.push(key === 'isClient' ? (patch[key] ? 1 : 0) : patch[key] || '');
      }
    }
    if (updates.length) {
      updates.push('updated_at = CURRENT_TIMESTAMP');
      params.push(id);
      await this.execute(`UPDATE clients SET ${updates.join(', ')} WHERE UC_id = ?`, params);
    }
    if (Object.prototype.hasOwnProperty.call(patch, 'adresse')) {
      const addressRows = await this.query(
        'SELECT id FROM client_addresses WHERE client_id = ? AND is_primary = 1 LIMIT 1',
        [id]
      );
      if (addressRows.length) {
        await this.execute(
          'UPDATE client_addresses SET street = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
          [patch.adresse || '', addressRows[0].id]
        );
      } else if (patch.adresse) {
        await this.createAddress(id, { street: patch.adresse, isPrimary: true });
      }
    }
    return true;
  }

  async setClientStatus(id, isClient) {
    const result = await this.execute(
      `UPDATE clients SET is_client = ?, pipeline_stage = ?, updated_at = CURRENT_TIMESTAMP
       WHERE UC_id = ? AND archived_at IS NULL`,
      [isClient ? 1 : 0, isClient ? 'won' : 'new', id]
    );
    return result.affectedRows > 0;
  }

  async archiveClient(id) {
    const result = await this.execute(
      'UPDATE clients SET archived_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE UC_id = ? AND archived_at IS NULL',
      [id]
    );
    return result.affectedRows > 0;
  }

  async restoreClient(id) {
    const result = await this.execute(
      'UPDATE clients SET archived_at = NULL, updated_at = CURRENT_TIMESTAMP WHERE UC_id = ? AND archived_at IS NOT NULL',
      [id]
    );
    return result.affectedRows > 0;
  }

  async permanentlyDeleteClient(id) {
    if (!this.driver.transaction) throw new Error('Transactions de stockage indisponibles.');
    return this.driver.transaction(async transaction => {
      const clients = await transaction.query('SELECT UC_id FROM clients WHERE UC_id = ? LIMIT 1', [id]);
      if (!clients.length) return false;
      const projectIds = await transaction.query('SELECT id FROM projects WHERE client_id = ?', [id]);
      const projectPlaceholders = projectIds.map(() => '?').join(', ');
      const relatedProjects = projectIds.length ? ` OR project_id IN (${projectPlaceholders})` : '';
      const relatedParams = projectIds.map(project => project.id);

      await transaction.execute(`DELETE FROM activities WHERE client_id = ?${relatedProjects}`, [id, ...relatedParams]);
      await transaction.execute(`DELETE FROM tasks WHERE client_id = ?${relatedProjects}`, [id, ...relatedParams]);
      await transaction.execute(
        `DELETE FROM documents WHERE client_id = ?${relatedProjects}`,
        [id, ...relatedParams]
      );
      await transaction.execute('DELETE FROM stored_files WHERE client_id = ?', [id]);
      const result = await transaction.execute('DELETE FROM clients WHERE UC_id = ?', [id]);
      return result.affectedRows > 0;
    });
  }

  async createContact(clientId, contact) {
    const id = contact.id || crypto.randomUUID();
    await this.driver.transaction(async transaction => {
      if (contact.isPrimary) await transaction.execute('UPDATE client_contacts SET is_primary = 0 WHERE client_id = ?', [clientId]);
      await transaction.execute(
        `INSERT INTO client_contacts (id, client_id, first_name, last_name, role, email, phone, is_primary)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id, clientId, contact.firstName || '',
          contact.lastName || '', contact.role || '', contact.email || '',
          contact.phone || '', contact.isPrimary ? 1 : 0
        ]
      );
    });
    return id;
  }

  async createAddress(clientId, address) {
    const id = address.id || crypto.randomUUID();
    await this.driver.transaction(async transaction => {
      if (address.isPrimary) await transaction.execute('UPDATE client_addresses SET is_primary = 0 WHERE client_id = ?', [clientId]);
      await transaction.execute(
        `INSERT INTO client_addresses
         (id, client_id, label, street, postal_code, city, region, country_code, is_primary)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id, clientId, address.label || '',
          address.street || '', address.postalCode || '', address.city || '',
          address.region || '', address.countryCode || 'FR', address.isPrimary ? 1 : 0
        ]
      );
    });
    return id;
  }

  async deleteContact(clientId, contactId) {
    return this.driver.transaction(async transaction => {
      const current = await transaction.query(
        'SELECT is_primary FROM client_contacts WHERE client_id = ? AND id = ? LIMIT 1',
        [clientId, contactId]
      );
      if (!current.length) return false;
      await transaction.execute('DELETE FROM client_contacts WHERE client_id = ? AND id = ?', [clientId, contactId]);
      if (current[0].is_primary) {
        const remaining = await transaction.query(
          'SELECT id FROM client_contacts WHERE client_id = ? ORDER BY created_at LIMIT 1',
          [clientId]
        );
        if (remaining.length) await transaction.execute('UPDATE client_contacts SET is_primary = 1 WHERE id = ?', [remaining[0].id]);
      }
      return true;
    });
  }

  async deleteAddress(clientId, addressId) {
    return this.driver.transaction(async transaction => {
      const current = await transaction.query(
        'SELECT is_primary FROM client_addresses WHERE client_id = ? AND id = ? LIMIT 1',
        [clientId, addressId]
      );
      if (!current.length) return false;
      await transaction.execute('DELETE FROM client_addresses WHERE client_id = ? AND id = ?', [clientId, addressId]);
      if (current[0].is_primary) {
        const remaining = await transaction.query(
          'SELECT id FROM client_addresses WHERE client_id = ? ORDER BY created_at LIMIT 1',
          [clientId]
        );
        if (remaining.length) await transaction.execute('UPDATE client_addresses SET is_primary = 1 WHERE id = ?', [remaining[0].id]);
      }
      return true;
    });
  }

  async listDocumentReferences(clientId) {
    const rows = await this.query(
      'SELECT id, client_id AS UC_id, document_type AS docType, reference AS documentRef FROM document_references WHERE client_id = ? ORDER BY created_at DESC',
      [clientId]
    );
    return rows.map(row => ({
      id: row.id, UC_id: row.UC_id, type: row.docType, ref: row.documentRef
    }));
  }

  async listAllDocumentReferences({ limit = 500, offset = 0 } = {}) {
    return this.query(
      `SELECT d.id, d.client_id AS UC_id, d.document_type AS type, d.reference AS ref,
              COALESCE(c.name, 'Client archivé') AS clientName, COALESCE(c.client_type, '') AS clientType
       FROM document_references d
       LEFT JOIN clients c ON c.UC_id = d.client_id
       ORDER BY d.created_at DESC LIMIT ? OFFSET ?`,
      [limit, offset]
    );
  }

  async createDocumentReference(clientId, type, reference) {
    const id = crypto.randomUUID();
    await this.execute(
      'INSERT INTO document_references (id, client_id, document_type, reference) VALUES (?, ?, ?, ?)',
      [id, clientId, type, reference]
    );
    return id;
  }

  async deleteDocumentReference(id) {
    const result = await this.execute('DELETE FROM document_references WHERE id = ?', [id]);
    return result.affectedRows > 0;
  }

  async listProjects({ clientId = '', q = '', status = '', limit = 100, offset = 0, includeArchived = false } = {}) {
    const clauses = [];
    const params = [];
    if (!includeArchived) clauses.push('p.archived_at IS NULL');
    if (clientId) { clauses.push('p.client_id = ?'); params.push(clientId); }
    if (q) { clauses.push('(p.name LIKE ? OR p.quote_ref LIKE ? OR p.contract_ref LIKE ?)'); params.push(`%${q}%`, `%${q}%`, `%${q}%`); }
    if (status !== '') { clauses.push('p.status = ?'); params.push(String(status)); }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = await this.query(
      `SELECT p.id, p.client_id AS UC_id, p.name AS projectName, p.technical_document_ref AS techRef,
              p.quote_ref AS devisRef, p.contract_ref AS contratRef, p.status,
              p.finished_date AS finishedDate, c.name AS clientName, c.client_type AS clientType,
              p.start_date AS startDate, p.due_date AS dueDate, p.budget_minor AS budgetMinor, p.notes,
              p.archived_at AS archivedAt
       FROM projects p LEFT JOIN clients c ON c.UC_id = p.client_id
       ${where} ORDER BY p.created_at DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    const countRows = await this.query(
      `SELECT COUNT(*) AS count FROM projects p ${where}`,
      params
    );
    return { rows, total: Number(countRows[0].count) };
  }

  async getProject(id, { includeArchived = true } = {}) {
    const rows = await this.query(
      `SELECT p.id, p.client_id AS UC_id, p.name AS projectName, p.technical_document_ref AS techRef,
              p.quote_ref AS devisRef, p.contract_ref AS contratRef, p.status,
              p.finished_date AS finishedDate, c.name AS clientName, c.client_type AS clientType,
              p.start_date AS startDate, p.due_date AS dueDate, p.budget_minor AS budgetMinor, p.notes,
              p.archived_at AS archivedAt
       FROM projects p LEFT JOIN clients c ON c.UC_id = p.client_id
       WHERE p.id = ?${includeArchived ? '' : ' AND p.archived_at IS NULL'} LIMIT 1`,
      [id]
    );
    return rows[0] || null;
  }

  async createProject(clientId, project) {
    const id = crypto.randomUUID();
    await this.execute(
      `INSERT INTO projects
       (id, client_id, name, status, technical_document_ref, quote_ref, contract_ref,
        start_date, due_date, budget_minor, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id, clientId, project.projectName, String(project.status ?? '0'),
        project.techRef || '', project.devisRef || '', project.contratRef || '',
        project.startDate || null, project.dueDate || null,
        project.budgetMinor ?? null, project.notes || ''
      ]
    );
    return id;
  }

  async updateProject(id, patch) {
    const columns = {
      projectName: 'name', status: 'status', techRef: 'technical_document_ref',
      devisRef: 'quote_ref', contratRef: 'contract_ref', startDate: 'start_date',
      dueDate: 'due_date', finishedDate: 'finished_date', budgetMinor: 'budget_minor',
      notes: 'notes'
    };
    const assignments = [];
    const params = [];
    for (const [key, column] of Object.entries(columns)) {
      if (Object.prototype.hasOwnProperty.call(patch, key)) {
        assignments.push(`${column} = ?`);
        params.push(key === 'status' ? String(patch[key]) : patch[key]);
      }
    }
    if (!assignments.length) return false;
    assignments.push('updated_at = CURRENT_TIMESTAMP');
    params.push(id);
    const result = await this.execute(`UPDATE projects SET ${assignments.join(', ')} WHERE id = ?`, params);
    return result.affectedRows > 0;
  }

  async archiveProject(id) {
    const result = await this.execute(
      'UPDATE projects SET archived_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND archived_at IS NULL',
      [id]
    );
    return result.affectedRows > 0;
  }

  async restoreProject(id) {
    const result = await this.execute(
      'UPDATE projects SET archived_at = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND archived_at IS NOT NULL',
      [id]
    );
    return result.affectedRows > 0;
  }

  async listDocuments({ clientId = '', projectId = '', type = '', status = '', limit = 100, offset = 0 } = {}) {
    const clauses = ['archived_at IS NULL'];
    const params = [];
    if (clientId) { clauses.push('client_id = ?'); params.push(clientId); }
    if (projectId) { clauses.push('project_id = ?'); params.push(projectId); }
    if (type) { clauses.push('document_type = ?'); params.push(type); }
    if (status) { clauses.push('status = ?'); params.push(status); }
    const where = `WHERE ${clauses.join(' AND ')}`;
    const rows = await this.query(
      `SELECT id, client_id AS clientId, project_id AS projectId, document_type AS type,
              status, number, jurisdiction, currency, locale, issue_date AS issueDate,
              due_date AS dueDate, version, payload_json AS payloadJson,
              issued_at AS issuedAt, archived_at AS archivedAt,
              created_at AS createdAt, updated_at AS updatedAt
       FROM documents ${where} ORDER BY updated_at DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    const countRows = await this.query(`SELECT COUNT(*) AS count FROM documents ${where}`, params);
    return { rows: rows.map(mapDocument), total: Number(countRows[0].count) };
  }

  async getDocumentNumbering() {
    const rows = await this.query('SELECT value_json FROM app_settings WHERE setting_key = ?', ['documentNumbering']);
    return { ...DEFAULT_PREFIXES, ...parseJson(rows[0]?.value_json, {}) };
  }

  async saveDocumentNumbering(prefixes) {
    const sql = this.dialect === 'sqlite'
      ? `INSERT INTO app_settings (setting_key, value_json) VALUES (?, ?)
         ON CONFLICT(setting_key) DO UPDATE SET value_json = excluded.value_json, updated_at = CURRENT_TIMESTAMP`
      : `INSERT INTO app_settings (setting_key, value_json) VALUES (?, ?)
         ON DUPLICATE KEY UPDATE value_json = VALUES(value_json), updated_at = CURRENT_TIMESTAMP`;
    await this.execute(sql, ['documentNumbering', JSON.stringify(prefixes)]);
    return true;
  }

  async getSetting(key, fallback = null) {
    const rows = await this.query('SELECT value_json FROM app_settings WHERE setting_key = ?', [key]);
    return rows.length ? parseJson(rows[0].value_json, fallback) : fallback;
  }

  async setSetting(key, value) {
    const sql = this.dialect === 'sqlite'
      ? `INSERT INTO app_settings (setting_key, value_json) VALUES (?, ?)
         ON CONFLICT(setting_key) DO UPDATE SET value_json = excluded.value_json, updated_at = CURRENT_TIMESTAMP`
      : `INSERT INTO app_settings (setting_key, value_json) VALUES (?, ?)
         ON DUPLICATE KEY UPDATE value_json = VALUES(value_json), updated_at = CURRENT_TIMESTAMP`;
    await this.execute(sql, [key, JSON.stringify(value)]);
    return true;
  }

  async setSettings(entries) {
    if (!entries.length) return true;
    for (let index = 0; index < entries.length; index += 300) {
      const batch = entries.slice(index, index + 300);
      const values = batch.flatMap(({ key, value }) => [key, JSON.stringify(value)]);
      const pairs = batch.map(() => '(?, ?)').join(', ');
      const sql = this.dialect === 'sqlite'
        ? `INSERT INTO app_settings (setting_key, value_json) VALUES ${pairs}
           ON CONFLICT(setting_key) DO UPDATE SET value_json = excluded.value_json, updated_at = CURRENT_TIMESTAMP`
        : `INSERT INTO app_settings (setting_key, value_json) VALUES ${pairs}
           ON DUPLICATE KEY UPDATE value_json = VALUES(value_json), updated_at = CURRENT_TIMESTAMP`;
      await this.execute(sql, values);
    }
    return true;
  }

  async listSettings(prefix = '') {
    const rows = await this.query('SELECT setting_key, value_json FROM app_settings');
    return rows
      .filter(row => row.setting_key.startsWith(prefix))
      .map(row => ({ key: row.setting_key, value: parseJson(row.value_json, null) }));
  }

  async deleteSetting(key) {
    const result = await this.execute('DELETE FROM app_settings WHERE setting_key = ?', [key]);
    return result.affectedRows > 0;
  }

  async reserveDocumentNumber(type, config, issueDate = new Date()) {
    if (!this.driver.transaction) throw new Error('Transactions de stockage indisponibles.');
    return this.driver.transaction(async transaction => {
      const date = issueDate instanceof Date ? issueDate : new Date(`${String(issueDate).slice(0, 10)}T00:00:00`);
      if (Number.isNaN(date.getTime())) throw new Error('Date de numérotation invalide.');
      const mode = config.mode || 'yearly';
      const insertReservation = this.dialect === 'sqlite'
        ? 'INSERT OR IGNORE INTO document_number_reservations (document_type, number) VALUES (?, ?)'
        : 'INSERT IGNORE INTO document_number_reservations (document_type, number) VALUES (?, ?)';
      const reserve = async number => {
        const duplicate = await transaction.query(
          `SELECT 1 FROM document_number_reservations WHERE document_type = ? AND LOWER(number) = LOWER(?)
           UNION ALL SELECT 1 FROM documents WHERE document_type = ? AND LOWER(number) = LOWER(?) LIMIT 1`,
          [type, number, type, number]
        );
        if (duplicate.length) return false;
        const result = await transaction.execute(insertReservation, [type, number]);
        return Number(result.affectedRows) === 1;
      };
      if (mode === 'random') {
        for (let attempt = 0; attempt < 100; attempt += 1) {
          const number = formatConfiguredDocumentNumber({ ...config, mode, date });
          if (await reserve(number)) return number;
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
      const insertSequence = this.dialect === 'sqlite'
        ? 'INSERT OR IGNORE INTO number_sequences (sequence_key, prefix, next_value) VALUES (?, ?, 1)'
        : 'INSERT IGNORE INTO number_sequences (sequence_key, prefix, next_value) VALUES (?, ?, 1)';
      await transaction.execute(insertSequence, [sequenceKey, config.prefixEnabled === false ? '' : config.prefix || '']);
      const lock = this.dialect === 'mysql' ? ' FOR UPDATE' : '';
      const rows = await transaction.query(
        `SELECT next_value AS nextValue FROM number_sequences WHERE sequence_key = ?${lock}`,
        [sequenceKey]
      );
      let nextValue = Number(rows[0]?.nextValue || 1);
      let number;
      while (!await reserve(number = formatConfiguredDocumentNumber({ ...config, mode, date, value: nextValue }))) {
        nextValue += 1;
      }
      await transaction.execute(
        'UPDATE number_sequences SET next_value = ?, updated_at = CURRENT_TIMESTAMP WHERE sequence_key = ?',
        [nextValue + 1, sequenceKey]
      );
      return number;
    });
  }

  async claimDocumentNumber(type, number) {
    if (!this.driver.transaction) throw new Error('Transactions de stockage indisponibles.');
    const normalized = String(number || '').trim();
    if (!normalized) return false;
    return this.driver.transaction(async transaction => {
      const duplicate = await transaction.query(
        `SELECT 1 FROM document_number_reservations WHERE document_type = ? AND LOWER(number) = LOWER(?)
         UNION ALL SELECT 1 FROM documents WHERE document_type = ? AND LOWER(number) = LOWER(?) LIMIT 1`,
        [type, normalized, type, normalized]
      );
      if (duplicate.length) return false;
      const sql = this.dialect === 'sqlite'
        ? 'INSERT OR IGNORE INTO document_number_reservations (document_type, number) VALUES (?, ?)'
        : 'INSERT IGNORE INTO document_number_reservations (document_type, number) VALUES (?, ?)';
      return Number((await transaction.execute(sql, [type, normalized])).affectedRows) === 1;
    });
  }

  async issueDocument(id, reservedNumber = '') {
    if (!this.driver.transaction) throw new Error('Transactions de stockage indisponibles.');
    return this.driver.transaction(async transaction => {
      const lock = this.dialect === 'mysql' ? ' FOR UPDATE' : '';
      const documents = await transaction.query(
        `SELECT id, document_type AS type, status, issue_date AS issueDate
         FROM documents WHERE id = ? AND archived_at IS NULL${lock}`,
        [id]
      );
      if (!documents.length) return { notFound: true };
      const document = documents[0];
      if (document.status !== 'draft') return { locked: true };
      const lines = await transaction.query('SELECT quantity, unit_price_minor AS unitPriceMinor, discount_percent AS discountPercent, tax_percent AS taxPercent FROM document_lines WHERE document_id = ?', [id]);
      if (!lines.length) return { empty: true };
      const total = calculateDocumentTotalMinor(lines);
      if (document.type === 'invoice' && total <= 0) return { empty: true };
      const settings = await transaction.query(
        'SELECT value_json FROM app_settings WHERE setting_key = ?',
        ['documentNumbering']
      );
      const prefixes = { ...DEFAULT_PREFIXES, ...parseJson(settings[0]?.value_json, {}) };
      const issueDate = document.issueDate ? toIso(document.issueDate).slice(0, 10) : new Date().toISOString().slice(0, 10);
      let number = reservedNumber;
      if (number) {
        const claimed = await transaction.query(
          'SELECT 1 FROM document_number_reservations WHERE document_type = ? AND LOWER(number) = LOWER(?) LIMIT 1',
          [document.type, number]
        );
        const duplicate = await transaction.query(
          'SELECT 1 FROM documents WHERE document_type = ? AND LOWER(number) = LOWER(?) AND id <> ? LIMIT 1',
          [document.type, number, id]
        );
        if (!claimed.length || duplicate.length) return { conflict: true };
      } else {
        const year = issueDate.slice(0, 4);
        const sequenceKey = `${document.type}:${year}`;
        const insertSequence = this.dialect === 'sqlite'
          ? 'INSERT OR IGNORE INTO number_sequences (sequence_key, prefix, next_value) VALUES (?, ?, 1)'
          : 'INSERT IGNORE INTO number_sequences (sequence_key, prefix, next_value) VALUES (?, ?, 1)';
        await transaction.execute(insertSequence, [sequenceKey, prefixes[document.type]]);
        const sequences = await transaction.query(
          `SELECT prefix, next_value AS nextValue FROM number_sequences WHERE sequence_key = ?${lock}`,
          [sequenceKey]
        );
        let nextValue = Number(sequences[0].nextValue);
        number = formatDocumentNumber(prefixes[document.type], year, nextValue);
        while ((await transaction.query(
          'SELECT 1 FROM document_number_reservations WHERE document_type = ? AND LOWER(number) = LOWER(?) LIMIT 1',
          [document.type, number]
        )).length || (await transaction.query(
          'SELECT 1 FROM documents WHERE document_type = ? AND LOWER(number) = LOWER(?) LIMIT 1', [document.type, number]
        )).length) {
          nextValue += 1;
          number = formatDocumentNumber(prefixes[document.type], year, nextValue);
        }
        await transaction.execute(
          'INSERT INTO document_number_reservations (document_type, number) VALUES (?, ?)',
          [document.type, number]
        );
        await transaction.execute(
          'UPDATE number_sequences SET prefix = ?, next_value = ?, updated_at = CURRENT_TIMESTAMP WHERE sequence_key = ?',
          [prefixes[document.type], nextValue + 1, sequenceKey]
        );
      }
      await transaction.execute(
        `UPDATE documents SET number = ?, status = 'issued', issue_date = ?, issued_at = CURRENT_TIMESTAMP,
         version = version + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [number, issueDate, id]
      );
      return { id, number, status: 'issued', version: Number((await transaction.query('SELECT version FROM documents WHERE id = ?', [id]))[0].version) };
    });
  }

  async getDocument(id) {
    const rows = await this.query(
      `SELECT id, client_id AS clientId, project_id AS projectId, document_type AS type,
              status, number, jurisdiction, currency, locale, issue_date AS issueDate,
              due_date AS dueDate, version, payload_json AS payloadJson,
              issued_at AS issuedAt, archived_at AS archivedAt,
              created_at AS createdAt, updated_at AS updatedAt
       FROM documents WHERE id = ? AND archived_at IS NULL LIMIT 1`,
      [id]
    );
    if (!rows.length) return null;
    const [lines, payments] = await Promise.all([
      this.query(
        `SELECT id, document_id AS documentId, position, description, quantity, unit,
                unit_price_minor AS unitPriceMinor, discount_percent AS discountPercent,
                tax_percent AS taxPercent, created_at AS createdAt
         FROM document_lines WHERE document_id = ? ORDER BY position`,
        [id]
      ),
      this.query(
        `SELECT id, document_id AS documentId, amount_minor AS amountMinor, currency,
                paid_at AS paidAt, method, reference, status, created_at AS createdAt
         FROM payments WHERE document_id = ?`,
        [id]
      )
    ]);
    return { ...mapDocument(rows[0]), lines, payments };
  }

  async createPayment(id, payment) {
    if (!this.driver.transaction) throw new Error('Transactions de stockage indisponibles.');
    return this.driver.transaction(async transaction => {
      const lock = this.dialect === 'mysql' ? ' FOR UPDATE' : '';
      const rows = await transaction.query(
        `SELECT document_type AS type, status, currency FROM documents
         WHERE id = ? AND archived_at IS NULL${lock}`,
        [id]
      );
      if (!rows.length) return { notFound: true };
      const document = rows[0];
      if (document.type !== 'invoice' || !['issued', 'paid'].includes(document.status)) return { locked: true };
      const lines = await transaction.query(
        'SELECT quantity, unit_price_minor AS unitPriceMinor, discount_percent AS discountPercent, tax_percent AS taxPercent FROM document_lines WHERE document_id = ?',
        [id]
      );
      const total = calculateDocumentTotalMinor(lines);
      const paidRows = await transaction.query(
        "SELECT COALESCE(SUM(amount_minor), 0) AS paid FROM payments WHERE document_id = ? AND status = 'paid'",
        [id]
      );
      const paid = Number(paidRows[0].paid);
      if (paid + payment.amountMinor > total) return { exceedsBalance: true };
      const record = {
        id: crypto.randomUUID(),
        documentId: id,
        amountMinor: payment.amountMinor,
        currency: document.currency,
        paidAt: toSqlTimestamp(payment.paidAt),
        method: payment.method || '',
        reference: payment.reference || '',
        status: 'paid'
      };
      await transaction.execute(
        `INSERT INTO payments (id, document_id, amount_minor, currency, paid_at, method, reference, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'paid')`,
        [record.id, id, record.amountMinor, record.currency, record.paidAt, record.method, record.reference]
      );
      const paidMinor = paid + payment.amountMinor;
      if (paidMinor === total) {
        await transaction.execute(
          "UPDATE documents SET status = 'paid', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
          [id]
        );
      }
      return { payment: record, totalMinor: total, paidMinor };
    });
  }

  async createDocument(input) {
    const id = crypto.randomUUID();
    if (!this.driver.transaction) throw new Error('Transactions de stockage indisponibles.');
    await this.driver.transaction(async transaction => {
      await transaction.execute(
        `INSERT INTO documents
         (id, client_id, project_id, document_type, status, jurisdiction, currency, locale,
          issue_date, due_date, version, payload_json)
         VALUES (?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, 1, ?)`,
        [id, input.clientId || null, input.projectId || null, input.type,
          input.jurisdiction, input.currency, input.locale, input.issueDate || null,
          input.dueDate || null, JSON.stringify(input.payload)]
      );
      for (const [position, line] of input.lines.entries()) {
        await transaction.execute(
          `INSERT INTO document_lines
           (id, document_id, position, description, quantity, unit, unit_price_minor, discount_percent, tax_percent)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [crypto.randomUUID(), id, position, line.description, line.quantity, line.unit,
            line.unitPriceMinor, line.discountPercent, line.taxPercent]
        );
      }
    });
    return id;
  }

  async updateDocument(id, input) {
    if (!this.driver.transaction) throw new Error('Transactions de stockage indisponibles.');
    return this.driver.transaction(async transaction => {
      const rows = await transaction.query(
        'SELECT status, version FROM documents WHERE id = ? AND archived_at IS NULL',
        [id]
      );
      if (!rows.length) return { notFound: true };
      if (rows[0].status !== 'draft') return { locked: true };
      if (Number(rows[0].version) !== input.expectedVersion) return { conflict: true };
      const nextVersion = Number(rows[0].version) + 1;
      await transaction.execute(
        `UPDATE documents SET document_type = ?, client_id = ?, project_id = ?, jurisdiction = ?, currency = ?,
         locale = ?, issue_date = ?, due_date = ?, version = ?, payload_json = ?,
         updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [input.type, input.clientId || null, input.projectId || null, input.jurisdiction, input.currency,
          input.locale, input.issueDate || null, input.dueDate || null, nextVersion,
          JSON.stringify(input.payload), id]
      );
      await transaction.execute('DELETE FROM document_lines WHERE document_id = ?', [id]);
      for (const [position, line] of input.lines.entries()) {
        await transaction.execute(
          `INSERT INTO document_lines
           (id, document_id, position, description, quantity, unit, unit_price_minor, discount_percent, tax_percent)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [crypto.randomUUID(), id, position, line.description, line.quantity, line.unit,
            line.unitPriceMinor, line.discountPercent, line.taxPercent]
        );
      }
      return { updated: true, version: nextVersion };
    });
  }

  async listFiles({ clientId = '', limit = 100, offset = 0 } = {}) {
    const clause = clientId ? 'WHERE client_id = ?' : '';
    const params = clientId ? [clientId] : [];
    const rows = await this.query(
      `SELECT ref, client_id AS UC_id, original_filename AS filename, mime_type AS mime,
              document_type AS documentType, size, created_at AS createdAt
       FROM stored_files ${clause} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    return rows;
  }

  async storeFile(file) {
    await this.execute(
      `INSERT INTO stored_files
       (ref, client_id, original_filename, mime_type, document_type, size, content_hash, content)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        file.ref, file.clientId || null, file.filename, 'application/pdf',
        file.documentType || 'AUTRE', file.content.length, file.hash, file.content
      ]
    );
  }

  async findDuplicateFile(hash) {
    const rows = await this.query('SELECT ref FROM stored_files WHERE content_hash = ? LIMIT 1', [hash]);
    return rows[0] || null;
  }

  async getFile(ref) {
    const rows = await this.query(
      `SELECT ref, client_id AS UC_id, original_filename AS filename, mime_type AS mime,
              document_type AS documentType, size, created_at AS createdAt, content
       FROM stored_files WHERE ref = ? LIMIT 1`,
      [ref]
    );
    return rows[0] || null;
  }

  async deleteFile(ref) {
    const result = await this.execute('DELETE FROM stored_files WHERE ref = ?', [ref]);
    return result.affectedRows > 0;
  }

  async listActivities({ clientId = '', projectId = '', limit = 100, offset = 0 } = {}) {
    const clauses = [];
    const params = [];
    if (clientId) { clauses.push('client_id = ?'); params.push(clientId); }
    if (projectId) { clauses.push('project_id = ?'); params.push(projectId); }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = await this.query(
      `SELECT id, client_id AS clientId, project_id AS projectId, activity_type AS type,
              title, description, occurred_at AS occurredAt, created_at AS createdAt
       FROM activities ${where} ORDER BY occurred_at DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    const countRows = await this.query(`SELECT COUNT(*) AS count FROM activities ${where}`, params);
    return { rows, total: Number(countRows[0].count) };
  }

  async createActivity(activity) {
    const id = crypto.randomUUID();
    await this.execute(
      `INSERT INTO activities (id, client_id, project_id, activity_type, title, description, occurred_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, activity.clientId || null, activity.projectId || null, activity.type,
        activity.title, activity.description || '', toSqlTimestamp(activity.occurredAt)]
    );
    return id;
  }

  async listTasks({ clientId = '', projectId = '', status = '', limit = 100, offset = 0 } = {}) {
    const clauses = [];
    const params = [];
    if (clientId) { clauses.push('client_id = ?'); params.push(clientId); }
    if (projectId) { clauses.push('project_id = ?'); params.push(projectId); }
    if (status) { clauses.push('status = ?'); params.push(status); }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = await this.query(
      `SELECT id, client_id AS clientId, project_id AS projectId, title, description,
              status, priority, due_at AS dueAt, completed_at AS completedAt,
              created_at AS createdAt, updated_at AS updatedAt
       FROM tasks ${where} ORDER BY due_at ASC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    const countRows = await this.query(`SELECT COUNT(*) AS count FROM tasks ${where}`, params);
    return { rows, total: Number(countRows[0].count) };
  }

  async createTask(task) {
    const id = crypto.randomUUID();
    await this.execute(
      `INSERT INTO tasks (id, client_id, project_id, title, description, status, priority, due_at, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, task.clientId || null, task.projectId || null, task.title, task.description || '',
        task.status || 'open', task.priority || 'normal', task.dueAt ? toSqlTimestamp(task.dueAt) : null,
        task.status === 'completed' ? toSqlTimestamp(new Date()) : null]
    );
    return id;
  }

  async updateTask(id, patch) {
    const assignments = [];
    const params = [];
    if (Object.prototype.hasOwnProperty.call(patch, 'status')) {
      assignments.push('status = ?', `completed_at = ${patch.status === 'completed' ? 'CURRENT_TIMESTAMP' : 'NULL'}`);
      params.push(patch.status);
    }
    if (Object.prototype.hasOwnProperty.call(patch, 'priority')) {
      assignments.push('priority = ?');
      params.push(patch.priority);
    }
    if (Object.prototype.hasOwnProperty.call(patch, 'dueAt')) {
      assignments.push('due_at = ?');
      params.push(patch.dueAt ? toSqlTimestamp(patch.dueAt) : null);
    }
    if (!assignments.length) return false;
    assignments.push('updated_at = CURRENT_TIMESTAMP');
    params.push(id);
    const result = await this.execute(`UPDATE tasks SET ${assignments.join(', ')} WHERE id = ?`, params);
    return result.affectedRows > 0;
  }

  async deleteClientData(id) {
    await this.execute('DELETE FROM clients WHERE UC_id = ?', [id]);
  }

  async close() {
    await this.driver.close();
  }
}

function mapClient(row) {
  return {
    UC_id: row.UC_id,
    type: row.client_type,
    nom: row.name,
    prenom: row.first_name,
    siret: row.siret,
    mail: row.email,
    telephone: row.phone,
    isClient: Number(row.is_client),
    pipelineStage: row.pipeline_stage,
    source: row.source || '',
    notes: row.notes,
    archivedAt: row.archived_at
  };
}

function mapDashboardTask(row) {
  return {
    id: row.id,
    title: row.title,
    dueAt: toIso(row.dueAt),
    status: row.status,
    priority: row.priority,
    clientName: row.clientName || ''
  };
}

function mapDocument(row) {
  return {
    id: row.id,
    clientId: row.clientId,
    projectId: row.projectId,
    type: row.type,
    status: row.status,
    number: row.number,
    jurisdiction: row.jurisdiction,
    currency: row.currency,
    locale: row.locale,
    issueDate: toIso(row.issueDate),
    dueDate: toIso(row.dueDate),
    version: Number(row.version),
    payload: parseJson(row.payloadJson, {}),
    issuedAt: toIso(row.issuedAt),
    archivedAt: toIso(row.archivedAt),
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt)
  };
}

function parseJson(value, fallback) {
  if (typeof value !== 'string') return value ?? fallback;
  try {
    return JSON.parse(value);
  } catch (error) {
    throw new Error('Données JSON invalides dans la base.', { cause: error });
  }
}

function toIso(value) {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) return value.toISOString();
  const text = String(value);
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d{1,3})?$/.test(text)) {
    return `${text.replace(' ', 'T')}Z`;
  }
  return text;
}

function toSqlTimestamp(value) {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) throw new Error('Date et heure invalides.');
  return date.toISOString().slice(0, 23).replace('T', ' ');
}

module.exports = { SqlStore };
