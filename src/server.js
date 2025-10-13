// Serveur Express local pour fournir des données clients
const express = require('express');
const os = require('os');
const net = require('net');
const crypto = require('crypto');
let mysql;
try { mysql = require('mysql2/promise'); } catch(e) { /* mysql2 non installé ou pas nécessaire encore */ }

const app = express();

// Middleware de logs pour debug
app.use((req, res, next) => {
  console.log(`[SERVER] ${req.method} ${req.url} - ${new Date().toLocaleTimeString()}`);
  next();
});

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Détection port libre
async function findFreePort(start = 3400, end = 3999) {
  function check(port) {
    return new Promise(resolve => {
      const tester = net.createServer()
        .once('error', () => resolve(false))
        .once('listening', () => tester.once('close', () => resolve(true)).close())
        .listen(port, '127.0.0.1');
    });
  }
  for (let p = start; p <= end; p++) {
    /* eslint-disable no-await-in-loop */
    const free = await check(p);
    if (free) return p;
  }
  throw new Error('Aucun port libre trouvé');
}

// Connexion MySQL (optionnelle)
let dbPool = null;
async function initDB() {
  console.log('[DB] 🔌 Tentative connexion MySQL...');
  if (!mysql) {
    console.warn('[DB] ❌ Module mysql2 non disponible');
    return;
  }
  
  const config = {
    host: 'localhost',
    user: 'root',
    password: '', // adapter si nécessaire
    database: 'info_client', // nom de votre base de données
    waitForConnections: true,
    connectionLimit: 5,
    namedPlaceholders: true
  };
  
  console.log('[DB] 📋 Configuration:', { ...config, password: '***' });
  
  try {
    dbPool = await mysql.createPool(config);
    await dbPool.query('SELECT 1 as test');
    console.log('[DB] ✅ Connexion MySQL OK');
    
    // Test des tables principales
    const testTables = ['info_client_b2b', 'info_client_b2c', 'document_store'];
    for (const table of testTables) {
      try {
        await dbPool.query(`SELECT 1 FROM ${table} LIMIT 1`);
        console.log(`[DB] ✅ Table ${table} accessible`);
      } catch (e) {
        console.warn(`[DB] ⚠️  Table ${table} introuvable:`, e.message);
      }
    }
  } catch (err) {
    console.error('[DB] ❌ Connexion MySQL échouée:', {
      code: err.code,
      errno: err.errno,
      message: err.message,
      sqlState: err.sqlState
    });
    
    if (err.code === 'ER_BAD_DB_ERROR') {
      console.log('[DB] 💡 Conseil: Créez la base de données "info_client" dans phpMyAdmin');
    } else if (err.code === 'ECONNREFUSED') {
      console.log('[DB] 💡 Conseil: Vérifiez que MySQL/XAMPP est démarré');
    } else if (err.code === 'ER_ACCESS_DENIED_ERROR') {
      console.log('[DB] 💡 Conseil: Vérifiez les identifiants MySQL (user/password)');
    }
    
    dbPool = null;
  }
}

// Endpoint de test
app.get('/api/health', async (req, res) => {
  const health = {
    status: 'ok',
    database: {
      connected: !!dbPool,
      mysql2Available: !!mysql
    },
    timestamp: new Date().toISOString()
  };
  
  if (dbPool) {
    try {
      await dbPool.query('SELECT 1 as test');
      health.database.testQuery = 'success';
    } catch (e) {
      health.database.testQuery = 'failed';
      health.database.error = e.message;
    }
  }
  
  console.log('[SERVER] Health check:', health);
  res.json(health);
});

// Endpoint de debug pour voir le contenu brut de la table
app.get('/api/debug/files', async (req, res) => {
  if (!dbPool) return res.json({ error: 'DB indisponible' });
  try {
    // Test 1: Contenu brut de la table
    const rows = await fetchRows('SELECT * FROM document_store ORDER BY created_at DESC LIMIT 10');
    console.log('[SERVER] 🔍 Debug - Contenu table document_store:', rows);
    
    // Test 2: Nombre total d'enregistrements
    const countRows = await fetchRows('SELECT COUNT(*) as total FROM document_store');
    console.log('[SERVER] 📊 Nombre total fichiers:', countRows[0]?.total || 0);
    
    // Test 3: Structure de la table
    const structure = await fetchRows('DESCRIBE document_store');
    console.log('[SERVER] 🏗️ Structure table:', structure);
    
    res.json({ 
      files: rows, 
      count: rows.length,
      totalInDB: countRows[0]?.total || 0,
      structure: structure 
    });
  } catch (e) {
    console.log('[SERVER] ❌ Erreur debug files:', e.message);
    res.json({ error: e.message });
  }
});

