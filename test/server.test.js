const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const mysqlEnvironment = {
  MYSQL_HOST: process.env.MYSQL_HOST,
  MYSQL_USER: process.env.MYSQL_USER,
  MYSQL_PASSWORD: process.env.MYSQL_PASSWORD,
  MYSQL_DATABASE: process.env.MYSQL_DATABASE,
  MYSQL_PORT: process.env.MYSQL_PORT,
  MYSQL_SSL: process.env.MYSQL_SSL
};
process.env.MYSQL_USER = '';
process.env.MYSQL_DATABASE = '';

const { decodePdfUpload, start, stop, transferStorage, saveSharedApplicationPreferences, saveGeneratedPdf } = require('../src/server');

test('PDF uploads validate MIME, signature and maximum size', () => {
  const validPdf = Buffer.from('%PDF-1.7\nsample').toString('base64');
  assert.equal(decodePdfUpload(validPdf, 'application/pdf', 'sample.pdf').subarray(0, 5).toString(), '%PDF-');
  assert.throws(() => decodePdfUpload(validPdf, 'text/plain', 'sample.pdf'), { status: 415 });
  assert.throws(() => decodePdfUpload(Buffer.from('not a PDF').toString('base64'), 'application/pdf', 'sample.pdf'), { status: 415 });

  const oversized = Buffer.alloc(8 * 1024 * 1024 + 1);
  oversized.write('%PDF-');
  assert.throws(() => decodePdfUpload(oversized.toString('base64'), 'application/pdf', 'large.pdf'), { status: 413 });
});

