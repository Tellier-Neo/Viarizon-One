// Serveur Express local pour fournir des données clients
const express = require('express');
const os = require('os');
const net = require('net');
let mysql;
try { mysql = require('mysql2/promise'); } catch(e) { /* mysql2 non installé ou pas nécessaire encore */ }

const app = express();
app.use(express.json());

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
  if (!mysql) return;
  try {
    dbPool = await mysql.createPool({
      host: 'localhost',
      user: 'root',
      password: '', // adapter si nécessaire
      database: 'viarizon', // à créer dans phpMyAdmin
      waitForConnections: true,
      connectionLimit: 5,
      namedPlaceholders: true
    });
    await dbPool.query('SELECT 1');
    console.log('[DB] Connexion MySQL OK');
  } catch (err) {
    console.warn('[DB] Connexion MySQL échouée, fallback mock:', err.message);
    dbPool = null;
  }
}

// Endpoint de test
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', db: !!dbPool });
});

// Modèle de réponse client
app.get('/api/clients', async (req, res) => {
  // Placeholder vide - renverra un tableau vide tant que la BDD réelle n'est pas branchée
  // TODO: Remplacer par requête SQL plus tard
  res.json({ clients: [], count: 0 });
});

let serverInstance = null;
async function start() {
  await initDB();
  const port = await findFreePort();
  return new Promise(resolve => {
    serverInstance = app.listen(port, '127.0.0.1', () => {
      console.log(`[SERVER] Démarré sur http://127.0.0.1:${port}`);
      resolve({ port });
    });
  });
}

module.exports = { start };