// ==============================
// HELPERS SQL
// ==============================
async function fetchRows(query, params = []) {
  if (!dbPool) {
    console.log('[DB] ❌ fetchRows: dbPool non disponible');
    return [];
  }
  try {
    console.log('[DB] 🔍 Exécution requête:', query);
    console.log('[DB] 📝 Paramètres:', params);
    const [rows] = await dbPool.query(query, params);
    console.log('[DB] ✅ Requête réussie, nombre de résultats:', rows.length);
    console.log('[DB] 📊 Premiers résultats (max 3):', rows.slice(0, 3));
    return rows;
  } catch (e) {
    console.error('[DB] ❌ Erreur requête:', {
      message: e.message,
      code: e.code,
      errno: e.errno,
      sqlState: e.sqlState
    });
    console.log('[DB] 🔍 Requête qui a échoué:', query);
    console.log('[DB] 📝 Paramètres de la requête échouée:', params);
    return [];
  }
}

function mapClientRow(r) {
  return {
    UC_id: r.UC_id,
    type: r.client_type,
    nom: r.nom,
    prenom: r.prenom || null,
    siret: r.siret || null,
    telephone: r.telephone,
    mail: r.mail,
    adresse: r.adresse,
    isClient: r.isClient ? 1 : 0
  };
}

// ==============================
// GET /api/clients  (liste fusionnée)
// Filtres: ?q= &type=B2B|B2C &isClient=0|1
// ==============================
app.get('/api/clients', async (req, res) => {
  if (!dbPool) return res.json({ clients: [], count: 0, db: false });
  const { q, type, isClient } = req.query;

  let base = `
    SELECT 'B2B' AS client_type, UC_id, nom, NULL AS prenom, adresse, telephone, mail, siret, isClient
    FROM info_client_b2b
    UNION ALL
    SELECT 'B2C', UC_id, nom, prenom, adresse, telephone, mail, NULL AS siret, isClient
    FROM info_client_b2c
  `;
  // On encapsule dans une sous requête pour filtrer
  base = `SELECT * FROM ( ${base} ) AS t WHERE 1=1`;
  const params = [];
  if (q) { base += ' AND (t.nom LIKE ? OR t.UC_id LIKE ?)'; params.push(`%${q}%`, `%${q}%`); }
  if (type && (type === 'B2B' || type === 'B2C')) { base += ' AND t.client_type = ?'; params.push(type); }
  if (isClient === '0' || isClient === '1') { base += ' AND t.isClient = ?'; params.push(Number(isClient)); }
  base += ' ORDER BY t.nom ASC LIMIT 500';

  const rows = await fetchRows(base, params);
  res.json({ clients: rows.map(mapClientRow), count: rows.length, db: true });
});

// ==============================
// GET /api/clients/:ucId (info simple)
// ==============================
app.get('/api/clients/:ucId', async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'DB indisponible' });
  const { ucId } = req.params;
  const query = `SELECT * FROM (
    SELECT 'B2B' AS client_type, UC_id, nom, NULL AS prenom, adresse, telephone, mail, siret, isClient FROM info_client_b2b
    UNION ALL
    SELECT 'B2C', UC_id, nom, prenom, adresse, telephone, mail, NULL AS siret, isClient FROM info_client_b2c
  ) AS t WHERE t.UC_id = ? LIMIT 1`;
  const rows = await fetchRows(query, [ucId]);
  if (!rows.length) return res.status(404).json({ error: 'Client introuvable' });
  res.json({ client: mapClientRow(rows[0]) });
});

// ==============================
// GET /api/clients/:ucId/documents
// ==============================
app.get('/api/clients/:ucId/documents', async (req, res) => {
  if (!dbPool) return res.json({ documents: [] });
  const { ucId } = req.params;
  const docsB2B = await fetchRows('SELECT id, UC_id, typeOfDocument AS docType, documentRef FROM document_b2b WHERE UC_id = ?', [ucId]);
  const docsB2C = await fetchRows('SELECT id, UC_id, typeOfDocument AS docType, documentRef FROM document_b2c WHERE UC_id = ?', [ucId]);
  const documents = [...docsB2B, ...docsB2C].map(d => ({ id: d.id, UC_id: d.UC_id, type: d.docType, ref: d.documentRef }));
  res.json({ documents });
});