test('local API requires its per-process token and reports unavailable storage', async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'crm-server-test-'));
  const config = await start({ profile: { engine: 'unsupported' }, dataDirectory: directory });
  t.after(async () => {
    await stop();
    await fs.rm(directory, { recursive: true, force: true });
    for (const [key, value] of Object.entries(mysqlEnvironment)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  const endpoint = `http://127.0.0.1:${config.port}`;
  const preflight = await fetch(`${endpoint}/api/clients`, {
    method: 'OPTIONS',
    headers: {
      Origin: 'null',
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'content-type,x-crm-token'
    }
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), 'null');
  const blockedOrigin = await fetch(`${endpoint}/api/health`, {
    headers: { Origin: 'https://untrusted.example', 'X-CRM-Token': config.token }
  });
  assert.equal(blockedOrigin.status, 403);
  const unauthorized = await fetch(`${endpoint}/api/health`);
  assert.equal(unauthorized.status, 401);

  const headers = { 'X-CRM-Token': config.token };
  const healthResponse = await fetch(`${endpoint}/api/health`, { headers });
  assert.equal(healthResponse.status, 200);
  assert.equal((await healthResponse.json()).database.connected, false);

  const clientsResponse = await fetch(`${endpoint}/api/clients`, { headers });
  assert.equal(clientsResponse.status, 503);
  assert.equal((await clientsResponse.json()).clients, undefined);
});

for (const engine of ['json', 'sqlite']) {
  test(`local API supports CRM workflows with ${engine} storage`, async t => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), `crm-api-${engine}-`));
    const extension = engine === 'json' ? 'json' : 'sqlite';
    const config = await start({
      profile: { engine, filePath: path.join(directory, `profile.${extension}`) },
      dataDirectory: directory
    });
    await saveSharedApplicationPreferences({
      company: {},
      documents: { numbering: {
        quote: { prefixEnabled: true, prefix: 'DEV', mode: 'yearly' },
        invoice: { prefixEnabled: true, prefix: 'FAC', mode: 'yearly' },
        contract: { prefixEnabled: true, prefix: 'CTR', mode: 'yearly' }
      } }
    });
    t.after(async () => {
      await stop();
      await fs.rm(directory, { recursive: true, force: true });
    });

    const endpoint = `http://127.0.0.1:${config.port}`;
    const headers = { 'X-CRM-Token': config.token, 'Content-Type': 'application/json' };
    const request = (url, method, body) => fetch(`${endpoint}${url}`, {
      method,
      headers,
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });

    const createClient = await request('/api/clients', 'POST', {
      type: 'B2B', UC_id: `API-${engine}`, nom: 'Client API', mail: 'api@example.test', isClient: 1
    });
    assert.equal(createClient.status, 200);

    const stagesResponse = await request('/api/pipeline-stages', 'GET');
    const pipelineStages = (await stagesResponse.json()).stages;
    assert.equal(pipelineStages.length, 5);
    const renamedStages = pipelineStages.map(stage =>
      stage.id === 'proposal' ? { ...stage, id: 'review', name: 'À examiner' } : stage
    );
    assert.equal((await request('/api/pipeline-stages', 'PUT', { stages: renamedStages })).status, 200);

    const csv = [
      'UC_id,type,nom,prenom,mail,telephone,siret,isClient,source,notes',
      'CSV-ID,B2B,"CSV, Client",,csv@example.test,,,0,Import,"=SUM(1,1)"'
    ].join('\r\n');
    const previewResponse = await request('/api/clients/import.csv', 'POST', { csv });
    const preview = await previewResponse.json();
    assert.equal(preview.ready, true);
    assert.equal(preview.validCount, 1);
    assert.equal((await request('/api/clients/import.csv', 'POST', { csv, confirm: true })).status, 201);
    const importedClient = await request('/api/clients/CSV-ID', 'GET');
    assert.equal((await importedClient.json()).client.nom, 'CSV, Client');
    assert.equal((await request('/api/clients/CSV-ID/pipeline', 'PATCH', {
      stageId: 'qualified', source: 'Import'
    })).status, 200);
    const usedStages = renamedStages.filter(stage => stage.id !== 'qualified');
    assert.equal((await request('/api/pipeline-stages', 'PUT', { stages: usedStages })).status, 409);
    const duplicatePreview = await request('/api/clients/import.csv', 'POST', { csv });
    assert.equal((await duplicatePreview.json()).ready, false);
    const csvExport = await request('/api/clients/export.csv', 'GET');
    assert.match(csvExport.headers.get('content-disposition'), /clients\.csv/);
    const exportedCsv = await csvExport.text();
    assert.ok(exportedCsv.includes(`"'=SUM(1,1)"`), exportedCsv);

    const createContact = await request(`/api/clients/API-${engine}/contacts`, 'POST', {
      firstName: 'Contact', lastName: engine, email: 'contact@example.test', isPrimary: true
    });
    assert.equal(createContact.status, 201);
    const primaryContactId = (await createContact.json()).id;
    const secondContact = await request(`/api/clients/API-${engine}/contacts`, 'POST', {
      firstName: 'Second', lastName: 'Contact'
    });
    assert.equal(secondContact.status, 201);
    const createAddress = await request(`/api/clients/API-${engine}/addresses`, 'POST', {
      street: '1 rue du Test', city: 'Paris', isPrimary: true
    });
    assert.equal(createAddress.status, 201);
    const primaryAddressId = (await createAddress.json()).id;
    const secondAddress = await request(`/api/clients/API-${engine}/addresses`, 'POST', {
      street: '2 rue du Test', city: 'Lyon'
    });
    assert.equal(secondAddress.status, 201);
    assert.equal((await request(`/api/clients/API-${engine}/contacts/${primaryContactId}`, 'DELETE')).status, 200);
    assert.equal((await request(`/api/clients/API-${engine}/addresses/${primaryAddressId}`, 'DELETE')).status, 200);
    const clientProfile = await request(`/api/clients/API-${engine}`, 'GET');
    const profileData = (await clientProfile.json()).client;
    assert.equal(profileData.contacts.length, 1);
    assert.equal(Boolean(profileData.contacts[0].isPrimary), true);
    assert.equal(profileData.addresses[0].city, 'Lyon');
    assert.equal(profileData.adresse, '2 rue du Test');

    const differentStorage = await request('/api/storage/configure', 'POST', {
      confirmSchema: true,
      profile: {
        engine: engine === 'json' ? 'sqlite' : 'json',
        filePath: path.join(directory, 'other-storage.db')
      }
    });
    assert.equal(differentStorage.status, 409);

    const createProject = await request(`/api/clients/API-${engine}/projects`, 'POST', {
      projectName: 'Projet API', status: 0
    });
    assert.equal(createProject.status, 201);
    const projectId = (await createProject.json()).id;
    const generatedPdf = await saveGeneratedPdf({
      clientId: `API-${engine}`, projectId, documentType: 'DEVIS', reference: `DEV-PROJECT-${engine}`,
      filename: 'devis.pdf', content: Buffer.from('%PDF-1.7\nproject')
    });
    assert.equal(generatedPdf.success, true);
    const projectList = await request(`/api/clients/API-${engine}/projects`, 'GET').then(response => response.json());
    assert.equal(projectList.projects.find(project => project.id === projectId).devisRef, `DEV-PROJECT-${engine}`);

    const createTask = await request('/api/tasks', 'POST', {
      clientId: `API-${engine}`, projectId, title: 'Relancer le client', priority: 'high'
    });
    assert.equal(createTask.status, 201);
    const taskId = (await createTask.json()).id;
    assert.equal((await request(`/api/tasks/${taskId}`, 'PATCH', { status: 'completed' })).status, 200);
    assert.equal((await request('/api/tasks?status=completed', 'GET')).status, 200);
    assert.equal((await request('/api/activities', 'POST', {
      clientId: `API-${engine}`, projectId, title: 'Appel client', type: 'call'
    })).status, 201);
    assert.equal((await request('/api/activities?clientId=API-' + engine, 'GET')).status, 200);

    const draftResponse = await request('/api/documents', 'POST', {
      type: 'quote',
      clientId: `API-${engine}`,
      projectId,
      jurisdiction: 'FR',
      currency: 'EUR',
      payload: { title: 'Offre de test' },
      lines: [{
        description: 'Prestation',
        quantity: 2,
        unit: 'heure',
        unitPriceMinor: 7500,
        discountPercent: 10,
        taxPercent: 20
      }]
    });
    assert.equal(draftResponse.status, 201);
    const draftId = (await draftResponse.json()).id;
    const savedDraftResponse = await request(`/api/documents/${draftId}`, 'GET');
    const savedDraft = (await savedDraftResponse.json()).document;
    assert.equal(savedDraft.status, 'draft');
    assert.equal(savedDraft.version, 1);
    assert.equal(savedDraft.lines[0].description, 'Prestation');
    assert.equal(savedDraft.payload.title, 'Offre de test');

    const updateDraft = await request(`/api/documents/${draftId}`, 'PUT', {
      type: 'quote',
      clientId: `API-${engine}`,
      projectId,
      jurisdiction: 'FR',
      currency: 'EUR',
      expectedVersion: 1,
      payload: { title: 'Offre actualisée' },
      lines: [{
        description: 'Prestation actualisée',
        quantity: 1,
        unit: 'forfait',
        unitPriceMinor: 12500
      }]
    });
    assert.equal(updateDraft.status, 200);
    assert.equal((await updateDraft.json()).version, 2);
    assert.equal((await request(`/api/documents/${draftId}`, 'PUT', {
      type: 'quote',
      clientId: `API-${engine}`,
      projectId,
      expectedVersion: 1,
      payload: {},
      lines: []
    })).status, 409);
    assert.equal((await request('/api/documents?clientId=API-' + engine, 'GET')).status, 200);

    const numbering = await request('/api/document-numbering', 'PUT', {
      prefixes: { quote: 'DEV-', invoice: 'INV-', contract: 'CTR-', specification: 'CDC-', credit_note: 'AVOIR-' }
    });
    assert.equal(numbering.status, 200);

    const allocatedNumbers = [];
    for (let index = 0; index < 2; index += 1) {
      const allocation = await request('/api/document-numbers/next', 'POST', {
        type: 'quote', date: '2026-02-01'
      });
      assert.equal(allocation.status, 200);
      allocatedNumbers.push((await allocation.json()).number);
    }
    assert.deepEqual(allocatedNumbers, ['DEV-2026-000001', 'DEV-2026-000002']);
    const catalogItem = await request('/api/catalog-items', 'POST', {
      name: 'Maintenance annuelle', category: 'Support', description: 'Mise à jour et assistance',
      unit: 'forfait', priceMinor: 12500, taxPercent: 20
    });
    assert.equal(catalogItem.status, 201);
    const catalogItems = (await catalogItem.json()).items;
    assert.equal(catalogItems[0].name, 'Maintenance annuelle');
    assert.equal((await request('/api/catalog-items', 'POST', { name: 'Invalide', priceMinor: -1 })).status, 400);
    assert.equal((await request(`/api/catalog-items/${catalogItems[0].id}`, 'DELETE')).status, 200);
    assert.equal((await request('/api/document-numbers/claim', 'POST', {
      type: 'quote', number: allocatedNumbers[0]
    })).status, 409);
    const quoteDraft = await request('/api/documents', 'POST', {
      type: 'quote', clientId: `API-${engine}`, issueDate: '2026-02-01', payload: {},
      lines: [{ description: 'Devis attribué depuis le CRM', quantity: 1, unitPriceMinor: 1000 }]
    });
    const quoteDraftId = (await quoteDraft.json()).id;
    const issuedQuote = await request(`/api/documents/${quoteDraftId}/issue`, 'POST', { confirm: true });
    assert.equal((await issuedQuote.json()).number, 'DEV-2026-000003');

    await saveSharedApplicationPreferences({ company: {}, documents: {
      fiscalYearStartMonth: 4,
      numbering: {
        quote: { prefixEnabled: true, prefix: 'DEV', mode: 'fiscal' },
        invoice: { prefixEnabled: true, prefix: 'FAC', mode: 'yearly' },
        contract: { prefixEnabled: true, prefix: 'CTR', mode: 'manual' }
      }
    } });
    const fiscalNumber = await request('/api/document-numbers/next', 'POST', { type: 'quote', date: '2027-03-31' });
    assert.equal((await fiscalNumber.json()).number, 'DEV-FY2026-000001');

    const manualDraftResponse = await request('/api/documents', 'POST', {
      type: 'contract', clientId: `API-${engine}`, payload: { title: 'Contrat manuel' },
      lines: [{ description: 'Contrat', quantity: 1, unitPriceMinor: 0 }]
    });
    const manualDraftId = (await manualDraftResponse.json()).id;
    assert.equal((await request(`/api/documents/${manualDraftId}/issue`, 'POST', {
      confirm: true, number: 'MAUVAIS-2026-0001'
    })).status, 400);
    const manualIssue = await request(`/api/documents/${manualDraftId}/issue`, 'POST', {
      confirm: true, number: 'CTR-2026-0001'
    });
    assert.equal(manualIssue.status, 200);
    assert.equal((await manualIssue.json()).number, 'CTR-2026-0001');
    assert.equal((await request('/api/document-numbers/claim', 'POST', {
      type: 'contract', number: 'ctr-2026-0001'
    })).status, 409);

    const invoiceDraftResponse = await request('/api/documents', 'POST', {
      type: 'invoice',
      clientId: `API-${engine}`,
      projectId,
      issueDate: '2026-02-01',
      payload: { title: 'Facture de test' },
      lines: [{
        description: 'Prestation facturée',
        quantity: 2,
        unitPriceMinor: 1000,
        discountPercent: 10,
        taxPercent: 20
      }]
    });
    const invoiceId = (await invoiceDraftResponse.json()).id;
    assert.equal((await request(`/api/documents/${invoiceId}/issue`, 'POST', { confirm: false })).status, 400);
    const issuedInvoice = await request(`/api/documents/${invoiceId}/issue`, 'POST', { confirm: true });
    const issuedInvoiceData = await issuedInvoice.json();
    assert.equal(issuedInvoice.status, 200);
    assert.equal(issuedInvoiceData.number, 'FAC-2026-000001');
    const secondInvoiceResponse = await request('/api/documents', 'POST', {
      type: 'invoice',
      clientId: `API-${engine}`,
      issueDate: '2026-03-01',
      payload: { title: 'Deuxième facture' },
      lines: [{ description: 'Forfait', quantity: 1, unitPriceMinor: 500 }]
    });
    const secondInvoiceId = (await secondInvoiceResponse.json()).id;
    const secondIssuedInvoice = await request(`/api/documents/${secondInvoiceId}/issue`, 'POST', { confirm: true });
    assert.equal((await secondIssuedInvoice.json()).number, 'FAC-2026-000002');
    assert.equal((await request(`/api/documents/${invoiceId}`, 'GET').then(response => response.json())).document.totalMinor, 2160);
    assert.equal((await request(`/api/documents/${invoiceId}/payments`, 'POST', { amountMinor: 1000 })).status, 201);
    const partialInvoice = (await request(`/api/documents/${invoiceId}`, 'GET').then(response => response.json())).document;
    assert.equal(partialInvoice.paidMinor, 1000);
    assert.equal(partialInvoice.outstandingMinor, 1160);
    assert.equal((await request(`/api/documents/${invoiceId}/payments`, 'POST', { amountMinor: 1160 })).status, 201);
    assert.equal((await request(`/api/documents/${invoiceId}`, 'GET').then(response => response.json())).document.status, 'paid');
    assert.equal((await request(`/api/documents/${invoiceId}/payments`, 'POST', { amountMinor: 1 })).status, 409);
    assert.equal((await request('/api/tasks', 'POST', {
      clientId: `API-${engine}`,
      title: 'Tâche échue',
      dueAt: '2000-01-01T10:00:00.000Z'
    })).status, 201);
    const dashboard = await request('/api/dashboard', 'GET');
    const dashboardData = await dashboard.json();
    assert.equal(dashboard.status, 200);
    assert.equal(dashboardData.clients, 1);
    assert.equal(dashboardData.prospects, 1);
    assert.equal(dashboardData.activeProjects, 1);
    assert.equal(dashboardData.openTasks, 1);
    assert.equal(dashboardData.overdueTasks, 1);
    assert.equal(dashboardData.draftDocuments, 1);

    const creditNoteResponse = await request(`/api/documents/${invoiceId}/credit-notes`, 'POST', {});
    assert.equal(creditNoteResponse.status, 201);
    const creditNoteId = (await creditNoteResponse.json()).id;
    const creditNote = await request(`/api/documents/${creditNoteId}`, 'GET').then(response => response.json());
    assert.equal(creditNote.document.type, 'credit_note');
    assert.equal(creditNote.document.payload.sourceDocumentId, invoiceId);
    const issuedCreditNote = await request(`/api/documents/${creditNoteId}/issue`, 'POST', { confirm: true });
    assert.equal(issuedCreditNote.status, 200);
    assert.match((await issuedCreditNote.json()).number, /^AVOIR-/);

    const createDocument = await request(`/api/clients/API-${engine}/documents`, 'POST', {
      type: 'DEVIS', ref: 'DEV-API-001'
    });
    assert.equal(createDocument.status, 200);
    const allDocuments = await request('/api/documents/all', 'GET');
    assert.equal((await allDocuments.json()).documents.length, 2);

    const pdf = Buffer.from('%PDF-1.7\napi').toString('base64');
    const upload = await request(`/api/clients/API-${engine}/files`, 'POST', {
      ref: `PDF-${engine}`, filename: 'api.pdf', mime: 'application/pdf', dataBase64: pdf
    });
    assert.equal(upload.status, 200);
    const download = await request(`/api/files/PDF-${engine}`, 'GET');
    assert.equal(download.status, 200);
    assert.equal((await download.arrayBuffer()).byteLength, Buffer.from('%PDF-1.7\napi').length);

    const dryRun = await request(`/api/clients/API-${engine}?dryRun=1`, 'DELETE');
    assert.equal((await dryRun.json()).toDelete.projects, 1);
    const archive = await request(`/api/clients/API-${engine}`, 'DELETE');
    assert.equal((await archive.json()).archived, true);
    const visibleClients = await request('/api/clients', 'GET');
    assert.equal((await visibleClients.json()).count, 1);
    const archivedClients = await request('/api/clients?includeArchived=1', 'GET');
    assert.equal((await archivedClients.json()).count, 2);
    const restore = await request(`/api/clients/API-${engine}/restore`, 'POST', {});
    assert.equal(restore.status, 200);
    const unsafeDelete = await request(`/api/clients/API-${engine}/permanent`, 'DELETE', { confirmation: 'incorrect' });
    assert.equal(unsafeDelete.status, 400);
    const permanentDelete = await request(`/api/clients/API-${engine}/permanent`, 'DELETE', {
      confirmation: `API-${engine}`
    });
    assert.equal(permanentDelete.status, 200);
    const missingFile = await request(`/api/files/PDF-${engine}`, 'GET');
    assert.equal(missingFile.status, 404);
    const emptyDocuments = await request('/api/documents/all', 'GET');
    assert.equal((await emptyDocuments.json()).documents.length, 0);
  });
}

