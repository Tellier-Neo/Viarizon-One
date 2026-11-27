const fs = require('fs');
const path = require('path');
const { AsyncLocalStorage } = require('async_hooks');
const mysql = require('mysql2/promise');
const Database = require('better-sqlite3');
const { JsonStore } = require('./json-store');
const { SqlStore } = require('./sql-store');

async function openStorage(profile, dataDirectory, { initialize = true } = {}) {
  const engine = profile?.engine || 'json';
  if (engine === 'json') {
    const filePath = resolveUserPath(profile.filePath, dataDirectory, 'crm-data.json');
    const store = new JsonStore(filePath);
    if (initialize) await store.initialize();
    else await fs.promises.access(path.dirname(filePath), fs.constants.R_OK | fs.constants.W_OK);
    return store;
  }

  if (engine === 'sqlite') {
    const filePath = resolveUserPath(profile.filePath, dataDirectory, 'crm-data.sqlite');
    await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
    const db = new Database(filePath);
    db.pragma('foreign_keys = ON');
    const transactionContext = new AsyncLocalStorage();
    let operationQueue = Promise.resolve();
    const runExclusive = async operation => {
      if (transactionContext.getStore()) return operation();
      const previous = operationQueue;
      let release;
      operationQueue = new Promise(resolve => { release = resolve; });
      await previous;
      try {
        return await operation();
      } finally {
        release();
      }
    };
    const driver = {
      query: (sql, params = []) => runExclusive(() => db.prepare(sql).all(...params)),
      execute: (sql, params = []) => runExclusive(() => {
        const result = db.prepare(sql).run(...params);
        return { affectedRows: result.changes, insertId: result.lastInsertRowid };
      }),
      transaction: async callback => runExclusive(async () => {
        db.exec('BEGIN IMMEDIATE');
        try {
          const result = await transactionContext.run(true, () => callback(driver));
          db.exec('COMMIT');
          return result;
        } catch (error) {
          db.exec('ROLLBACK');
          throw error;
        }
      }),
      close: async () => db.close()
    };
    const store = new SqlStore({
      query: driver.query,
      execute: driver.execute,
      transaction: driver.transaction,
      close: driver.close
    }, 'sqlite');
    try {
      if (initialize) await store.initialize();
      else await store.health();
      return store;
    } catch (error) {
      await store.close();
      throw error;
    }
  }

  if (engine === 'mysql') {
    const config = buildMysqlConfig(profile);
    const pool = mysql.createPool(config);
    const store = new SqlStore({
      query: async (sql, params = []) => {
        const [rows] = await pool.query(sql, params);
        return rows;
      },
      execute: async (sql, params = []) => {
        const [result] = await pool.query(sql, params);
        return result;
      },
      transaction: async callback => {
        const connection = await pool.getConnection();
        const transactionDriver = {
          query: async (sql, params = []) => {
            const [rows] = await connection.query(sql, params);
            return rows;
          },
          execute: async (sql, params = []) => {
            const [result] = await connection.query(sql, params);
            return result;
          }
        };
        try {
          await connection.beginTransaction();
          const result = await callback(transactionDriver);
          await connection.commit();
          return result;
        } catch (error) {
          try {
            await connection.rollback();
          } catch (rollbackError) {
            error.rollbackError = rollbackError;
          }
          throw error;
        } finally {
          connection.release();
        }
      },
      close: async () => pool.end()
    }, 'mysql');
    try {
      if (initialize) await store.initialize();
      else await store.health();
      return store;
    } catch (error) {
      await store.close();
      throw error;
    }
  }

  throw new Error('Moteur de stockage non pris en charge.');
}

function buildMysqlConfig(profile) {
  if (!profile || typeof profile !== 'object') throw new Error('Configuration MySQL invalide.');
  const host = requiredString(profile.host, 'Hôte MySQL');
  const user = requiredString(profile.user, 'Utilisateur MySQL');
  const database = requiredString(profile.database, 'Base MySQL');
  const port = profile.port === undefined ? 3306 : Number(profile.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Port MySQL invalide.');

  const isLoopback = ['localhost', '127.0.0.1', '::1'].includes(host.toLowerCase());
  if (!isLoopback && profile.ssl !== true) {
    throw new Error('Les connexions MySQL distantes doivent utiliser TLS.');
  }
  return {
    host,
    port,
    user,
    password: typeof profile.password === 'string' ? profile.password : '',
    database,
    waitForConnections: true,
    connectionLimit: 5,
    connectTimeout: 10000,
    enableKeepAlive: true,
    ...(isLoopback ? {} : { ssl: { rejectUnauthorized: true } })
  };
}

function requiredString(value, label) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${label} requis.`);
  return value.trim();
}

function resolveUserPath(requestedPath, dataDirectory, defaultName) {
  const root = path.resolve(dataDirectory);
  const target = path.resolve(typeof requestedPath === 'string' && requestedPath.trim()
    ? requestedPath.trim()
    : path.join(root, defaultName));
  const relative = path.relative(root, target);
  if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error('Le chemin de stockage doit rester dans le dossier utilisateur de l’application.');
  }
  return target;
}

module.exports = { openStorage, buildMysqlConfig, resolveUserPath };