// ==============================
// GET /api/clients/:ucId/projects
// ==============================
app.get('/api/clients/:ucId/projects', async (req, res) => {
  if (!dbPool) return res.json({ projects: [] });
  const { ucId } = req.params;
  const rows = await fetchRows(`SELECT id, UC_id, projectName, TechDocumentRef, devisRef, contratRef, status, FinishedDate FROM project WHERE UC_id = ? ORDER BY id DESC LIMIT 200`, [ucId]);
  const projects = rows.map(r => ({
    id: r.id,
    UC_id: r.UC_id,
    projectName: r.projectName,
    techRef: r.TechDocumentRef,
    devisRef: r.devisRef,
    contratRef: r.contratRef,
    status: r.status,
    statusLabel: r.status === 0 ? 'En cours' : r.status === 1 ? 'Terminé' : r.status === 2 ? 'Suspendu' : 'Inconnu',
    finishedDate: r.FinishedDate
  }));
  res.json({ projects });
});

// ==============================
// GET /api/clients/:ucId/full (client + docs + projets)
// ==============================
app.get('/api/clients/:ucId/full', async (req, res) => {
  if (!dbPool) return res.json({ client: null, documents: [], projects: [] });
  const { ucId } = req.params;
  const clientQ = `SELECT * FROM (
    SELECT 'B2B' AS client_type, UC_id, nom, NULL AS prenom, adresse, telephone, mail, siret, isClient FROM info_client_b2b
    UNION ALL
    SELECT 'B2C', UC_id, nom, prenom, adresse, telephone, mail, NULL AS siret, isClient FROM info_client_b2c
  ) t WHERE UC_id = ? LIMIT 1`;
  const cRows = await fetchRows(clientQ, [ucId]);
  if (!cRows.length) return res.status(404).json({ error: 'Client introuvable' });
  const client = mapClientRow(cRows[0]);
  const docsRes = await fetchRows('SELECT id, UC_id, typeOfDocument AS docType, documentRef FROM document_b2b WHERE UC_id = ?', [ucId]);
  const docsRes2 = await fetchRows('SELECT id, UC_id, typeOfDocument AS docType, documentRef FROM document_b2c WHERE UC_id = ?', [ucId]);
  const documents = [...docsRes, ...docsRes2].map(d => ({ id: d.id, UC_id: d.UC_id, type: d.docType, ref: d.documentRef }));
  const projRes = await fetchRows('SELECT id, UC_id, projectName, TechDocumentRef, devisRef, contratRef, status, FinishedDate FROM project WHERE UC_id = ?', [ucId]);
  const projects = projRes.map(r => ({
    id: r.id,
    projectName: r.projectName,
    status: r.status,
    statusLabel: r.status === 0 ? 'En cours' : r.status === 1 ? 'Terminé' : r.status === 2 ? 'Suspendu' : 'Inconnu',
    techRef: r.TechDocumentRef,
    devisRef: r.devisRef,
    contratRef: r.contratRef,
    finishedDate: r.FinishedDate
  }));
  res.json({ client, documents, projects, meta: { countDocuments: documents.length, countProjects: projects.length } });
});

// ==============================
// POST /api/clients/:ucId/documents  { type, ref }
// ==============================
app.post('/api/clients/:ucId/documents', async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'DB indisponible' });
  const { ucId } = req.params;
  const { type, ref } = req.body || {};
  if (!type || !ref) return res.status(400).json({ error: 'Champs manquants' });
  // Déterminer table selon existence client
  const cB2B = await fetchRows('SELECT UC_id FROM info_client_b2b WHERE UC_id = ? LIMIT 1', [ucId]);
  const cB2C = cB2B.length ? [] : await fetchRows('SELECT UC_id FROM info_client_b2c WHERE UC_id = ? LIMIT 1', [ucId]);
  if (!cB2B.length && !cB2C.length) return res.status(404).json({ error: 'Client introuvable' });
  const table = cB2B.length ? 'document_b2b' : 'document_b2c';
  try {
    await dbPool.execute(`INSERT INTO ${table} (UC_id, typeOfDocument, documentRef) VALUES (?, ?, ?)`, [ucId, type, ref]);
    return res.json({ success: true });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
});