test('storage transfer copies a JSON profile to SQLite without removing the source data', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'crm-transfer-test-'));
  const sourcePath = path.join(directory, 'source.json');
  const config = await start({ profile: { engine: 'json', filePath: sourcePath }, dataDirectory: directory });
  t.after(async () => {
    await stop();
    await fs.rm(directory, { recursive: true, force: true });
  });
  const endpoint = `http://127.0.0.1:${config.port}`;
  const headers = { 'X-CRM-Token': config.token, 'Content-Type': 'application/json' };
  const create = (url, body) => fetch(`${endpoint}${url}`, { method: 'POST', headers, body: JSON.stringify(body) });

  assert.equal((await create('/api/clients', {
    type: 'B2B', UC_id: 'TRANSFER-001', nom: 'Transfer Client'
  })).status, 200);
  const projectResponse = await create('/api/clients/TRANSFER-001/projects', {
    projectName: 'Transfer Project', status: 1
  });
  assert.equal(projectResponse.status, 201);
  const projectId = (await projectResponse.json()).id;
  assert.equal((await create('/api/tasks', {
    clientId: 'TRANSFER-001', projectId, title: 'Follow up', dueAt: '2026-12-01T10:00:00.000Z'
  })).status, 201);
  assert.equal((await create('/api/activities', {
    clientId: 'TRANSFER-001', projectId, title: 'Kick-off', type: 'meeting'
  })).status, 201);
  assert.equal((await create('/api/clients/TRANSFER-001/documents', {
    type: 'DEVIS', ref: 'TRANSFER-DEV-001'
  })).status, 200);
  const pdfContent = Buffer.from('%PDF-1.7\ntransfer').toString('base64');
  assert.equal((await create('/api/clients/TRANSFER-001/files', {
    ref: 'TRANSFER-PDF-001',
    filename: 'transfer.pdf',
    mime: 'application/pdf',
    dataBase64: pdfContent
  })).status, 200);

  const targetPath = path.join(directory, 'target.sqlite');
  const result = await transferStorage({ engine: 'sqlite', filePath: targetPath }, directory);
  assert.equal(result.clients, 1);
  assert.equal(result.projects, 1);
  assert.equal(result.documentReferences, 1);
  assert.equal(result.files, 1);
  assert.equal(result.tasks, 1);
  assert.equal(result.activities, 1);

  const clients = await fetch(`${endpoint}/api/clients`, { headers });
  assert.equal((await clients.json()).count, 1);
  const downloadedFile = await fetch(`${endpoint}/api/files/TRANSFER-PDF-001`, { headers });
  assert.equal((await downloadedFile.arrayBuffer()).byteLength, Buffer.from('%PDF-1.7\ntransfer').length);
  const original = JSON.parse(await fs.readFile(sourcePath, 'utf8'));
  assert.equal(original.clients.length, 1);
  assert.equal(original.projects.length, 1);

  const secondTargetPath = path.join(directory, 'second-target.json');
  const reverseResult = await transferStorage({ engine: 'json', filePath: secondTargetPath }, directory);
  assert.equal(reverseResult.clients, 1);
  assert.equal(JSON.parse(await fs.readFile(secondTargetPath, 'utf8')).documentReferences.length, 1);
  assert.equal((await fs.stat(targetPath)).isFile(), true);
});
