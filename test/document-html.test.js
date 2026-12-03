const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const sourcePath = file => path.join(__dirname, '..', 'src', file);
const unsafeValue = '<img src=x onerror="alert(1)">';
const escapedValue = '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;';

function loadDocumentModules() {
  const context = vm.createContext({
    console,
    window: {},
    alert() {},
    document: {}
  });

  for (const file of [
    'html-utils.js',
    'devis.js',
    'facture.js',
    'contrats.js',
    'cahiercharges.js'
  ]) {
    vm.runInContext(fs.readFileSync(sourcePath(file), 'utf8'), context, {
      filename: file
    });
  }

  const clientDatabasePath = sourcePath('clientdatabase.js');
  const clientDatabaseSource = fs.readFileSync(clientDatabasePath, 'utf8');
  const automaticInitialization = 'window.clientDatabaseModule = new ClientDatabaseModule();';
  assert.ok(clientDatabaseSource.includes(automaticInitialization));
  vm.runInContext(clientDatabaseSource.replace(automaticInitialization, ''), context, {
    filename: 'clientdatabase.js'
  });

  return context;
}

test('document generators escape user-provided HTML values', () => {
  const context = loadDocumentModules();

  const quote = Object.create(context.window.DevisManager.prototype);
  quote.devisData = {
    numero: 'DVS-1',
    date: '01/01/2025',
    dateValidite: '01/02/2025',
    type: 'B2B',
    expediteur: { nom: unsafeValue, dirigeant: '', adresse: '', telephone: '', email: '', siret: '' },
    destinataire: { nom: '', statut: '', adresse: '', telephone: '', email: '', siret: '' }
  };
  quote.prestations = [{ nom: unsafeValue, description: '', prix: 10 }];
  const quoteHtml = quote.generateDevisHTML();

  const invoice = Object.create(context.window.FactureManager.prototype);
  invoice.factureData = {
    numero: 'FAC-1',
    date: '01/01/2025',
    dateEcheance: '',
    type: 'DSVP',
    references: { devis: '', contrat: '', cahierCharges: '' },
    expediteur: { nom: unsafeValue, adresse: '', email: '', telephone: '', siret: '' },
    destinataire: { nom: '', adresse: '', email: '', telephone: '', siret: '' },
    prestations: [{ type: 'prestation', nom: '', prix: 10 }],
    banque: { rib: '', nomBanque: '', titulaire: '' },
    mentionsComplementaires: ''
  };
  const invoiceHtml = invoice.generateFactureHTML();

  const contract = vm.runInContext('Object.create(ContratModule.prototype)', context);
  const contractHtml = contract.generateContratHTML({
    numero: 'CTR-1',
    date: '01/01/2025',
    titre: unsafeValue,
    client: { nom: unsafeValue },
    entreprise: { nom: '' }
  }, [{ texte: unsafeValue }]);

  const specification = vm.runInContext('Object.create(CahierChargesManager.prototype)', context);
  specification.projectData = {
    numero: 'CDC-1',
    date: '01/01/2025',
    nom: unsafeValue,
    client: ''
  };
  specification.sectionsStatiques = [
    { numero: '1', titre: 'Contexte', contenu: '' },
    { numero: '2', titre: 'Objectifs', contenu: '' },
    { numero: '3', titre: 'Client', contenu: '' }
  ];
  specification.sectionsDynamiques = [{
    numero: '4',
    titre: unsafeValue,
    description: '',
    requirements: [{ demande: unsafeValue, critere: '', accepte: '' }]
  }];
  const specificationHtml = specification.generatePreviewHTML();

  const ClientDatabaseModule = vm.runInContext('ClientDatabaseModule', context);
  const clientDatabase = Object.create(ClientDatabaseModule.prototype);
  const elements = {
    'clientdb-tbody': { innerHTML: '' },
    'clientdb-message': { style: {}, textContent: '' },
    'content-area': { innerHTML: '' },
    'back-list': { addEventListener() {} },
    'tab-content': { innerHTML: '' }
  };
  context.document.getElementById = id => elements[id] || null;
  clientDatabase.state = {
    filtered: [{
      UC_id: unsafeValue,
      nom: unsafeValue,
      prenom: '',
      type: 'B2C',
      isClient: true,
      mail: '',
      telephone: ''
    }],
    clients: [],
    profile: {
      client: {
        UC_id: unsafeValue,
        nom: unsafeValue,
        prenom: '',
        type: 'B2C',
        isClient: true,
        mail: '',
        telephone: '',
        adresse: ''
      },
      documents: [],
      projects: [],
      files: []
    },
    activeTab: 'infos',
    editMode: false,
    error: null
  };
  clientDatabase.bindProfileTabEvents = () => {};
  clientDatabase.renderTableBody();
  clientDatabase.renderProfile();

  const htmlOutputs = [
    quoteHtml,
    invoiceHtml,
    contractHtml,
    specificationHtml,
    elements['clientdb-tbody'].innerHTML,
    elements['content-area'].innerHTML,
    elements['tab-content'].innerHTML
  ];
  for (const html of htmlOutputs) {
    assert.ok(html.includes(escapedValue));
    assert.ok(!html.includes(unsafeValue));
  }
});

test('contract-specific provisions are escaped and appear before signatures', () => {
  const context = loadDocumentModules();
  const contract = vm.runInContext('Object.create(ContratModule.prototype)', context);
  const contractHtml = contract.generateContratHTML({
    numero: 'CTR-2',
    date: '01/01/2025',
    titre: 'Prestation',
    client: { nom: 'Client' },
    entreprise: { nom: 'Prestataire' },
    dispositionsParticulieres: `Modalités convenues\n${unsafeValue}`
  }, []);

  const provisionsIndex = contractHtml.indexOf('<section class="contract-legal-terms">');
  const signaturesIndex = contractHtml.indexOf('<div class="signatures">');

  assert.notEqual(provisionsIndex, -1);
  assert.ok(provisionsIndex < signaturesIndex);
  assert.ok(contractHtml.includes(`Modalités convenues<br>${escapedValue}`));
  assert.equal(contractHtml.includes(unsafeValue), false);
  assert.equal(contractHtml.includes('En signant le présent contrat'), false);

  const contractWithoutProvisions = contract.generateContratHTML({
    numero: 'CTR-3',
    date: '01/01/2025',
    titre: 'Prestation',
    client: { nom: 'Client' },
    entreprise: { nom: 'Prestataire' },
    dispositionsParticulieres: '  '
  }, []);
  assert.equal(contractWithoutProvisions.includes('<section class="contract-legal-terms">'), false);
});