// ==============================
// POST /api/clients/:ucId/projects  { projectName, techRef, devisRef, contratRef, status }
// ==============================
app.post('/api/clients/:ucId/projects', async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'DB indisponible' });
  const { ucId } = req.params;
  const { projectName, techRef, devisRef, contratRef, status } = req.body || {};
  if (!projectName || !techRef || !devisRef || !contratRef) return res.status(400).json({ error: 'Champs manquants' });
  // Validation existence
  const exists = await fetchRows(`SELECT 1 FROM info_client_b2b WHERE UC_id = ? UNION ALL SELECT 1 FROM info_client_b2c WHERE UC_id = ? LIMIT 1`, [ucId, ucId]);
  if (!exists.length) return res.status(404).json({ error: 'Client introuvable' });
  try {
    await dbPool.execute(`INSERT INTO project (UC_id, projectName, TechDocumentRef, devisRef, contratRef, status, FinishedDate) VALUES (?,?,?,?,?,?, NULL)`, [ucId, projectName, techRef, devisRef, contratRef, status ?? 0]);
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ==============================
// PATCH /api/clients/:ucId/status  { isClient }
// ==============================
app.patch('/api/clients/:ucId/status', async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'DB indisponible' });
  const { ucId } = req.params;
  const { isClient } = req.body || {};
  if (isNaN(isClient)) return res.status(400).json({ error: 'isClient invalide' });
  // Tente update B2B puis B2C
  const [r1] = await dbPool.execute('UPDATE info_client_b2b SET isClient = ? WHERE UC_id = ?', [Number(isClient), ucId]);
  if (r1.affectedRows === 0) {
    const [r2] = await dbPool.execute('UPDATE info_client_b2c SET isClient = ? WHERE UC_id = ?', [Number(isClient), ucId]);
    if (r2.affectedRows === 0) return res.status(404).json({ error: 'Client introuvable' });
  }
  res.json({ success: true, isClient: Number(isClient) });
});

// ==============================
// POST /api/clients (création)
// ==============================
app.post('/api/clients', async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'DB indisponible' });
  const { type, UC_id, nom, prenom, siret, telephone, mail, adresse, isClient } = req.body || {};
  if (!type || !UC_id || !nom) return res.status(400).json({ error: 'Champs obligatoires manquants' });
  if (type !== 'B2B' && type !== 'B2C') return res.status(400).json({ error: 'Type invalide' });
  try {
    if (type === 'B2B') {
      if (!siret) return res.status(400).json({ error: 'SIRET requis pour B2B' });
      await dbPool.execute(
        'INSERT INTO info_client_b2b (UC_id, nom, adresse, telephone, mail, siret, isClient) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [UC_id, nom, adresse || '', telephone || '', mail || '', siret, isClient ? 1 : 0]
      );
    } else {
      if (!prenom) return res.status(400).json({ error: 'Prénom requis pour B2C' });
      await dbPool.execute(
        'INSERT INTO info_client_b2c (UC_id, nom, prenom, telephone, mail, adresse, isClient) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [UC_id, nom, prenom, telephone || '', mail || '', adresse || '', isClient ? 1 : 0]
      );
    }
    res.json({ success: true, UC_id });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'UC_id déjà existant' });
    res.status(500).json({ error: e.message });
  }
});

// ==============================
// PUT /api/clients/:ucId (modification)
// ==============================
app.put('/api/clients/:ucId', async (req, res) => {
  console.log(`[SERVER] PUT /api/clients/${req.params.ucId} - Modification client:`, req.body);
  
  if (!dbPool) return res.status(503).json({ error: 'DB indisponible' });
  
  const { ucId } = req.params;
  const { nom, prenom, telephone, mail, siret, adresse } = req.body || {};
  
  if (!nom) return res.status(400).json({ error: 'Le nom est requis' });
  
  try {
    // Déterminer le type de client (B2B ou B2C) en vérifiant d'abord B2B
    const [b2bRows] = await dbPool.execute('SELECT UC_id FROM info_client_b2b WHERE UC_id = ?', [ucId]);
    const [b2cRows] = await dbPool.execute('SELECT UC_id FROM info_client_b2c WHERE UC_id = ?', [ucId]);
    
    if (b2bRows.length > 0) {
      // Client B2B
      if (!siret) return res.status(400).json({ error: 'SIRET requis pour un client B2B' });
      await dbPool.execute(
        'UPDATE info_client_b2b SET nom = ?, telephone = ?, mail = ?, siret = ?, adresse = ? WHERE UC_id = ?',
        [nom, telephone || '', mail || '', siret, adresse || '', ucId]
      );
      console.log(`[SERVER] Client B2B ${ucId} modifié avec succès`);
    } else if (b2cRows.length > 0) {
      // Client B2C
      if (!prenom) return res.status(400).json({ error: 'Prénom requis pour un client B2C' });
      await dbPool.execute(
        'UPDATE info_client_b2c SET nom = ?, prenom = ?, telephone = ?, mail = ?, adresse = ? WHERE UC_id = ?',
        [nom, prenom, telephone || '', mail || '', adresse || '', ucId]
      );
      console.log(`[SERVER] Client B2C ${ucId} modifié avec succès`);
    } else {
      return res.status(404).json({ error: 'Client non trouvé' });
    }
    
    res.json({ success: true, message: 'Client modifié avec succès' });
    
  } catch (e) {
    console.error('[SERVER] Erreur modification client:', e);
    res.status(500).json({ error: e.message });
  }
});

