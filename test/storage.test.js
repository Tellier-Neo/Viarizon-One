const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { buildMysqlConfig, openStorage, resolveUserPath } = require('../src/storage');

async function makeTempDirectory(t) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'crm-storage-test-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  return directory;
}

async function verifyBasicOperations(store) {
  await store.createClient({
    UC_id: 'C-001',
    type: 'B2B',
    nom: 'Entreprise Exemple',
    mail: 'contact@example.test',
    telephone: '0102030405',
    isClient: false,
    contact: { firstName: 'Alex', lastName: 'Martin', email: 'alex@example.test', isPrimary: true },
    address: { street: '1 rue du Test', city: 'Paris', postalCode: '75001', isPrimary: true }
  });

  const client = await store.getClient('C-001');
  assert.equal(client.nom, 'Entreprise Exemple');
  assert.equal(client.contacts.length, 1);
  assert.equal(client.addresses.length, 1);

  const projectId = await store.createProject('C-001', {
    projectName: 'Projet pilote',
    status: 0
  });
  const projects = await store.listProjects({ clientId: 'C-001' });
  assert.equal(projects.total, 1);
  assert.equal(projects.rows[0].id, projectId);

  const referenceId = await store.createDocumentReference('C-001', 'DEVIS', 'DVS-001');
  assert.equal((await store.listDocumentReferences('C-001'))[0].id, referenceId);

  await store.setClientStatus('C-001', true);
  assert.equal((await store.getClient('C-001')).isClient, 1);

  await store.archiveClient('C-001');
  assert.equal((await store.getClient('C-001', { includeArchived: false })), null);
  assert.equal((await store.getClient('C-001')).archivedAt !== null, true);
  await store.restoreClient('C-001');
}

test('JSON storage initializes an empty versioned profile and persists CRM records', async t => {
  const directory = await makeTempDirectory(t);
  const filePath = path.join(directory, 'crm-data.json');
  const store = await openStorage({ engine: 'json', filePath }, directory);
  await verifyBasicOperations(store);
  await store.close();

  const reopened = await openStorage({ engine: 'json', filePath }, directory);
  assert.equal((await reopened.listClients({ q: 'contact@example.test' })).total, 1);
  await reopened.close();

  const state = JSON.parse(await fs.readFile(filePath, 'utf8'));
  assert.equal(state.schemaVersion, 1);
  assert.equal(state.clients.length, 1);
});

test('SQLite storage applies the versioned schema and persists CRM records', async t => {
  const directory = await makeTempDirectory(t);
  const store = await openStorage({
    engine: 'sqlite',
    filePath: path.join(directory, 'crm-data.sqlite')
  }, directory);
  await verifyBasicOperations(store);
  const health = await store.health();
  assert.deepEqual(health, { connected: true, engine: 'sqlite' });
  await store.close();
});

test('storage paths stay in the application data directory and remote MySQL requires TLS', () => {
  const directory = path.resolve(os.tmpdir(), 'crm-safe-storage');
  assert.throws(() => resolveUserPath(path.resolve(directory, '..', 'outside.json'), directory, 'crm-data.json'), /dossier utilisateur/);
  assert.throws(() => buildMysqlConfig({
    host: 'db.example.test', user: 'crm', database: 'crm_data', ssl: false
  }), /TLS/);
  const config = buildMysqlConfig({
    host: 'db.example.test', user: 'crm', database: 'crm_data', ssl: true
  });
  assert.equal(config.ssl.rejectUnauthorized, true);
  assert.equal(config.port, 3306);
});
