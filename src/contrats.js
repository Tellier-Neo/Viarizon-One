class ContratModule {
  constructor() {
    console.log('[ContratModule] v1.0.0 module chargé - Gestion des contrats');
    this.state = {
      contrat: {
        reference: '',
        titre: 'Contrat de création de produits digitaux',
        clientType: 'B2B', // B2B ou B2C
        clientNom: '',
        clientAdresse: '',
        devisRef: '',
        cahierChargesRef: '',
        montantTotal: 0,
        acompte: 0,
        clauses: [],
        projetNom: '',
        signatures: {
          client: '',
          entreprise: ''
        }
      },
      error: null
    };
    this.init();
  }

  init() {
    this.renderForm();
  }

  renderForm() {
    const contentArea = document.getElementById('content-area');
    contentArea.innerHTML = `
      <div class="contrat-form">
        <h2>📋 Création de Contrat</h2>
        <form id="contrat-form">
          <div class="form-group">
            <label>Référence du contrat</label>
            <input type="text" id="contrat-reference" placeholder="CTR-XXXXXXX-X-Nom du client" required />
          </div>
          <div class="form-group">
            <label>Titre</label>
            <input type="text" id="contrat-titre" value="Contrat de création de produits digitaux" required />
          </div>
          <div class="form-group">
            <label>Type de client</label>
            <select id="contrat-client-type">
              <option value="B2B">Entreprise (B2B)</option>
              <option value="B2C">Particulier (B2C)</option>
            </select>
          </div>
          <div class="form-group">
            <label>Nom du client</label>
            <input type="text" id="contrat-client-nom" placeholder="Nom du client" required />
          </div>
          <div class="form-group">
            <label>Adresse du client</label>
            <textarea id="contrat-client-adresse" placeholder="Adresse complète" rows="2"></textarea>
          </div>
          <div class="form-group">
            <label>Référence du devis signé</label>
            <input type="text" id="contrat-devis-ref" placeholder="DEV-XXXXXXX" required />
          </div>
          <div class="form-group">
            <label>Référence du cahier des charges</label>
            <input type="text" id="contrat-cahier-charges-ref" placeholder="CDC-XXXXXXX" />
          </div>
          <div class="form-group">
            <label>Montant total (€)</label>
            <input type="number" id="contrat-montant-total" placeholder="Montant total" required />
          </div>
          <div class="form-group">
            <label>Acompte (€)</label>
            <input type="number" id="contrat-acompte" placeholder="Acompte" required />
          </div>
          <div class="form-group">
            <label>Nom du projet</label>
            <input type="text" id="contrat-projet-nom" placeholder="Nom du projet" />
          </div>
          <div class="form-group">
            <label>Clauses</label>
            <textarea id="contrat-clauses" placeholder="Liste des clauses" rows="4"></textarea>
          </div>
          <div class="form-group">
            <label>Signature client</label>
            <input type="text" id="contrat-signature-client" placeholder="Nom du signataire client" required />
          </div>
          <div class="form-group">
            <label>Signature entreprise</label>
            <input type="text" id="contrat-signature-entreprise" placeholder="Nom du signataire entreprise" required />
          </div>
          <button type="button" id="contrat-preview-btn">Aperçu final</button>
        </form>
      </div>
    `;

    this.bindEvents();
  }

  bindEvents() {
    const previewBtn = document.getElementById('contrat-preview-btn');
    if (previewBtn) {
      previewBtn.addEventListener('click', () => this.generatePreview());
    }
  }

  generatePreview() {
    const form = document.getElementById('contrat-form');
    if (!form.checkValidity()) {
      alert('Veuillez remplir tous les champs obligatoires.');
      return;
    }

    const contratData = {
      reference: document.getElementById('contrat-reference').value,
      titre: document.getElementById('contrat-titre').value,
      clientType: document.getElementById('contrat-client-type').value,
      clientNom: document.getElementById('contrat-client-nom').value,
      clientAdresse: document.getElementById('contrat-client-adresse').value,
      devisRef: document.getElementById('contrat-devis-ref').value,
      cahierChargesRef: document.getElementById('contrat-cahier-charges-ref').value,
      montantTotal: document.getElementById('contrat-montant-total').value,
      acompte: document.getElementById('contrat-acompte').value,
      projetNom: document.getElementById('contrat-projet-nom').value,
      clauses: document.getElementById('contrat-clauses').value,
      signatures: {
        client: document.getElementById('contrat-signature-client').value,
        entreprise: document.getElementById('contrat-signature-entreprise').value
      }
    };

    console.log('[CONTRAT] Aperçu des données du contrat:', contratData);
    alert('Aperçu généré. Implémentation du PDF à venir.');
  }
}

// Initialisation globale
window.contratModule = new ContratModule();