// ==============================
// GET /api/clients/:ucId/files
// ==============================
app.get('/api/clients/:ucId/files', async (req, res) => {
  if (!dbPool) return res.json({ files: [] });
  const { ucId } = req.params;
  const rows = await fetchRows('SELECT id, ref, original_filename, mime_type, document_type, size, created_at FROM document_store WHERE UC_id = ? ORDER BY created_at DESC', [ucId]);
  const files = rows.map(r => ({
    id: r.id,
    ref: r.ref,
    filename: r.original_filename,
    mime: r.mime_type,
    documentType: r.document_type,
    size: r.size,
    createdAt: r.created_at
  }));
  res.json({ files });
});

// ==============================
// POST /api/clients/:ucId/files  { ref, filename, mime, dataBase64 }
// ==============================
app.post('/api/clients/:ucId/files', async (req, res) => {
  console.log(`[SERVER] POST /api/clients/${req.params.ucId}/files - Upload fichier:`, {
    ref: req.body?.ref,
    filename: req.body?.filename,
    mime: req.body?.mime,
    dataSize: req.body?.dataBase64?.length || 0
  });
  if (!dbPool) {
    console.log('[SERVER] Erreur: DB indisponible');
    return res.status(503).json({ error: 'DB indisponible' });
  }
  const { ucId } = req.params;
  const { ref, filename, mime, dataBase64 } = req.body || {};
  if (!ref || !filename || !dataBase64) {
    console.log('[SERVER] Erreur: Champs manquants pour upload fichier client');
    return res.status(400).json({ error: 'Champs manquants' });
  }
  console.log('[SERVER] Début traitement upload fichier client...');
  
  // Vérification client existe
  const exists = await fetchRows(`SELECT 1 FROM info_client_b2b WHERE UC_id = ? UNION ALL SELECT 1 FROM info_client_b2c WHERE UC_id = ? LIMIT 1`, [ucId, ucId]);
  if (!exists.length) return res.status(404).json({ error: 'Client introuvable' });
  
  try {
    // Décode base64
    const buffer = Buffer.from(dataBase64, 'base64');
    const sizeBytes = buffer.length;
    
    // Limite 8Mo
    if (sizeBytes > 8 * 1024 * 1024) return res.status(413).json({ error: 'Fichier trop volumineux (max 8Mo)' });
    
    // Hash SHA256
    const crypto = require('crypto');
    const hash = crypto.createHash('sha256').update(buffer).digest('hex');
    
    // Insert
    await dbPool.execute(
      'INSERT INTO document_store (ref, UC_id, original_filename, mime_type, document_type, size, content_hash, content) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [ref, ucId, filename, mime || 'application/pdf', req.body.documentType || 'AUTRE', sizeBytes, hash, buffer]
    );
    
    console.log(`[SERVER] Succès: Fichier ${ref} uploadé pour client ${ucId}`);
    res.json({ success: true, ref, size: sizeBytes, hash });
  } catch (e) {
    console.log('[SERVER] Erreur upload client:', e.message);
    if (e.code === 'ER_DUP_ENTRY') {
      console.log('[SERVER] Erreur: Référence dupliquée');
      return res.status(409).json({ error: 'Référence déjà existante' });
    }
    res.status(500).json({ error: e.message });
  }
});



