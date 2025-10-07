class ContratModule {
  constructor() {
    console.log('[ContratModule] v2.0.0 - Générateur de Contrats Professionnels');
    this.contratData = {
      // Informations entreprise initiatrice
      entreprise: {
        nom: 'Blume Horizon',
        initiateur: '',
        poste: '',
        adresse: '',
        telephone: '',
        email: '',
        siret: ''
      },
      // Informations générales du contrat
      numero: this.generateNumero(),
      date: new Date().toLocaleDateString('fr-FR'),
      titre: 'Contrat de création de produits digitaux',
      
      // Type et infos client
      clientType: 'B2B',
      client: {
        nom: '',
        statut: '', // Pour B2B
        adresse: '',
        telephone: '',
        email: '',
        siret: '', // Pour B2B
        representant: '' // Pour B2B
      },
      
      // Références obligatoires
      references: {
        devis: '',
        cahierCharges: ''
      },
      
      // Données contractuelles
      projet: {
        nom: '',
        description: ''
      }
    };
    this.init();
  }

  generateNumero() {
    const chiffres = Array.from({ length: 4 }, () => 
      Math.floor(Math.random() * 10)
    ).join('');
    const lettres = Array.from({ length: 3 }, () => 
      String.fromCharCode(65 + Math.floor(Math.random() * 26))
    ).join('');
    return `CTR-${chiffres}${lettres}`;
  }

  init() {
    this.renderForm();
  }

  renderForm() {
    const contentArea = document.getElementById('content-area');
    contentArea.innerHTML = `
      <style id="contrat-inline-style">
        /* Style harmonisé avec les autres modules */
        .contrat-container { max-width:1180px; margin:28px auto 72px; padding:34px 42px; background:#ffffff; border:1px solid #d9e2e7; border-radius:10px; font-family:'Segoe UI', Arial, sans-serif; box-shadow:0 4px 10px rgba(0,0,0,0.04); }
        .contrat-header { display:flex; justify-content:space-between; gap:40px; align-items:flex-start; padding-bottom:20px; margin-bottom:32px; border-bottom:2px solid #d9e2e7; }
        .document-type { margin:0; font-size:2rem; font-weight:700; letter-spacing:.5px; color:#164a2f; }
        .document-subtitle { font-size:1rem; margin-top:8px; color:#4d5b60; font-weight:500; }
        .header-right { display:flex; flex-direction:column; gap:12px; align-items:flex-end; }
        .document-number { font-size:0.7rem; letter-spacing:.6px; font-weight:600; background:#eef5f0; color:#2e493a; padding:6px 12px; border:1px solid #c7d7cd; border-radius:4px; }
        .contrat-actions { display:flex; gap:10px; }
        .btn-admin { background:#164a2f; color:#fff; border:none; padding:10px 20px; font-size:14px; font-weight:600; letter-spacing:.3px; border-radius:6px; cursor:pointer; transition:.25s background, .25s box-shadow, .25s transform; }
        .btn-admin:hover { background:#0f3823; box-shadow:0 2px 6px rgba(0,0,0,0.15); }
        .btn-admin.preview { background:#1c7047; }
        .btn-admin.preview:hover { background:#165a38; }
        .btn-admin.export { background:#e8cd55; color:#3a330a; }
        .btn-admin.export:hover { background:#d4b63c; }
        
        .contrat-sections-group { border:1px solid #d9e2e7; border-radius:10px; background:#ffffff; overflow:hidden; margin-bottom:24px; }
        .section-group-header { display:flex; align-items:center; gap:14px; padding:16px 22px; position:relative; }
        .section-group-header h2 { margin:0; font-size:0.95rem; font-weight:700; letter-spacing:.5px; }
        .section-icon { font-size:1.05rem; }
        .section-badge { font-size:0.6rem; font-weight:700; letter-spacing:1px; padding:6px 12px 5px; border-radius:40px; text-transform:uppercase; }
        
        .admin-section { background:linear-gradient(135deg,#e3f5eb 0%, #ffffff 120px); border-left:6px solid #1c7047; }
        .admin-header h2 { color:#1c7047; }
        .admin-badge { background:#1c7047; color:#fff; }
        
        .legal-section { background:linear-gradient(135deg,#eceff1 0%, #ffffff 140px); border-left:6px solid #6b7280; }
        .legal-header h2 { color:#555b63; }
        .legal-badge { background:#6b7280; color:#fff; }
        
        .form-section { padding:24px 28px 30px; }
        .form-row { display:flex; flex-wrap:wrap; gap:26px; margin-bottom:16px; }
        .form-field { flex:1 1 260px; display:flex; flex-direction:column; gap:6px; }
        .form-field.full { flex:1 1 100%; }
        .form-field label { font-size:0.7rem; letter-spacing:.6px; text-transform:uppercase; font-weight:600; color:#4c5d52; }
        .form-field input, .form-field select, .form-field textarea { padding:12px 16px; border:2px solid #c0d2c7; border-radius:8px; font-size:14px; background:#ffffff; transition:.18s border, .18s box-shadow; }
        .form-field input[readonly] { background:#eef3f0; color:#4a5650; }
        .form-field input:focus, .form-field select:focus, .form-field textarea:focus { outline:none; border-color:#1c7047; box-shadow:0 0 0 3px rgba(28,112,71,0.25); }
        .form-field textarea { min-height:80px; resize:vertical; }
        
        .radio-group { display:flex; gap:16px; margin-top:8px; }
        .radio-option { flex:1; }
        .radio-option input[type="radio"] { display:none; }
        .radio-label { display:flex; align-items:center; gap:12px; padding:16px 18px; border:2px solid #c0d2c7; border-radius:10px; cursor:pointer; transition:.18s all; background:#ffffff; }
        .radio-label:hover { border-color:#1c7047; background:#f8fdf9; }
        .radio-option input[type="radio"]:checked + .radio-label { border-color:#1c7047; background:#e3f5eb; box-shadow:0 0 0 3px rgba(28,112,71,0.15); }
        .radio-icon { font-size:24px; }
        .radio-text { display:flex; flex-direction:column; gap:2px; }
        .radio-text strong { font-size:14px; color:#1c7047; }
        .radio-text small { font-size:11px; color:#4c5d52; font-weight:normal; }
        
        @media (max-width:680px) { .radio-group{flex-direction:column;} }
      </style>
      
      <div class="contrat-container">
        <div class="contrat-header">
          <div class="header-left">
            <div class="document-type">CONTRAT PROFESSIONNEL</div>
            <div class="document-subtitle">Création de Produits Digitaux</div>
          </div>
          <div class="header-right">
            <div class="document-number">N° ${this.contratData.numero}</div>
            <div class="contrat-actions">
              <button id="contrat-preview" class="btn-admin preview">👁️ Aperçu</button>
              <button id="contrat-export" class="btn-admin export">📄 Export PDF</button>
            </div>
          </div>
        </div>

        <!-- Section Entreprise Initiatrice -->
        <!-- Section Ajout de clauses contractuelles (tout en bas) -->
        <div id="clauses-section" class="contrat-sections-group legal-section" style="margin-top:32px;">
          <div class="section-group-header legal-header">
            <span class="section-icon">🧾</span>
            <h2>CLAUSES CONTRACTUELLES</h2>
            <span class="section-badge legal-badge">PERSONNALISABLE</span>
          </div>
          <div class="form-section">
            <div class="form-row">
              <div class="form-field" style="min-width:220px;">
                <label>Catégorie</label>
                <select id="clause-category" style="width:100%;padding:12px 16px;border:2px solid #c0d2c7;border-radius:8px;font-size:14px;background:#fff;">
                  <option value="paiement">Paiement & acompte</option>
                  <option value="livraison">Livraison, délai et retards</option>
                </select>
              </div>
              <div class="form-field" style="min-width:220px;">
                <label>Clause</label>
                <select id="clause-select" style="width:100%;padding:12px 16px;border:2px solid #c0d2c7;border-radius:8px;font-size:14px;background:#fff;">
                  <option value="">-- Sélectionner une clause --</option>
                </select>
              </div>
              <div class="form-field" style="flex:2;">
                <label>Texte</label>
                <textarea id="clause-text" readonly style="min-height:80px;"></textarea>
              </div>
              <div class="form-field" style="align-self:flex-end;">
                <button id="add-clause-btn" class="btn-admin" type="button" style="margin-top:8px;">➕ Ajouter la clause au contrat</button>
              </div>
            </div>
            <div class="form-row">
              <div class="form-field full">
                <table id="clauses-table" style="width:100%;border-collapse:collapse;margin-top:18px;">
                  <thead>
                    <tr style="background:#eef5f0;">
                      <th style="padding:8px 12px;border:1px solid #c0d2c7;text-align:left;">Nom de la clause</th>
                      <th style="padding:8px 12px;border:1px solid #c0d2c7;text-align:left;">Texte</th>
                      <th style="padding:8px 12px;border:1px solid #c0d2c7;text-align:center;">Action</th>
                    </tr>
                  </thead>
                  <tbody id="clauses-table-body">
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
                      <textarea id="clause-text" readonly style="min-height:120px;"></textarea>
                    </div>
                  </div>
                  <div class="form-row">
                    <button id="add-clause-btn" class="btn-admin" type="button" style="margin-top:8px;">➕ Ajouter la clause au contrat</button>
                  </div>
                  <div class="form-row">
                    <div class="form-field full">
                      <table id="clauses-table" style="width:100%;border-collapse:collapse;margin-top:18px;">
                        <thead>
                          <tr style="background:#eef5f0;">
                            <th style="padding:8px 12px;border:1px solid #c0d2c7;text-align:left;">Nom de la clause</th>
                            <th style="padding:8px 12px;border:1px solid #c0d2c7;text-align:left;">Texte</th>
                            <th style="padding:8px 12px;border:1px solid #c0d2c7;text-align:center;">Action</th>
                          </tr>
                        </thead>
                        <tbody id="clauses-table-body">
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
              </div>
            </div>
            <div class="form-row">
              <div class="form-field full">
                <label>Adresse complète de l'entreprise *</label>
                <textarea id="entreprise-adresse" placeholder="Adresse, code postal, ville" required></textarea>
              </div>
            </div>
            <div class="form-row">
              <div class="form-field">
                <label>Téléphone</label>
                <input type="tel" id="entreprise-telephone" placeholder="00 00 00 00 00">
              </div>
              <div class="form-field">
                <label>Email</label>
                <input type="email" id="entreprise-email" placeholder="contact@entreprise.com">
              </div>
              <div class="form-field">
                <label>SIRET</label>
                <input type="text" id="entreprise-siret" placeholder="000 000 000 00000">
              <!-- Section Clauses contractuelles -->
              <div class="contrat-sections-group legal-section">
                <div class="section-group-header legal-header">
                  <span class="section-icon">🧾</span>
                  <h2>CLAUSES CONTRACTUELLES</h2>
                  <span class="section-badge legal-badge">PERSONNALISABLE</span>
                </div>
                <div class="form-section">
                  <div class="form-row">
                  <div class="form-row">
                    <div class="form-field full">
                      <label>Ajouter une clause (Livraison, délai et retards)</label>
                      <select id="clause-livraison" style="width:100%;padding:12px 16px;border:2px solid #c0d2c7;border-radius:8px;font-size:14px;background:#fff;">
                        <option value="">-- Sélectionner une clause --</option>
                        <optgroup label="Délai standard">
                          <option value="delai-b2b">Délai standard (B2B)</option>
                          <option value="delai-b2c">Délai standard (B2C)</option>
                          <option value="delai-anti">Anti-clause (B2B/B2C)</option>
                        </optgroup>
                        <optgroup label="Prolongation de délai">
                          <option value="prolongation-b2b">Prolongation de délai (B2B)</option>
                          <option value="prolongation-b2c">Prolongation de délai (B2C)</option>
                          <option value="prolongation-anti">Anti-clause (B2B/B2C)</option>
                        </optgroup>
                        <optgroup label="Livraison partielle">
                          <option value="livraison-partielle-b2b">Livraison partielle (B2B)</option>
                          <option value="livraison-partielle-b2c">Livraison partielle (B2C)</option>
                          <option value="livraison-partielle-anti">Anti-clause (B2B/B2C)</option>
                        </optgroup>
                        <optgroup label="Retard non imputable">
                          <option value="retard-non-imputable-b2b">Retard non imputable (B2B)</option>
                          <option value="retard-non-imputable-b2c">Retard non imputable (B2C)</option>
                          <option value="retard-non-imputable-anti">Anti-clause (B2B/B2C)</option>
                        </optgroup>
                        <optgroup label="Validation et acceptation">
                          <option value="validation-b2b">Validation et acceptation (B2B)</option>
                          <option value="validation-b2c">Validation et acceptation (B2C)</option>
                          <option value="validation-anti">Anti-clause (B2B/B2C)</option>
                        </optgroup>
                        <optgroup label="Pénalité de retard du prestataire">
                          <option value="penalite-prestataire-b2b">Pénalité de retard du prestataire (B2B)</option>
                          <option value="penalite-prestataire-b2c">Pénalité de retard du prestataire (B2C)</option>
                          <option value="penalite-prestataire-anti">Anti-clause (B2B/B2C)</option>
                        </optgroup>
                        <optgroup label="Suspension">
                          <option value="suspension">Suspension (B2B/B2C)</option>
                          <option value="suspension-anti">Anti-clause (B2B/B2C)</option>
                        </optgroup>
                      </select>
                    </div>
                  </div>
                    <div class="form-field full">
                      <label>Ajouter une clause (Paiement & acompte)</label>
                      <select id="clause-paiement" style="width:100%;padding:12px 16px;border:2px solid #c0d2c7;border-radius:8px;font-size:14px;background:#fff;">
                        <option value="">-- Sélectionner une clause --</option>
                        <optgroup label="Acompte obligatoire">
                          <option value="acompte-b2b">Acompte obligatoire (B2B)</option>
                          <option value="acompte-b2c">Acompte obligatoire (B2C)</option>
                          <option value="acompte-anti-b2b">Anti-clause (B2B)</option>
                          <option value="acompte-anti-b2c">Anti-clause (B2C)</option>
                        </optgroup>
                        <optgroup label="Pénalité de retard">
                          <option value="penalite-b2b">Pénalité de retard (B2B)</option>
                          <option value="penalite-b2c">Pénalité de retard (B2C)</option>
                          <option value="penalite-anti">Anti-clause (B2B/B2C)</option>
                        </optgroup>
                        <optgroup label="Modes de paiement">
                          <option value="mode-b2b-b2c">Modes de paiement (B2B & B2C)</option>
                          <option value="mode-anti">Anti-clause (B2B/B2C)</option>
                        </optgroup>
                        <optgroup label="Facturation">
                          <option value="facture-b2b">Facturation (B2B)</option>
                          <option value="facture-b2c">Facturation (B2C)</option>
                          <option value="facture-anti">Anti-clause (B2B/B2C)</option>
                        </optgroup>
                        <optgroup label="Annulation pour non-paiement">
                          <option value="annulation-b2b">Annulation pour non-paiement (B2B)</option>
                          <option value="annulation-b2c">Annulation pour non-paiement (B2C)</option>
                          <option value="annulation-anti">Anti-clause (B2B/B2C)</option>
                        </optgroup>
                        <optgroup label="Remboursement en cas d'annulation client">
                          <option value="remboursement-b2c">Remboursement (B2C)</option>
                          <option value="remboursement-b2b">Remboursement (B2B)</option>
                          <option value="remboursement-anti">Anti-clause (B2B/B2C)</option>
                        </optgroup>
                      </select>
                    </div>
                  </div>
                  <div class="form-row">
                    <div class="form-field full">
                      <label>Texte de la clause sélectionnée</label>
                      <textarea id="clause-text" readonly style="min-height:120px;"></textarea>
                    </div>
                  </div>
                </div>
              </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Section Type de Client -->
        <div class="contrat-sections-group legal-section">
          <div class="section-group-header legal-header">
            <span class="section-icon">👥</span>
            <h2>TYPE DE CONTRACTANT</h2>
            <span class="section-badge legal-badge">OBLIGATOIRE</span>
          </div>
          <div class="form-section">
            <div class="form-row">
              <div class="form-field full">
                <label>Type de client *</label>
                <div class="radio-group">
                  <div class="radio-option">
                    <input type="radio" id="client-b2b" name="client-type" value="B2B" checked>
                    <label for="client-b2b" class="radio-label">
                      <span class="radio-icon">🏢</span>
                      <span class="radio-text">
                        <strong>Entreprise (B2B)</strong>
                        <small>Société, association, collectivité</small>
                      </span>
                    </label>
                  </div>
                  <div class="radio-option">
                    <input type="radio" id="client-b2c" name="client-type" value="B2C">
                    <label for="client-b2c" class="radio-label">
                      <span class="radio-icon">👤</span>
                      <span class="radio-text">
                        <strong>Particulier (B2C)</strong>
                        <small>Personne physique</small>
                      </span>
                    </label>
                  </div>
                </div>
              </div>
            </div>
            <div id="client-fields"></div>
          </div>
        </div>

        <!-- Section Références Obligatoires -->
        <div class="contrat-sections-group admin-section">
          <div class="section-group-header admin-header">
            <span class="section-icon">📋</span>
            <h2>RÉFÉRENCES CONTRACTUELLES</h2>
            <span class="section-badge admin-badge">OBLIGATOIRE</span>
          </div>
          <div class="form-section">
            <div class="form-row">
              <div class="form-field">
                <label>Référence du devis signé *</label>
                <input type="text" id="ref-devis" placeholder="DEV-XXXXX" required>
              </div>
              <div class="form-field">
                <label>Référence du cahier des charges *</label>
                <input type="text" id="ref-cdc" placeholder="CDCH-XXXXX" required>
              </div>
            </div>
          </div>
        </div>

        <!-- Section Projet -->
        <div class="contrat-sections-group legal-section">
          <div class="section-group-header legal-header">
            <span class="section-icon">🚀</span>
            <h2>INFORMATIONS PROJET</h2>
            <span class="section-badge legal-badge">OBLIGATOIRE</span>
          </div>
          <div class="form-section">
            <div class="form-row">
              <div class="form-field">
                <label>Nom du projet *</label>
                <input type="text" id="projet-nom" placeholder="Nom du projet" required>
              </div>
            </div>
            <div class="form-row">
              <div class="form-field full">
                <label>Description du projet</label>
                <textarea id="projet-description" placeholder="Brève description du projet à réaliser"></textarea>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    this.renderClientFields();
    this.bindEvents();
  }

  renderClientFields() {
    const clientTypeRadio = document.querySelector('input[name="client-type"]:checked');
    const clientType = clientTypeRadio ? clientTypeRadio.value : 'B2B';
    const container = document.getElementById('client-fields');
    
    if (clientType === 'B2B') {
      container.innerHTML = `
        <div class="form-row">
          <div class="form-field">
            <label>Nom de l'entreprise *</label>
            <input type="text" id="client-nom" placeholder="Nom de l'entreprise" required>
          </div>
          <div class="form-field">
            <label>Statut juridique</label>
            <input type="text" id="client-statut" placeholder="SARL, SAS, EURL...">
          </div>
        </div>
        <div class="form-row">
          <div class="form-field">
            <label>Représentant légal *</label>
            <input type="text" id="client-representant" placeholder="Nom du représentant" required>
          </div>
          <div class="form-field">
            <label>SIRET</label>
            <input type="text" id="client-siret" placeholder="000 000 000 00000">
          </div>
        </div>
        <div class="form-row">
          <div class="form-field full">
            <label>Adresse de l'entreprise *</label>
            <textarea id="client-adresse" placeholder="Adresse complète" required></textarea>
          </div>
        </div>
        <div class="form-row">
          <div class="form-field">
            <label>Téléphone</label>
            <input type="tel" id="client-telephone" placeholder="00 00 00 00 00">
          </div>
          <div class="form-field">
            <label>Email *</label>
            <input type="email" id="client-email" placeholder="contact@client.com" required>
          </div>
        </div>
      `;
    } else {
      container.innerHTML = `
        <div class="form-row">
          <div class="form-field">
            <label>Nom complet *</label>
            <input type="text" id="client-nom" placeholder="Nom et prénom" required>
          </div>
        </div>
        <div class="form-row">
          <div class="form-field full">
            <label>Adresse *</label>
            <textarea id="client-adresse" placeholder="Adresse complète" required></textarea>
          </div>
        </div>
        <div class="form-row">
          <div class="form-field">
            <label>Téléphone</label>
            <input type="tel" id="client-telephone" placeholder="00 00 00 00 00">
          </div>
          <div class="form-field">
            <label>Email *</label>
            <input type="email" id="client-email" placeholder="email@client.com" required>
          </div>
        </div>
      `;
    }
  }

  bindEvents() {
    // Événements pour les boutons principaux
    const previewBtn = document.getElementById('contrat-preview');
    const exportBtn = document.getElementById('contrat-export');
    
    if (previewBtn) {
      previewBtn.addEventListener('click', () => this.generatePreview());
    }
    
    if (exportBtn) {
      exportBtn.addEventListener('click', () => this.exportPDF());
    }

    // Événements pour changer le type de client
    const clientTypeRadios = document.querySelectorAll('input[name="client-type"]');
    clientTypeRadios.forEach(radio => {
      radio.addEventListener('change', (e) => {
        if (e.target.checked) {
          this.contratData.clientType = e.target.value;
          this.renderClientFields();
        }
      });
    });

    // Événements pour sauvegarder les données
    this.bindDataEvents();

      // Gestion dynamique des clauses
      const clauseCategory = document.getElementById('clause-category');
      const clauseSelect = document.getElementById('clause-select');
      const clauseText = document.getElementById('clause-text');
      const addClauseBtn = document.getElementById('add-clause-btn');
      const clausesTableBody = document.getElementById('clauses-table-body');

      // Stockage des clauses chargées
      this.clausesData = {};

      // Charger les fichiers JSON de clauses
      const loadClauses = async (cat) => {
        let file = '';
        if (cat === 'paiement') file = 'src/clauses_paiement.json';
        if (cat === 'livraison') file = 'src/clauses_livraison.json';
        if (!file) return [];
        try {
          const res = await fetch(file);
          return await res.json();
        } catch (e) {
          return [];
        }
      };

      // Remplir le select des clauses selon la catégorie
      const updateClauseSelect = async () => {
        const cat = clauseCategory.value;
        if (!this.clausesData[cat]) {
          this.clausesData[cat] = await loadClauses(cat);
        }
        const clauses = this.clausesData[cat] || [];
        clauseSelect.innerHTML = '<option value="">-- Sélectionner une clause --</option>';
        clauses.forEach(clause => {
          const opt = document.createElement('option');
          opt.value = clause.id;
          opt.textContent = clause.nom;
          clauseSelect.appendChild(opt);
        });
        clauseText.value = '';
      };

      clauseCategory.addEventListener('change', updateClauseSelect);
      updateClauseSelect();

      clauseSelect.addEventListener('change', () => {
        const cat = clauseCategory.value;
        const clauses = this.clausesData[cat] || [];
        const clause = clauses.find(c => c.id === clauseSelect.value);
        clauseText.value = clause ? clause.texte : '';
      });

      addClauseBtn.addEventListener('click', () => {
        const cat = clauseCategory.value;
        const clauses = this.clausesData[cat] || [];
        const clause = clauses.find(c => c.id === clauseSelect.value);
        if (clause) {
          const row = document.createElement('tr');
          row.innerHTML = `<td style='border:1px solid #c0d2c7;padding:8px 12px;'>${clause.nom}</td><td style='border:1px solid #c0d2c7;padding:8px 12px;white-space:pre-line;'>${clause.texte}</td><td style='border:1px solid #c0d2c7;padding:8px 12px;text-align:center;'><button class='btn-admin' type='button'>🗑️</button></td>`;
          row.querySelector('button').addEventListener('click', () => row.remove());
          clausesTableBody.appendChild(row);
          clauseSelect.value = '';
          clauseText.value = '';
        }
      });
  }


  bindDataEvents() {
    // Données entreprise
    const fields = [
      'entreprise-initiateur', 'entreprise-poste', 'entreprise-adresse',
      'entreprise-telephone', 'entreprise-email', 'entreprise-siret',
      'ref-devis', 'ref-cdc', 'projet-nom', 'projet-description'
    ];

    fields.forEach(fieldId => {
      const element = document.getElementById(fieldId);
      if (element) {
        element.addEventListener('input', (e) => {
          this.updateContratData(fieldId, e.target.value);
        });
      }
    });
  }

  updateContratData(fieldId, value) {
    const parts = fieldId.split('-');
    if (parts.length === 2) {
      const [section, field] = parts;
      if (section === 'entreprise') {
        this.contratData.entreprise[field] = value;
      } else if (section === 'ref') {
        this.contratData.references[field === 'devis' ? 'devis' : 'cahierCharges'] = value;
      } else if (section === 'projet') {
        this.contratData.projet[field] = value;
      }
    }
    console.log('[CONTRAT] Données mises à jour:', this.contratData);
  }

  generatePreview() {
    if (!this.validateForm()) {
      alert('Veuillez remplir tous les champs obligatoires.');
      return;
    }

    console.log('[CONTRAT] Aperçu des données du contrat:', this.contratData);
    alert('Aperçu généré. Template PDF à implémenter.');
  }

  exportPDF() {
    if (!this.validateForm()) {
      alert('Veuillez remplir tous les champs obligatoires.');
      return;
    }

    console.log('[CONTRAT] Export PDF - données:', this.contratData);
    alert('Export PDF à implémenter.');
  }

  validateForm() {
    // Validation des champs obligatoires
    const required = [
      'entreprise-initiateur', 'entreprise-poste', 'entreprise-adresse',
      'ref-devis', 'ref-cdc', 'projet-nom', 'client-nom', 'client-email'
    ];

    for (const fieldId of required) {
      const element = document.getElementById(fieldId);
      if (!element || !element.value.trim()) {
        console.warn(`[CONTRAT] Champ obligatoire manquant: ${fieldId}`);
        return false;
      }
    }

    return true;
  }
}

// Exposer la classe globalement pour le chargement dynamique
window.ContratModule = ContratModule;
