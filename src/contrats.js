class ContratModule {
  constructor() {
    const company = window.crmPreferences.company();
    this.contratData = {
      entreprise: {
        nom: company.name || "",
        forme: company.legalForm || "",
        initiateur: company.contactName || "",
        poste: "",
        adresse: company.address || "",
        telephone: company.phone || "",
        email: company.email || "",
        siret: company.siret || "",
        tva: company.vatNumber || "",
      },
      numero: "",
      date: new Date().toLocaleDateString(window.crmPreferences.locale()),
      titre: "",
      clientType: "",
      client: {
        nom: "",
        statut: "",
        adresse: "",
        telephone: "",
        email: "",
        siret: "",
        representant: "",
      },
      references: {
        devis: "",
        cahierCharges: "",
      },
      projet: {
        nom: "",
        description: "",
      },
      dispositionsParticulieres: "",
      dateSignaturePrestataire: "",
      dateSignatureClient: "",
    };
    this.allClauses = [];
    this.documentNumberClaimed = false;
    this.init();
  }

  init() {
    this.renderForm();
    window.crmDocumentAssociation.loadClients();
  }

  renderForm() {
    const contentArea = document.getElementById("content-area");
    contentArea.innerHTML = `
      <style id="contrat-inline-style">
        .contrat-container { max-width:1600px; margin:0 auto; padding:0; background:transparent; border:0; border-radius:0; font-family:inherit; box-shadow:none; }
        .contrat-header { display:flex; justify-content:space-between; gap:24px; align-items:flex-start; }
        .contrat-heading { min-width:0; }
        .contrat-header h1 { margin:0 0 12px; color:var(--text); font-size:24px; font-weight:650; }
        .btn-admin { border:1px solid var(--action-bg); border-radius:var(--radius-sm); background:var(--action-bg); color:var(--action-text); padding:9px 15px; font:inherit; font-weight:600; cursor:pointer; }
        .contrat-sections-group { border:1px solid var(--border); border-radius:var(--radius); background:var(--surface); overflow:hidden; margin-bottom:16px; }
        .section-group-header { display:flex; align-items:center; gap:10px; padding:11px 15px; position:relative; background:var(--surface-soft); border-bottom:1px solid var(--border); }
        .section-group-header h2 { margin:0; color:var(--text); font-size:16px; font-weight:650; letter-spacing:0; }
        .section-badge { font-size:10px; font-weight:650; letter-spacing:.04em; padding:4px 8px; border:1px solid var(--border); border-radius:6px; background:var(--surface); color:var(--text-muted); text-transform:uppercase; }
        .optional-badge { display:inline-flex; align-items:center; margin-left:auto; padding:4px 9px; border:1px solid var(--outline-teal); border-radius:999px; background:var(--surface); color:var(--outline-teal); font-size:10px; font-weight:700; letter-spacing:.04em; line-height:1.2; white-space:nowrap; }
        .admin-section { background:var(--surface); border-left:3px solid var(--border); }
        .admin-header h2 { color:var(--text); }
        .admin-badge { border-color:var(--border); background:var(--surface-muted); color:var(--text-muted); }
        .legal-section { background:var(--surface); border-left:3px solid var(--border); }
        .legal-header h2 { color:var(--text); }
        .legal-badge { border-color:var(--border); background:var(--surface); color:var(--text-muted); }
        .form-section { padding:18px 20px 20px; }
        .form-row { display:flex; flex-wrap:wrap; gap:16px; margin-bottom:16px; }
        .form-field { flex:1 1 240px; display:flex; flex-direction:column; gap:8px; }
        .form-field.full { flex:1 1 100%; }
        .form-field label { font-size:12px; font-weight:600; color:var(--text-muted); }
        .form-field input, .form-field select, .form-field textarea { padding:9px 11px; border:1px solid var(--border); border-radius:var(--radius-sm); font:inherit; background:var(--surface); color:var(--text); }
        .form-field input[readonly] { background:var(--surface-muted); color:var(--text-muted); }
        .form-field input:focus, .form-field select:focus, .form-field textarea:focus { outline:2px solid var(--accent-soft); border-color:var(--accent); }
        .form-field textarea { min-height:80px; resize:vertical; }
        .clauses-table { width:100%; border-collapse:collapse; margin-top:16px; }
        .clauses-table th, .clauses-table td { padding:12px 14px; border:1px solid var(--border); color:var(--text); text-align:left; vertical-align:top; }
        .clauses-table th { background:var(--surface-soft); font-weight:600; color:var(--text-muted); }
        .clauses-table td:nth-child(2) { white-space:pre-line; max-width:400px; }
        .clauses-table .type-badge { padding:4px 8px; border:1px solid var(--border); border-radius:var(--radius-sm); background:var(--surface); color:var(--text-muted); font-size:11px; font-weight:600; }
        .clauses-table .type-b2b { background:var(--accent-soft); color:var(--accent); }
        .clauses-table .type-b2c, .clauses-table .type-commun { background:var(--surface-muted); color:var(--text-muted); }
      </style>
      <div class="contrat-container">
        <div class="contrat-header devis-header">
          <div class="contrat-heading">
            <h1>Créateur de contrat</h1>
            <div class="devis-info">
              <span><strong>N° Contrat :</strong> ${window.escapeHtml(this.contratData.numero || 'à saisir')}</span>
              <span><strong>Date :</strong> ${window.escapeHtml(this.contratData.date)}</span>
            </div>
          </div>
        </div>
        ${window.crmAppPreferences?.documents?.numbering?.contract?.mode === 'manual' ? `<label class="manual-number-field" for="contrat-numero-manuel">Numéro du contrat<input id="contrat-numero-manuel" maxlength="64" value="${window.escapeHtml(this.contratData.numero)}" placeholder="Saisir le numéro"></label>` : ''}
        ${window.crmDocumentAssociation.pickerMarkup()}
        <!-- Section Entreprise Initiatrice -->
        <div class="contrat-sections-group admin-section">
          <div class="section-group-header admin-header">
            <h2>Entreprise initiatrice</h2>
            <span class="section-badge admin-badge">OBLIGATOIRE</span>
          </div>
          <div class="form-section">
            <div class="form-row">
              <div class="form-field">
                <label>Nom de l'entreprise</label>
                <input type="text" id="entreprise-nom" value="${window.escapeHtml(this.contratData.entreprise.nom)}" placeholder="Nom de l'entreprise">
              </div>
              <div class="form-field">
                <label>Date de rédaction</label>
                <input type="text" id="contrat-date" value="${window.escapeHtml(this.contratData.date)}" readonly>
              </div>
            </div>
            <div class="form-row">
              <div class="form-field">
                <label>Forme juridique</label>
                <input type="text" id="entreprise-forme" value="${window.escapeHtml(this.contratData.entreprise.forme)}" placeholder="Forme juridique">
              </div>
              <div class="form-field">
                <label>Initiateur du contrat *</label>
                <input type="text" id="entreprise-initiateur" value="${window.escapeHtml(this.contratData.entreprise.initiateur)}" placeholder="Nom et prénom" required>
              </div>
              <div class="form-field">
                <label>Poste/Fonction *</label>
                <input type="text" id="entreprise-poste" value="${window.escapeHtml(this.contratData.entreprise.poste)}" placeholder="Fonction" required>
              </div>
            </div>
            <div class="form-row">
              <div class="form-field full">
                <label>Adresse complète de l'entreprise *</label>
                <textarea id="entreprise-adresse" placeholder="Adresse, code postal, ville" required>${window.escapeHtml(this.contratData.entreprise.adresse)}</textarea>
              </div>
            </div>
            <div class="form-row">
              <div class="form-field">
                <label>Téléphone</label>
                <input type="tel" id="entreprise-telephone" value="${window.escapeHtml(this.contratData.entreprise.telephone)}" placeholder="Téléphone professionnel">
              </div>
              <div class="form-field">
                <label>Email</label>
                <input type="email" id="entreprise-email" value="${window.escapeHtml(this.contratData.entreprise.email)}" placeholder="Adresse e-mail professionnelle">
              </div>
              <div class="form-field">
                <label>Identifiant d'entreprise</label>
                <input type="text" id="entreprise-siret" value="${window.escapeHtml(this.contratData.entreprise.siret)}" placeholder="Identifiant d'entreprise (facultatif)">
              </div>
              <div class="form-field">
                <label>Numéro de TVA</label>
                <input type="text" id="entreprise-tva" value="${window.escapeHtml(this.contratData.entreprise.tva)}" placeholder="Numéro de TVA (facultatif)">
              </div>
            </div>
          </div>
        </div>
        <!-- Section Type de Client -->
        <div class="contrat-sections-group legal-section">
          <div class="section-group-header legal-header">
            <h2>Type de contractant</h2>
            <span class="section-badge legal-badge">OBLIGATOIRE</span>
          </div>
          <div class="form-section">
            <div class="form-row">
              <div class="form-field full">
                <label>Type de client *</label>
                <div class="radio-group">
                  <div class="radio-option">
                    <input type="radio" id="client-b2b" name="client-type" value="B2B">
                    <label for="client-b2b" class="radio-label">
                      <span class="radio-icon"></span>
                      <span class="radio-text">
                        <strong>Entreprise (B2B)</strong>
                        <small>Société, association, collectivité</small>
                      </span>
                    </label>
                  </div>
                  <div class="radio-option">
                    <input type="radio" id="client-b2c" name="client-type" value="B2C">
                    <label for="client-b2c" class="radio-label">
                      <span class="radio-icon"></span>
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
        <!-- Section Références facultatives -->
        <div class="contrat-sections-group admin-section">
          <div class="section-group-header admin-header">
            <h2>Références contractuelles</h2>
            <span class="section-badge optional-badge">FACULTATIF</span>
          </div>
          <div class="form-section">
            <div class="form-row">
              <div class="form-field">
                <label for="ref-devis">Référence du devis signé (facultatif)</label>
                <input type="text" id="ref-devis" placeholder="Référence du devis">
              </div>
              <div class="form-field">
                <label for="ref-cdc">Référence du cahier des charges (facultatif)</label>
                <input type="text" id="ref-cdc" placeholder="Référence du cahier des charges">
              </div>
            </div>
          </div>
        </div>
        <!-- Section Projet -->
        <div class="contrat-sections-group legal-section">
          <div class="section-group-header legal-header">
            <h2>Informations projet</h2>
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
        <!-- Section Clauses Contractuelles -->
        <div class="contrat-sections-group legal-section">
          <div class="section-group-header legal-header">
            <h2>Clauses contractuelles</h2>
            <span class="section-badge legal-badge">PERSONNALISABLE</span>
          </div>
          <div class="form-section">
            <div class="form-row">
              <div class="form-field">
                <label>Sélectionner une clause</label>
                <select id="clause-select" style="width:100%;">
                  <option value="">-- Choisir une clause --</option>
                </select>
              </div>
              <div class="form-field" style="align-self:flex-end;">
                <button id="add-clause-btn" class="btn-admin" type="button">Ajouter au contrat</button>
              </div>
            </div>
            <div class="form-row">
              <div class="form-field full">
                <table class="clauses-table" id="clauses-table">
                  <thead>
                    <tr>
                      <th>Titre de la clause</th>
                      <th>Texte</th>
                      <th>Type</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody id="clauses-table-body">
                  </tbody>
                </table>
              </div>
            </div>
            <div class="form-row">
              <div class="form-field full contract-terms-field">
                <label for="dispositions-particulieres">Dispositions complémentaires</label>
                <textarea id="dispositions-particulieres" placeholder="Saisir les conditions particulières propres à ce contrat">${window.escapeHtml(this.contratData.dispositionsParticulieres)}</textarea>
                <p class="contract-terms-help">Ce texte sera inséré après les clauses sélectionnées et avant les signatures.</p>
              </div>
            </div>
          </div>
        </div>
        <section class="form-section document-actions-section" aria-labelledby="contract-actions-title">
          <h3 id="contract-actions-title">Actions du document</h3>
          <div class="document-actions" role="group" aria-label="Actions sur le contrat">
            <button id="contrat-save-draft" class="btn-secondary">Enregistrer le brouillon CRM</button>
            <button id="contrat-preview" class="btn-secondary">Aperçu</button>
            <button id="contrat-export" class="btn-primary">Générer le PDF</button>
          </div>
        </section>
      </div>
    `;
    this.renderClientFields();
    this.bindEvents();
  }

  renderClientFields() {
    const clientTypeRadio = document.querySelector(
      'input[name="client-type"]:checked'
    );
    const clientType = clientTypeRadio ? clientTypeRadio.value : "";
    const container = document.getElementById("client-fields");
    if (!container) return;
    if (!clientType) {
      container.innerHTML = "<p>Sélectionnez le type de client pour afficher les champs correspondants.</p>";
      return;
    }
    if (clientType === "B2B") {
      container.innerHTML = `
        <div class="form-row">
          <div class="form-field">
            <label>Nom de l'entreprise *</label>
            <input type="text" id="client-nom" placeholder="Nom de l'entreprise" required>
          </div>
          <div class="form-field">
            <label>Statut juridique</label>
            <input type="text" id="client-statut" placeholder="Forme juridique">
          </div>
        </div>
        <div class="form-row">
          <div class="form-field">
            <label>Représentant légal *</label>
            <input type="text" id="client-representant" placeholder="Nom du représentant" required>
          </div>
          <div class="form-field">
            <label>Identifiant d'entreprise</label>
            <input type="text" id="client-siret" placeholder="Identifiant d'entreprise (facultatif)">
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
            <input type="tel" id="client-telephone" placeholder="Téléphone">
          </div>
          <div class="form-field">
            <label>Email *</label>
            <input type="email" id="client-email" placeholder="Adresse e-mail" required>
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
            <input type="tel" id="client-telephone" placeholder="Téléphone">
          </div>
          <div class="form-field">
            <label>Email *</label>
            <input type="email" id="client-email" placeholder="Adresse e-mail" required>
          </div>
        </div>
      `;
    }
  }

  bindEvents() {
    // Boutons Aperçu et Export PDF
    setTimeout(() => {
      const previewBtn = document.getElementById("contrat-preview");
      const exportBtn = document.getElementById("contrat-export");
      const saveDraftBtn = document.getElementById("contrat-save-draft");
      if (previewBtn) previewBtn.onclick = () => this.generatePreview();
      if (exportBtn) exportBtn.onclick = () => this.exportPDF();
      if (saveDraftBtn) saveDraftBtn.onclick = () => this.saveCrmDraft();
    }, 0);
    const manualNumber = document.getElementById('contrat-numero-manuel');
    if (manualNumber) manualNumber.addEventListener('input', event => { this.contratData.numero = event.target.value.trim(); });
    // Type de client
    setTimeout(() => {
      const radios = document.querySelectorAll('input[name="client-type"]');
      radios.forEach((radio) => {
        radio.onchange = (e) => {
          if (e.target.checked) {
            this.contratData.clientType = e.target.value;
            this.renderClientFields();
          }
        };
      });
    }, 0);
    // Champs dynamiques
    this.bindDataEvents();
    // Clauses
    setTimeout(() => {
      const clauseSelect = document.getElementById("clause-select");
      const addClauseBtn = document.getElementById("add-clause-btn");
      const clausesTableBody = document.getElementById("clauses-table-body");
      const loadAllClauses = async () => {
        try {
          const response = await window.crmPreferences.apiFetch('/api/contract-clauses');
          const result = await response.json();
          if (!response.ok) throw new Error(result.error || 'Impossible de charger les clauses.');
          this.allClauses = Array.isArray(result.clauses) ? result.clauses : [];
        } catch (error) {
          console.error('Bibliothèque de clauses indisponible:', error.message);
          this.allClauses = [];
        }
        clauseSelect.replaceChildren(new Option('-- Choisir une clause --', ''));
        this.allClauses.forEach((clause) => {
          const opt = document.createElement("option");
          opt.value = clause.id;
          opt.textContent = `[${clause.category}] ${clause.nom}`;
          clauseSelect.appendChild(opt);
        });
        if (!this.allClauses.length) {
          clauseSelect.options[0].textContent = 'Bibliothèque partagée indisponible ou vide';
        }
      };
      loadAllClauses();
      if (addClauseBtn) {
        addClauseBtn.onclick = () => {
          const selectedId = clauseSelect.value;
          if (!selectedId) return;
          const clause = this.allClauses.find((c) => c.id === selectedId);
          if (!clause) return;
          const type = clause.clientType || (clause.nom.includes("(B2B)") ? "B2B" : clause.nom.includes("(B2C)") ? "B2C" : "Commun");
          const typeBadgeClass =
            type === "B2B"
              ? "type-b2b"
              : type === "B2C"
              ? "type-b2c"
              : "type-commun";
          const row = document.createElement("tr");
          row.innerHTML = `
            <td></td>
            <td></td>
            <td><span class="type-badge ${typeBadgeClass}">${type}</span></td>
            <td style="text-align:center;"><button class="btn-admin" type="button"></button></td>
          `;
          row.cells[0].textContent = clause.nom;
          row.cells[1].textContent = clause.texte;
          row.querySelector("button").onclick = () => row.remove();
          clausesTableBody.appendChild(row);
          clauseSelect.value = "";
        };
      }
    }, 0);
  }

  async saveCrmDraft() {
    try {
      this.collectFormData();
      const title = `Contrat${this.contratData.client?.nom ? ` · ${this.contratData.client.nom}` : ''}`;
      const result = await window.crmDocumentAssociation.saveDraft('contract', title, this.contratData);
      alert(`Brouillon enregistré dans le CRM (ID ${result.id}).`);
    } catch (error) { alert(error.message); }
  }

  bindDataEvents() {
    const fields = [
      "entreprise-initiateur",
      "entreprise-nom",
      "entreprise-forme",
      "entreprise-poste",
      "entreprise-adresse",
      "entreprise-telephone",
      "entreprise-email",
      "entreprise-siret",
      "entreprise-tva",
      "ref-devis",
      "ref-cdc",
      "projet-nom",
      "projet-description",
    ];
    fields.forEach((fieldId) => {
      const el = document.getElementById(fieldId);
      if (el)
        el.addEventListener("input", (e) =>
          this.updateContratData(fieldId, e.target.value)
        );
    });
    const contractTerms = document.getElementById("dispositions-particulieres");
    if (contractTerms) {
      contractTerms.addEventListener("input", (event) => {
        this.contratData.dispositionsParticulieres = event.target.value;
      });
    }
  }

  updateContratData(fieldId, value) {
    const parts = fieldId.split("-");
    if (parts.length === 2) {
      const [section, field] = parts;
      if (section === "entreprise") this.contratData.entreprise[field] = value;
      else if (section === "ref")
        this.contratData.references[
          field === "devis" ? "devis" : "cahierCharges"
        ] = value;
      else if (section === "projet") this.contratData.projet[field] = value;
    }
  }

  collectFormData() {
    // Récupère toutes les valeurs du formulaire
    const get = (id) => {
      const el = document.getElementById(id);
      return el ? el.value.trim() : "";
    };
    this.contratData.entreprise.initiateur = get("entreprise-initiateur");
    this.contratData.entreprise.nom = get("entreprise-nom");
    this.contratData.entreprise.forme = get("entreprise-forme");
    this.contratData.entreprise.poste = get("entreprise-poste");
    this.contratData.entreprise.adresse = get("entreprise-adresse");
    this.contratData.entreprise.telephone = get("entreprise-telephone");
    this.contratData.entreprise.email = get("entreprise-email");
    this.contratData.entreprise.siret = get("entreprise-siret");
    this.contratData.entreprise.tva = get("entreprise-tva");
    this.contratData.references.devis = get("ref-devis");
    this.contratData.references.cahierCharges = get("ref-cdc");
    this.contratData.projet.nom = get("projet-nom");
    this.contratData.projet.description = get("projet-description");
    this.contratData.dispositionsParticulieres = get("dispositions-particulieres");
    this.contratData.client.nom = get("client-nom");
    this.contratData.client.statut = get("client-statut");
    this.contratData.client.representant = get("client-representant");
    this.contratData.client.siret = get("client-siret");
    this.contratData.client.adresse = get("client-adresse");
    this.contratData.client.telephone = get("client-telephone");
    this.contratData.client.email = get("client-email");
  }

  getSelectedClauses() {
    const rows = document.querySelectorAll("#clauses-table-body tr");
    const clauses = [];
    rows.forEach((row) => {
      const tds = row.querySelectorAll("td");
      if (tds.length >= 3) {
        clauses.push({
          nom: tds[0].textContent,
          texte: tds[1].textContent,
          type: tds[2].textContent,
        });
      }
    });
    return clauses;
  }

  generateContratHTML(formData, clauses) {
    const contractNumber = formData.numero || "CTR-XXXXXXX";
    const escape = window.escapeHtml;
    const dispositionsParticulieres = String(formData.dispositionsParticulieres || "").trim();
    // Format professionnel : structure par articles, pas de tableau, style sobre
    // On regroupe les clauses en articles
    let articlesHtml = "";
    clauses.forEach((clause, idx) => {
      articlesHtml += `
        <div class="article-block">
          <div class="article-title">Article ${idx + 1}</div>
          <div class="article-content">${escape(clause.texte).replace(/\n/g, "<br>")}</div>
        </div>
      `;
    });
    const dispositionsHtml = dispositionsParticulieres
      ? `<section class="contract-legal-terms"><h2>Dispositions complémentaires</h2><p>${escape(dispositionsParticulieres).replace(/\r?\n/g, "<br>")}</p></section>`
      : "";

    return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>Contrat ${escape(contractNumber)}</title>
      <style>
        body { font-family: 'Segoe UI', Arial, sans-serif; margin: 0; padding: 0; color: #222; background: #fff; }
        .contrat-doc-container { max-width: 900px; margin: 40px auto 40px; background: #fff; border-radius: 12px; box-shadow: 0 4px 24px rgba(0,0,0,0.07); padding: 48px 54px 38px; }
        .contrat-header { display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid #e3e7ed; padding-bottom: 18px; margin-bottom: 32px; }
        .contrat-title-block { text-align: right; }
        .contrat-title { font-size: 2.1em; font-weight: 700; color: #164a2f; margin-bottom: 2px; }
        .contrat-subtitle { font-size: 1.1em; color: #4d5b60; font-weight: 500; }
        .contrat-meta { font-size: 0.95em; color: #6b7280; margin-top: 8px; }
        .contrat-infos { display: flex; gap: 38px; margin-bottom: 32px; }
        .contrat-block { background: #f3f6f9; border-radius: 8px; padding: 18px 22px; font-size: 1em; color: #1a463d; flex: 1; }
        .contrat-block strong { color: #164a2f; }
        .contrat-block .label { font-size: 0.9em; color: #6b7280; font-weight: 600; margin-bottom: 4px; display: block; }
        .contrat-articles { margin-bottom: 38px; }
        .article-block { margin-bottom: 22px; }
        .article-title { font-size: 1.08em; font-weight: 700; color: #1c7047; margin-bottom: 6px; }
        .article-content { font-size: 1em; color: #222; background: #f8f9fa; border-radius: 6px; padding: 12px 16px; }
        .contract-legal-terms { margin: 0 0 32px; padding: 18px 22px; border-left: 3px solid #6b7280; border-radius: 8px; background: #f8f9fa; color: #374151; }
        .contract-legal-terms h2 { margin: 0 0 10px; color: #164a2f; font-size: 1.1em; }
        .contract-legal-terms p { margin: 0; line-height: 1.6; }
        .signatures { display: flex; justify-content: space-between; gap: 38px; margin-top: 38px; }
        .signature-block { flex: 1; text-align: center; background: #f3f6f9; border-radius: 8px; padding: 18px 22px; }
        .signature-title { font-weight: 700; color: #164a2f; margin-bottom: 8px; }
        .signature-date { font-size: 0.95em; color: #6b7280; margin-bottom: 18px; }
        .signature-mention { font-size: 1em; color: #1c7047; margin-bottom: 18px; }
        .signature-line { border-bottom: 1.5px solid #164a2f; width: 80%; margin: 18px auto 0; }
        ${window.crmPreferences.documentTemplateCSS()}
      </style>
    </head>
    <body class="document-design-${window.crmPreferences.documentStyle('contract')}">
      <div class="contrat-doc-container">
        <div class="contrat-header">
          ${window.crmPreferences.documentLogo()}
          <div class="contrat-title-block">
            <div class="contrat-title">CONTRAT PROFESSIONNEL</div>
            <div class="contrat-subtitle">${
              escape(formData.titre || "Contrat de prestation")
            }</div>
            <div class="contrat-meta">N° ${escape(contractNumber)} &nbsp;|&nbsp; Date : ${
      escape(formData.date || "")
    }</div>
          </div>
        </div>
        <div class="contrat-infos">
          <div class="contrat-block">
            <span class="label">Client</span>
            <strong>${escape(formData.client.nom || "")}</strong><br>
            ${formData.client.statut ? escape(formData.client.statut) + "<br>" : ""}
            ${
              formData.client.representant
                ? "Représenté par : " + escape(formData.client.representant) + "<br>"
                : ""
            }
            ${
              formData.client.siret
                ? "Identifiant d'entreprise : " + escape(formData.client.siret) + "<br>"
                : ""
            }
            ${
              formData.client.email
                ? "Email : " + escape(formData.client.email) + "<br>"
                : ""
            }
            ${formData.client.adresse ? escape(formData.client.adresse) + "<br>" : ""}
            ${
              formData.client.telephone
                ? "Téléphone : " + escape(formData.client.telephone) + "<br>"
                : ""
            }
          </div>
          <div class="contrat-block">
            <span class="label">Prestataire</span>
            <strong>${escape(formData.entreprise.nom || "")}</strong><br>
            ${formData.entreprise.forme ? escape(formData.entreprise.forme) + "<br>" : ""}
            ${
              formData.entreprise.initiateur
                ? "Représenté par : " + escape(formData.entreprise.initiateur) + "<br>"
                : ""
            }
            ${
              formData.entreprise.siret
                ? "Identifiant d'entreprise : " + escape(formData.entreprise.siret) + "<br>"
                : ""
            }
            ${
              formData.entreprise.tva
                ? "Numéro de TVA : " + escape(formData.entreprise.tva) + "<br>"
                : ""
            }
            ${
              formData.entreprise.email
                ? "Email : " + escape(formData.entreprise.email) + "<br>"
                : ""
            }
            ${
              formData.entreprise.adresse
                ? escape(formData.entreprise.adresse) + "<br>"
                : ""
            }
            ${
              formData.entreprise.telephone
                ? "Téléphone : " + escape(formData.entreprise.telephone) + "<br>"
                : ""
            }
          </div>
        </div>
        <div class="contrat-articles">
          ${articlesHtml}
        </div>
        ${dispositionsHtml}
        <div class="signatures">
          <div class="signature-block">
            <div class="signature-title">Signature du prestataire</div>
            <div class="signature-date">Fait le : ${
              escape(formData.dateSignaturePrestataire || "")
            }</div>
            <div class="signature-mention"></div>
            <div class="signature-line"></div>
          </div>
          <div class="signature-block">
            <div class="signature-title">Signature du client</div>
            <div class="signature-date">Fait le : ${
              escape(formData.dateSignatureClient || "")
            }</div>
            <div class="signature-mention"></div>
            <div class="signature-line"></div>
          </div>
        </div>
      </div>
    </body>
    </html>
    `;
  }

  showPreviewModal(htmlContent) {
    const previewWindow = window.open(
      "",
      "_blank",
      "width=900,height=700,scrollbars=yes"
    );
    if (!previewWindow) {
      alert("La fenêtre d’aperçu n’a pas pu être ouverte.");
      return;
    }
    previewWindow.document.write(htmlContent);
    previewWindow.document.close();
    previewWindow.focus();
  }

  async downloadPDF(htmlContent) {
    try {
      const fileName = `Contrat_${this.contratData.numero}_${
        new Date().toISOString().split("T")[0]
      }.pdf`;
      const result = await window.crmBridge.savePdf({
        path: fileName,
        html: htmlContent,
        crmAssociation: window.crmDocumentAssociation.forExport('CONTRAT', this.contratData.numero),
      });
      if (result.success) {
        alert(window.crmDocumentAssociation.exportMessage('Contrat', result));
      } else if (result.cancelled) {
        return;
      } else {
        alert("Erreur lors de la génération du PDF");
      }
    } catch (err) {
      alert("Erreur export PDF : " + err.message);
    }
  }

  validateForm() {
    if (window.crmAppPreferences?.documents?.numbering?.contract?.mode === 'manual') {
      this.contratData.numero = window.crmPreferences.formatManualDocumentNumber('contract', document.getElementById('contrat-numero-manuel')?.value);
      if (!this.contratData.numero) {
        alert('Veuillez saisir le numéro du contrat.');
        return false;
      }
    }
    if (!this.contratData.clientType) {
      alert("Sélectionnez un type de client.");
      return false;
    }

    const required = [
      "entreprise-initiateur",
      "entreprise-poste",
      "entreprise-adresse",
      "projet-nom",
      "client-nom",
      "client-email",
    ];
    for (const fieldId of required) {
      const el = document.getElementById(fieldId);
      if (!el || !el.value.trim()) {
        console.warn(`[CONTRAT] Champ obligatoire manquant: ${fieldId}`);
        return false;
      }
    }
    return true;
  }

  async ensureDocumentNumber() {
    if (this.documentNumberClaimed && this.contratData.numero) return true;
    try {
      if (window.crmAppPreferences?.documents?.numbering?.contract?.mode === 'manual') {
        this.contratData.numero = window.crmPreferences.formatManualDocumentNumber('contract', document.getElementById('contrat-numero-manuel')?.value);
        await window.crmPreferences.claimDocumentNumber('contract', this.contratData.numero);
      } else {
        this.contratData.numero = await window.crmPreferences.nextDocumentNumber('contract', new Date());
      }
      this.documentNumberClaimed = true;
      const numberLabel = document.querySelector('.contrat-header .devis-info span:first-child');
      if (numberLabel) numberLabel.innerHTML = `<strong>N° Contrat :</strong> ${window.escapeHtml(this.contratData.numero)}`;
      return true;
    } catch (error) {
      alert(error.message);
      return false;
    }
  }

  async generatePreview() {
    if (!this.validateForm()) {
      alert("Veuillez remplir tous les champs obligatoires.");
      return;
    }
    if (!await this.ensureDocumentNumber()) return;
    this.collectFormData();
    const clauses = this.getSelectedClauses();
    const pdfContent = this.generateContratHTML(this.contratData, clauses);
    this.showPreviewModal(pdfContent);
  }

  async exportPDF() {
    if (!this.validateForm()) {
      alert("Veuillez remplir tous les champs obligatoires.");
      return;
    }
    if (!await this.ensureDocumentNumber()) return;
    this.collectFormData();
    const clauses = this.getSelectedClauses();
    const pdfContent = this.generateContratHTML(this.contratData, clauses);
    this.downloadPDF(pdfContent);
  }
}

window.ContratModule = ContratModule;