// ==============================
// GET /api/projects (vue globale)
// ==============================
app.get('/api/projects', async (req, res) => {
  if (!dbPool) return res.json({ projects: [] });
  const query = `
    SELECT p.id, p.UC_id, p.projectName, p.TechDocumentRef, p.devisRef, p.contratRef, p.status, p.FinishedDate,
           COALESCE(b.nom, c.nom) AS clientName,
           CASE WHEN b.UC_id IS NOT NULL THEN 'B2B' ELSE 'B2C' END AS clientType
    FROM project p
    LEFT JOIN info_client_b2b b ON b.UC_id = p.UC_id
    LEFT JOIN info_client_b2c c ON c.UC_id = p.UC_id
    ORDER BY p.id DESC LIMIT 200`;
  const rows = await fetchRows(query);
  const projects = rows.map(r => ({
    id: r.id,
    UC_id: r.UC_id,
    projectName: r.projectName,
    clientName: r.clientName,
    clientType: r.clientType,
    techRef: r.TechDocumentRef,
    devisRef: r.devisRef,
    contratRef: r.contratRef,
    status: r.status,
    statusLabel: r.status === 0 ? 'En cours' : r.status === 1 ? 'Terminé' : r.status === 2 ? 'Suspendu' : 'Inconnu',
    finishedDate: r.FinishedDate
  }));
  res.json({ projects });
});

// ==============================
// GET /api/documents/all (vue globale documents)
// ==============================
app.get('/api/documents/all', async (req, res) => {
  if (!dbPool) return res.json({ documents: [] });
  const query = `
    SELECT d.id, d.UC_id, d.typeOfDocument AS type, d.documentRef AS ref, 
           COALESCE(b.nom, 'Client B2B') AS clientName, 'B2B' AS clientType
    FROM document_b2b d
    LEFT JOIN info_client_b2b b ON b.UC_id = d.UC_id
    UNION ALL
    SELECT d.id, d.UC_id, d.typeOfDocument AS type, d.documentRef AS ref,
           COALESCE(c.nom, 'Client B2C') AS clientName, 'B2C' AS clientType  
    FROM document_b2c d
    LEFT JOIN info_client_b2c c ON c.UC_id = d.UC_id
    ORDER BY id DESC LIMIT 500`;
  const rows = await fetchRows(query);
  res.json({ documents: rows });
});

// ==============================
// GET /api/files/all (vue globale fichiers PDF)
// ==============================
app.get('/api/files/all', async (req, res) => {
  console.log('[SERVER] 📂 GET /api/files/all - Récupération de tous les fichiers PDF');
  if (!dbPool) {
    console.log('[SERVER] ❌ DB indisponible pour /api/files/all');
    return res.json({ files: [] });
  }
  // Requête adaptative selon la structure de la table
  let query = `
    SELECT ref, UC_id, original_filename AS filename, size, created_at AS createdAt,
           CASE 
             WHEN UC_id = 'GLOBAL' THEN 'Document global'
             ELSE CONCAT('Client: ', UC_id)
           END AS clientName
    FROM document_store
    ORDER BY created_at DESC LIMIT 500`;
  
  // Vérifier si la colonne document_type existe
  try {
    const structureCheck = await fetchRows('DESCRIBE document_store');
    const hasDocumentType = structureCheck.some(col => col.Field === 'document_type');
    console.log('[SERVER] 🏗️ Colonne document_type existe:', hasDocumentType);
    
    if (hasDocumentType) {
      query = `
        SELECT ref, UC_id, original_filename AS filename, document_type, size, created_at AS createdAt,
               CASE 
                 WHEN UC_id = 'GLOBAL' THEN 'Document global'
                 ELSE CONCAT('Client: ', UC_id)
               END AS clientName
        FROM document_store
        ORDER BY created_at DESC LIMIT 500`;
    } else {
      console.log('[SERVER] ⚠️ Colonne document_type manquante, utilisation requête de base');
    }
  } catch (e) {
    console.log('[SERVER] ❌ Erreur vérification structure:', e.message);
  }
  console.log('[SERVER] 🔍 Exécution requête files/all:', query);
  console.log('[SERVER] ⏳ Appel fetchRows...');
  const rows = await fetchRows(query);
  console.log('[SERVER] 📋 Résultat brut fetchRows reçu:', {
    type: typeof rows,
    isArray: Array.isArray(rows),
    length: rows?.length,
    data: rows
  });
  console.log(`[SERVER] 📊 Trouvé ${rows.length} fichiers PDF dans document_store`);
  if (rows.length > 0) {
    console.log('[SERVER] 📄 Détail fichiers:', rows.map(r => ({ 
      ref: r.ref, 
      UC_id: r.UC_id, 
      filename: r.filename, 
      document_type: r.document_type,
      clientName: r.clientName 
    })));
  } else {
    console.log('[SERVER] ⚠️  Aucun fichier trouvé - Vérifiez que la table document_store contient des données');
    console.log('[SERVER] 🔍 Test de base: SELECT COUNT(*) FROM document_store');
    const countTest = await fetchRows('SELECT COUNT(*) as total FROM document_store');
    console.log('[SERVER] 📊 Résultat COUNT:', countTest);
  }
  
  const responseData = { files: rows };
  console.log('[SERVER] 📤 Envoi réponse JSON:', {
    statusCode: 200,
    responseType: typeof responseData,
    filesCount: responseData.files?.length || 0,
    response: responseData
  });
  res.json(responseData);
});

// ==============================
// GET /api/files/:ref (téléchargement PDF)
// ==============================
app.get('/api/files/:ref', async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'DB indisponible' });
  const { ref } = req.params;
  const rows = await fetchRows('SELECT original_filename, mime_type, content FROM document_store WHERE ref = ? LIMIT 1', [ref]);
  if (!rows.length) return res.status(404).json({ error: 'Fichier introuvable' });
  
  const file = rows[0];
  res.setHeader('Content-Type', file.mime_type);
  res.setHeader('Content-Disposition', `inline; filename="${file.original_filename}"`);
  res.send(file.content);
});

// ==============================
// DELETE /api/documents/:id (supprimer référence document)
// ==============================
app.delete('/api/documents/:id', async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'DB indisponible' });
  const { id } = req.params;
  try {
    // Essayer les deux tables
    let result = await dbPool.execute('DELETE FROM document_b2b WHERE id = ?', [id]);
    if (result[0].affectedRows === 0) {
      result = await dbPool.execute('DELETE FROM document_b2c WHERE id = ?', [id]);
    }
    if (result[0].affectedRows === 0) {
      return res.status(404).json({ error: 'Document introuvable' });
    }
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ==============================
// DELETE /api/files/:ref (supprimer fichier PDF)
// ==============================
app.delete('/api/files/:ref', async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'DB indisponible' });
  const { ref } = req.params;
  try {
    const result = await dbPool.execute('DELETE FROM document_store WHERE ref = ?', [ref]);
    if (result[0].affectedRows === 0) {
      return res.status(404).json({ error: 'Fichier introuvable' });
    }
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});




// ==============================
// DELETE /api/clients/:ucId (suppression client + dépendances)
// Sécurisé via transaction. Supprime:
// - document_store (fichiers binaires liés au client)
// - document_b2b / document_b2c (références documents)
// - project (projets liés au client)
// - info_client_b2b / info_client_b2c (fiche client)
// Paramètres optionnels:
//   ?dryRun=1 -> ne supprime pas, renvoie les compteurs estimés
// ==============================
app.delete('/api/clients/:ucId', async (req, res) => {
  if (!dbPool) return res.status(503).json({ error: 'DB indisponible' });
  const { ucId } = req.params;
  const dryRun = req.query.dryRun === '1' || req.query.dryRun === 'true';

  try {
    // Déterminer l'existence et le type du client
    const [b2bExist] = await dbPool.execute('SELECT 1 FROM info_client_b2b WHERE UC_id = ? LIMIT 1', [ucId]);
    const [b2cExist] = await dbPool.execute('SELECT 1 FROM info_client_b2c WHERE UC_id = ? LIMIT 1', [ucId]);
    const existsB2B = Array.isArray(b2bExist) ? b2bExist.length > 0 : b2bExist?.affectedRows > 0;
    const existsB2C = Array.isArray(b2cExist) ? b2cExist.length > 0 : b2cExist?.affectedRows > 0;

    if (!existsB2B && !existsB2C) {
      return res.status(404).json({ error: 'Client introuvable' });
    }

    // Compteurs prévisionnels
    const [[docStoreCnt]] = await dbPool.query('SELECT COUNT(*) as n FROM document_store WHERE UC_id = ?', [ucId]);
    const [[docB2BCnt]] = await dbPool.query('SELECT COUNT(*) as n FROM document_b2b WHERE UC_id = ?', [ucId]);
    const [[docB2CCnt]] = await dbPool.query('SELECT COUNT(*) as n FROM document_b2c WHERE UC_id = ?', [ucId]);
    const [[projCnt]] = await dbPool.query('SELECT COUNT(*) as n FROM project WHERE UC_id = ?', [ucId]);

    if (dryRun) {
      return res.json({
        dryRun: true,
        existsB2B,
        existsB2C,
        toDelete: {
          document_store: docStoreCnt?.n || 0,
          document_b2b: docB2BCnt?.n || 0,
          document_b2c: docB2CCnt?.n || 0,
          project: projCnt?.n || 0,
          clientRows: (existsB2B ? 1 : 0) + (existsB2C ? 1 : 0)
        }
      });
    }

    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      const [delStore] = await conn.execute('DELETE FROM document_store WHERE UC_id = ?', [ucId]);
      const [delDocB2B] = await conn.execute('DELETE FROM document_b2b WHERE UC_id = ?', [ucId]);
      const [delDocB2C] = await conn.execute('DELETE FROM document_b2c WHERE UC_id = ?', [ucId]);
      const [delProj] = await conn.execute('DELETE FROM project WHERE UC_id = ?', [ucId]);

      // Supprimer la fiche client (dans les deux tables par sécurité)
      const [delB2B] = await conn.execute('DELETE FROM info_client_b2b WHERE UC_id = ?', [ucId]);
      const [delB2C] = await conn.execute('DELETE FROM info_client_b2c WHERE UC_id = ?', [ucId]);

      await conn.commit();

      return res.json({
        success: true,
        deleted: {
          document_store: delStore?.affectedRows || 0,
          document_b2b: delDocB2B?.affectedRows || 0,
          document_b2c: delDocB2C?.affectedRows || 0,
          project: delProj?.affectedRows || 0,
          client_b2b: delB2B?.affectedRows || 0,
          client_b2c: delB2C?.affectedRows || 0
        }
      });
    } catch (err) {
      try { await dbPool.query('ROLLBACK'); } catch (_) {}
      console.error('[SERVER] ❌ Suppression client échouée:', err);
      return res.status(500).json({ error: err.message });
    } finally {
      try { await dbPool.query('COMMIT'); } catch (_) {}
    }
  } catch (e) {
    console.error('[SERVER] ❌ Erreur DELETE /api/clients/:ucId:', e);
    res.status(500).json({ error: e.message });
  }
});




// ==============================
// POST /api/files/global (upload PDF sans client spécifique)
// ==============================
app.post('/api/files/global', async (req, res) => {
  console.log('[SERVER] POST /api/files/global - Upload PDF global:', {
    ref: req.body?.ref,
    filename: req.body?.filename,
    mime: req.body?.mime,
    dataSize: req.body?.dataBase64?.length || 0
  });
  if (!dbPool) {
    console.log('[SERVER] Erreur: DB indisponible');
    return res.status(503).json({ error: 'DB indisponible' });
  }
  const { ref, filename, mime, dataBase64 } = req.body || {};
  if (!ref || !filename || !dataBase64) {
    console.log('[SERVER] Erreur: Champs manquants pour upload global');
    return res.status(400).json({ error: 'Champs manquants' });
  }
  
  try {
    console.log('[SERVER] Début traitement upload PDF global...');
    const buffer = Buffer.from(dataBase64, 'base64');
    const crypto = require('crypto');
    const hash = crypto.createHash('sha256').update(buffer).digest('hex');
    
    // Vérifier si le fichier existe déjà (même hash)
    const existing = await fetchRows('SELECT ref FROM document_store WHERE content_hash = ? LIMIT 1', [hash]);
    if (existing.length) {
      return res.status(409).json({ error: `Fichier identique déjà stocké avec la référence: ${existing[0].ref}` });
    }
    
    await dbPool.execute(
      `INSERT INTO document_store (ref, UC_id, original_filename, mime_type, document_type, size, content_hash, content, created_at) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
      [ref, 'GLOBAL', filename, mime, req.body.documentType || 'AUTRE', buffer.length, hash, buffer]
    );
    
    console.log(`[SERVER] ✅ Succès: Fichier PDF global ${ref} uploadé`);
    console.log('[SERVER] 🔍 Vérification post-upload: SELECT COUNT(*) FROM document_store');
    const verifyCount = await fetchRows('SELECT COUNT(*) as total FROM document_store');
    console.log('[SERVER] 📊 Nombre total après upload:', verifyCount);
    res.json({ success: true, message: 'Fichier uploadé avec succès' });
  } catch (e) {
    console.log('[SERVER] Erreur upload:', e.message);
    if (e.code === 'ER_DUP_ENTRY') {
      console.log('[SERVER] Erreur: Référence dupliquée');
      return res.status(409).json({ error: 'Cette référence existe déjà' });
    }
    res.status(500).json({ error: e.message });
  }
});

let serverInstance = null;
async function start() {
  await initDB();
  const port = await findFreePort();
  return new Promise(resolve => {
    serverInstance = app.listen(port, '127.0.0.1', () => {
      console.log(`[SERVER] 🚀 Démarré sur http://127.0.0.1:${port}`);
      console.log(`[SERVER] 📝 Logs détaillés activés pour debug`);
      resolve({ port });
    });
  });
}

module.exports = { start };
