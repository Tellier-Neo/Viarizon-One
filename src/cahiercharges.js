class CahierChargesManager {
  // Génère le HTML du CDC pour export PDF et preview, sur le modèle du devis/facture
  generateCDC_HTML() {
    // Logo
    let logoBase64 = '';
    try {
      if (window.require) {
        const fs = require('fs');
        const path = require('path');
        const logoPath = path.join(process.cwd(), 'src', 'assets', 'logo.png');
        const logoBuffer = fs.readFileSync(logoPath);
        logoBase64 = `data:image/png;base64,${logoBuffer.toString('base64')}`;
      }
    } catch (e) {
      logoBase64 = '';
    }

    // Sections administratives
    const adminSections = this.sectionsStatiques.map(s => `
      <div class="cdc-section">
        <h3>${s.titre}</h3>
        <div>${s.contenu ? s.contenu.replace(/\n/g,'<br>') : '<em>Contenu à renseigner</em>'}</div>
      </div>
    `).join('');

    // Sections techniques
    const techSections = this.sectionsDynamiques.map(s => `
      <div class="cdc-section">
        <h3>${s.titre}</h3>
        <div>${s.description ? s.description.replace(/\n/g,'<br>') : '<em>Description à renseigner</em>'}</div>
        <table class="cdc-table">
          <thead>
            <tr><th>Demande</th><th>Critère d'acceptation</th><th>Accepté</th></tr>
          </thead>
          <tbody>
            ${s.requirements.map(r => `
              <tr>
                <td>${r.demande}</td>
                <td>${r.critere}</td>
                <td>${r.accepte}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `).join('');

    // Mentions légales
    const legal = `
      <div class="cdc-legal">
        <h4>Mentions légales</h4>
        <p>Ce cahier des charges est confidentiel et destiné à l'usage exclusif du client.</p>
        <p>Blume Horizon - Tous droits réservés.</p>
      </div>
    `;

    // Structure principale
    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Cahier des Charges ${this.projectData.numero}</title>
        <style>
          body { font-family: Arial, sans-serif; margin: 20px; color: #333; }
          .header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 30px; border-bottom: 2px solid #007cba; padding-bottom: 20px; }
          .logo { max-width: 120px; max-height: 70px; }
          .title { color: #007cba; font-size: 28px; font-weight: bold; }
          .cdc-details { margin-bottom: 30px; }
          .cdc-details div { margin-bottom: 5px; }
          .cdc-section { margin-bottom: 30px; }
          .cdc-section h3 { color: #007cba; font-size: 20px; margin-bottom: 10px; }
          .cdc-table { width: 100%; border-collapse: collapse; margin-top: 10px; }
          .cdc-table th, .cdc-table td { border: 1px solid #ddd; padding: 10px; text-align: left; }
          .cdc-table th { background-color: #f5f5f5; }
          .cdc-legal { font-size: 12px; color: #666; margin-top: 30px; border-top: 1px solid #ddd; padding-top: 15px; }
        </style>
      </head>
      <body>
        <div class="header">
          <img src="${logoBase64}" alt="Logo" class="logo">
          <div class="title">CAHIER DES CHARGES</div>
        </div>
        <div class="cdc-details">
          <div><strong>Projet:</strong> ${this.projectData.nom}</div>
          <div><strong>N°:</strong> ${this.projectData.numero}</div>
          <div><strong>Date:</strong> ${this.projectData.date}</div>
          <div><strong>Client:</strong> ${this.projectData.client}</div>
        </div>
        <h2>Sections Administratives</h2>
        ${adminSections}
        <h2>Sections Techniques</h2>
        ${techSections}
        ${legal}
      </body>
      </html>
    `;
  }
  constructor() {
    console.log(
      "[CahierChargesManager] v1.0.0 - Créateur de Cahier des Charges"
    );
    this.sectionsStatiques = [
      {
        id: "contexte",
        numero: "1",
        titre: "Contexte du projet",
        contenu: "",
      },
      {
        id: "objectifs",
        numero: "2",
        titre: "Objectifs du projet",
        contenu: "",
      },
      {
        id: "client",
        numero: "3",
        titre: "Informations sur le client",
        contenu: "",
      },
    ];
    this.sectionsDynamiques = [
      {
        numero: "4",
        titre: "Spécifications techniques",
        description: "",
        requirements: [{ demande: "", critere: "", accepte: "" }],
      }
    ];
    this.projectData = {
      nom: "",
      numero: this.generateNumero(),
      client: "",
      date: new Date().toLocaleDateString("fr-FR"),
    };
    this.init();
  }

  generateNumero() {
    const chiffres = Array.from({ length: 5 }, () =>
      Math.floor(Math.random() * 10)
    ).join("");
    const lettres = Array.from({ length: 4 }, () =>
      String.fromCharCode(65 + Math.floor(Math.random() * 26))
    ).join("");
    return `CDCH-${chiffres}${lettres}`;
  }

  init() {
    this.renderInterface();
    this.bindEvents();
  }

  renderInterface() {
    const contentArea = document.getElementById("content-area");
    contentArea.innerHTML = `
  <style id="cdc-inline-style">
        /* Thème administratif pastel (UI module uniquement) */
        :root:where(:has(.cdc-container)) {} /* no global variables to avoid leak */
        .cdc-container { max-width:1180px; margin:28px auto 72px; padding:34px 42px; background:#ffffff; border:1px solid #d9e2e7; border-radius:10px; font-family:'Segoe UI', Arial, sans-serif; box-shadow:0 4px 10px rgba(0,0,0,0.04); }
        .cdc-header { display:flex; justify-content:space-between; gap:40px; align-items:flex-start; padding-bottom:20px; margin-bottom:32px; border-bottom:2px solid #d9e2e7; }
  .document-type { margin:0; font-size:2rem; font-weight:700; letter-spacing:.5px; color:#164a2f; }
  .document-subtitle { font-size:1rem; margin-top:8px; color:#4d5b60; font-weight:500; }
        .header-right { display:flex; flex-direction:column; gap:12px; align-items:flex-end; }
        .document-number { font-size:0.7rem; letter-spacing:.6px; font-weight:600; background:#eef5f0; color:#2e493a; padding:6px 12px; border:1px solid #c7d7cd; border-radius:4px; }
        .cdc-actions { display:flex; gap:10px; }
  .btn-admin { background:#164a2f; color:#fff; border:none; padding:10px 20px; font-size:14px; font-weight:600; letter-spacing:.3px; border-radius:6px; cursor:pointer; transition:.25s background, .25s box-shadow, .25s transform; }
  .btn-admin:active { transform:translateY(1px); }
        .btn-admin:hover { background:#0f3823; box-shadow:0 2px 6px rgba(0,0,0,0.15); }
        .btn-admin.preview { background:#1c7047; }
        .btn-admin.preview:hover { background:#165a38; }
        .btn-admin.export, .btn-admin.add-tech { background:#e8cd55; color:#3a330a; }
        .btn-admin.export:hover, .btn-admin.add-tech:hover { background:#d4b63c; }
        .cdc-main { width:100%; }
        .cdc-editor { display:flex; flex-direction:column; gap:40px; }
        /* Bloc méta */
        .cdc-meta { background:#f2f9f4; border:1px solid #cfe3d7; padding:22px 26px 26px; border-radius:8px; }
  .cdc-meta h2 { margin:0 0 18px; font-size:1.3rem; color:#174e31; letter-spacing:.4px; }
        .meta-row { display:flex; flex-wrap:wrap; gap:26px; margin-bottom:10px; }
        .meta-field { flex:1 1 260px; display:flex; flex-direction:column; gap:6px; }
  .meta-field label { font-size:0.7rem; letter-spacing:.6px; text-transform:uppercase; font-weight:600; color:#4c5d52; }
  .meta-field input { padding:12px 16px; border:2px solid #c0d2c7; border-radius:8px; font-size:14px; background:#ffffff; transition:.18s border, .18s box-shadow; }
        .meta-field input[readonly] { background:#eef3f0; color:#4a5650; }
        .meta-field input:focus { outline:none; border-color:#1c7047; box-shadow:0 0 0 3px rgba(28,112,71,0.25); }
        /* Groupes */
        .cdc-sections-group { border:1px solid #d9e2e7; border-radius:10px; background:#ffffff; overflow:hidden; }
        .section-group-header { display:flex; align-items:center; gap:14px; padding:16px 22px; position:relative; }
        .section-group-header h2 { margin:0; font-size:0.95rem; font-weight:700; letter-spacing:.5px; }
        .section-icon { font-size:1.05rem; }
  .section-badge { font-size:0.6rem; font-weight:700; letter-spacing:1px; padding:6px 12px 5px; border-radius:40px; text-transform:uppercase; }
        /* Couleurs contextuelles pastel */
        .admin-section { background:linear-gradient(135deg,#e3f5eb 0%, #ffffff 120px); border-left:6px solid #1c7047; }
        .admin-header h2 { color:#1c7047; }
        .admin-badge { background:#1c7047; color:#fff; }
        .tech-section { background:linear-gradient(135deg,#fff7da 0%, #ffffff 120px); border-left:6px solid #d4b63c; }
        .tech-header h2 { color:#8a730f; }
        .section-dynamic-badge { background:#e8cd55; color:#3c360a; }
        .legal-section { background:linear-gradient(135deg,#eceff1 0%, #ffffff 140px); border-left:6px solid #6b7280; }
        .legal-header h2 { color:#555b63; }
        .legal-badge { background:#6b7280; color:#fff; }
        .legal-placeholder { padding:22px 26px 30px; font-size:0.7rem; color:#5b6268; font-style:italic; }
        .legal-placeholder small { display:block; margin-top:6px; color:#7a8087; font-style:normal; }
        /* Cartes */
  .section-card { background:#ffffff; border:1px solid #d9e2e7; border-radius:12px; margin:24px 28px 40px; padding:24px 28px 30px; box-shadow:0 4px 14px rgba(0,0,0,0.06); position:relative; }
  .flash-add { animation:flashAdd 2s ease-in-out; }
  @keyframes flashAdd { 0%{box-shadow:0 0 0 0 rgba(28,112,71,0.6); border-color:#1c7047;} 40%{box-shadow:0 0 0 6px rgba(28,112,71,0.0); border-color:#1c7047;} 70%{border-color:#d9e2e7;} 100%{box-shadow:0 4px 14px rgba(0,0,0,0.06); border-color:#d9e2e7;} }
        .section-header { display:flex; justify-content:space-between; gap:16px; align-items:flex-start; margin-bottom:12px; }
        .section-title { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
  .section-number-display { font-size:0.9rem; font-weight:600; color:#1c7047; }
  .section-name-display { font-size:0.9rem; font-weight:600; color:#243133; }
  .section-static-badge { background:#1c7047; color:#fff; font-size:0.6rem; padding:5px 11px 4px; border-radius:40px; letter-spacing:.8px; }
  .section-number, .section-name { padding:10px 14px; border:2px solid #c5d3cc; background:#f5faf7; border-radius:8px; font-size:14px; font-weight:500; }
  .section-number { width:80px; text-align:center; }
        .section-number:focus, .section-name:focus { outline:none; border-color:#1c7047; box-shadow:0 0 0 3px rgba(28,112,71,0.25); }
        /* Zones texte */
  .text-content-field, .description-field { display:flex; flex-direction:column; gap:8px; margin-bottom:24px; }
  .text-content-field label, .description-field label { font-size:0.7rem; font-weight:600; letter-spacing:.6px; text-transform:uppercase; color:#4d5b60; }
  .section-text-content, .section-description { width:100%; min-height:140px; resize:vertical; padding:14px 18px; border:2px solid #c5d3cc; border-radius:10px; font-size:14px; background:#ffffff; line-height:1.55; transition:.18s border, .18s box-shadow; }
        .section-text-content:focus, .section-description:focus { outline:none; border-color:#1c7047; box-shadow:0 0 0 3px rgba(28,112,71,0.25); }
        /* Tableau exigences */
  .requirements-table h4 { margin:14px 0 10px; font-size:1rem; font-weight:600; color:#2b3739; }
  .requirements-table table { width:100%; border-collapse:collapse; font-size:0.8rem; }
  .requirements-table th { background:#f0f4f2; padding:10px 12px; border:1px solid #d3dedd; text-align:left; font-weight:600; letter-spacing:.4px; color:#2b3739; }
  .requirements-table td { padding:8px 10px; border:1px solid #d3dedd; background:#ffffff; }
  .requirements-table input, .requirements-table select { width:100%; padding:10px 12px; border:2px solid #c0cfc8; background:#fff; border-radius:8px; font-size:14px; }
        .requirements-table input:focus, .requirements-table select:focus { outline:none; border-color:#1c7047; box-shadow:0 0 0 3px rgba(28,112,71,0.25); }
  .add-req-btn { font-size:13px; background:#e8cd55; color:#3a330a; border:none; border-radius:6px; padding:9px 16px; cursor:pointer; font-weight:600; }
        .add-req-btn:hover { background:#d4b63c; }
  .remove-req-btn { background:#dc2626; color:#fff; border:none; border-radius:6px; padding:8px 14px; cursor:pointer; font-size:13px; font-weight:600; }
        .remove-req-btn:hover { background:#b91c1c; }
        /* Validation */
  .section-validation { margin-top:30px; }
  .validation-table { background:#f6f9f8; border:1px solid #d3dedd; padding:20px 22px 26px; border-radius:12px; }
  .validation-grid { width:100%; border-collapse:collapse; font-size:0.8rem; }
  .validation-grid td { border:1px solid #d3dedd; padding:10px 12px; background:#ffffff; }
        .validation-label { font-weight:700; background:#eef4f2; color:#314240; }
        .validation-checkbox { text-align:center; font-weight:600; color:#314240; }
        .signature-cell { text-align:center; font-weight:600; background:#eef4f2; color:#1c7047; }
        .comment-label { background:#eef4f2; font-weight:600; color:#314240; }
  .comment-input textarea { width:100%; min-height:100px; resize:vertical; border:2px solid #c5d3cc; border-radius:10px; background:#ffffff; padding:14px 18px; font-size:14px; line-height:1.5; }
        .comment-input textarea[readonly] { background:#f1f4f3; color:#6b7572; }
        .signature-area { background:#fff; }
  .signature-box { min-height:90px; border:2px dashed #9fb6ab; border-radius:10px; }
        /* Utilitaires */
        .hidden { display:none !important; }
        .text-right { text-align:right; }
        /* Responsive */
        @media (max-width:880px){ .cdc-header{flex-direction:column; gap:22px;} .header-right{align-items:flex-start;} .section-card{margin:18px 18px 30px;} }
        @media (max-width:520px){ .section-number,.section-name{width:100%; text-align:left;} .cdc-actions{flex-wrap:wrap;} .cdc-container{padding:26px 22px;} }
      </style>
      <div class="cdc-container">
        <div class="cdc-header">
          <div class="header-left">
            <div class="document-type">CAHIER DES CHARGES</div>
            <div class="document-subtitle">Spécifications Techniques et Fonctionnelles</div>
          </div>
          <div class="header-right">
            <div class="document-number">N° ${this.projectData.numero}</div>
            <div class="cdc-actions">
              <button id="cdc-preview" class="btn-admin preview">� Aperçu</button>
              <button id="cdc-export" class="btn-admin export">📄 Export PDF</button>
            </div>
          </div>
        </div>

        <div class="cdc-main">
          <div class="cdc-editor">
            <!-- Méta-données du projet -->
            <div class="cdc-meta">
              <h2>Informations du projet</h2>
              <div class="meta-row">
                <div class="meta-field">
                  <label>Nom du projet *</label>
                  <input type="text" id="project-name" placeholder="Nom du projet" required>
                </div>
                <div class="meta-field">
                  <label>Numéro CDC</label>
                  <input type="text" id="project-numero" value="${this.projectData.numero}" readonly>
                </div>
              </div>
              <div class="meta-row">
                <div class="meta-field">
                  <label>Client/Entreprise *</label>
                  <input type="text" id="project-client" placeholder="Nom du client ou entreprise" required>
                </div>
                <div class="meta-field">
                  <label>Date</label>
                  <input type="text" id="project-date" value="${this.projectData.date}" readonly>
                </div>
              </div>
            </div>

            <!-- Sections administratives (VERT) -->
            <div class="cdc-sections-group admin-section">
              <div class="section-group-header admin-header">
                <span class="section-icon">🏛️</span>
                <h2>SECTIONS ADMINISTRATIVES</h2>
                <span class="section-badge admin-badge">OBLIGATOIRE</span>
              </div>
              <div id="sections-statiques-container"></div>
            </div>

            <!-- Sections techniques (JAUNE) -->
            <div class="cdc-sections-group tech-section">
              <div class="section-group-header tech-header">
                <span class="section-icon">⚙️</span>
                <h2>SECTIONS TECHNIQUES</h2>
                <button id="add-section" class="btn-admin add-tech">+ Ajouter Spécification</button>
              </div>
              <div id="sections-dynamiques-container"></div>
            </div>

            <!-- Section juridique (GRIS) -->
            <div class="cdc-sections-group legal-section">
              <div class="section-group-header legal-header">
                <span class="section-icon">⚖️</span>
                <h2>SECTION JURIDIQUE</h2>
                <span class="section-badge legal-badge">STANDARD</span>
              </div>
              <div class="legal-placeholder">
                <p>📋 Conditions générales et clauses contractuelles standard</p>
                <small>Cette section sera automatiquement générée lors de l'export final</small>
              </div>
            </div>
          </div>


        </div>
      </div>
    `;
    this.renderSections();
  }

  renderSections() {
    this.renderSectionsStatiques();
    this.renderSectionsDynamiques();
  }

  renderSectionsStatiques() {
    const container = document.getElementById("sections-statiques-container");
    container.innerHTML = this.sectionsStatiques
      .map(
        (section, index) => `
      <div class="section-card section-statique" data-type="statique" data-index="${index}">
        <div class="section-header">
          <div class="section-title">
            <span class="section-number-display">${section.numero}</span>
            <span class="section-name-display">${section.titre}</span>
            <span class="section-static-badge">Obligatoire</span>
          </div>
        </div>
        
        <div class="section-content">
          <div class="text-content-field">
            <label>Contenu de la section</label>
            <textarea class="section-text-content" placeholder="Rédigez le contenu de cette section..." data-section-type="statique" data-section-index="${index}">${
          section.contenu
        }</textarea>
          </div>
        </div>
      </div>
    `
      )
      .join("");
  }

  renderSectionsDynamiques() {
    const container = document.getElementById("sections-dynamiques-container");
    container.innerHTML = this.sectionsDynamiques
      .map(
        (section, index) => `
      <div class="section-card section-dynamique" data-type="dynamique" data-index="${index}">
        <div class="section-header">
          <div class="section-title">
            <input type="text" class="section-number" value="${
              section.numero
            }" placeholder="5" data-section-type="dynamique" data-section-index="${index}" data-field-type="numero">
            <input type="text" class="section-name" value="${
              section.titre
            }" placeholder="Titre de la section" data-section-type="dynamique" data-section-index="${index}" data-field-type="titre">
            <span class="section-dynamic-badge">Personnalisée</span>
          </div>
          <div class="section-actions">
            <button class="btn outline small duplicate-section-btn" data-section-index="${index}">📋</button>
            <button class="btn outline small remove-section-btn" data-section-index="${index}">🗑️</button>
          </div>
        </div>
        
        <div class="section-content">
          <div class="description-field">
            <label>Description</label>
            <textarea class="section-description" placeholder="Description de cette section..." data-section-type="dynamique" data-section-index="${index}">${
          section.description
        }</textarea>
          </div>

          <div class="requirements-table">
            <h4>Exigences et critères</h4>
            <table>
              <thead>
                <tr>
                  <th>Demande</th>
                  <th>Critère d'acceptation</th>
                  <th>Accepté</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                ${section.requirements
                  .map(
                    (req, reqIndex) => `
                  <tr>
                    <td><input type="text" value="${
                      req.demande
                    }" data-field="demande" data-req="${reqIndex}" data-section-type="dynamique" data-section-index="${index}"></td>
                    <td><input type="text" value="${
                      req.critere
                    }" data-field="critere" data-req="${reqIndex}" data-section-type="dynamique" data-section-index="${index}"></td>
                    <td>
                      <select data-field="accepte" data-req="${reqIndex}" data-section-type="dynamique" data-section-index="${index}">
                        <option value="">-</option>
                        <option value="oui" ${
                          req.accepte === "oui" ? "selected" : ""
                        }>Oui</option>
                        <option value="non" ${
                          req.accepte === "non" ? "selected" : ""
                        }>Non</option>
                        <option value="conditionnel" ${
                          req.accepte === "conditionnel" ? "selected" : ""
                        }>Conditionnel</option>
                      </select>
                    </td>
                    <td><button class="btn outline small remove-req-btn" data-section-type="dynamique" data-section-index="${index}" data-req-index="${reqIndex}">✕</button></td>
                  </tr>
                `
                  )
                  .join("")}
              </tbody>
            </table>
            <button class="btn outline small add-req-btn" data-section-type="dynamique" data-section-index="${index}">+ Ajouter une ligne</button>
          </div>

          <div class="section-validation">
            <div class="validation-table">
              <table class="validation-grid">
                <tr>
                  <td class="validation-label">Validation</td>
                  <td class="validation-checkbox">
                    <label>
                      <input type="radio" name="validation-${index}" value="oui" disabled> 
                      Oui
                    </label>
                  </td>
                  <td class="validation-checkbox">
                    <label>
                      <input type="radio" name="validation-${index}" value="non" disabled> 
                      Non
                    </label>
                  </td>
                  <td class="signature-cell">Signature client</td>
                </tr>
                <tr>
                  <td class="comment-label">Commentaire client</td>
                  <td colspan="2" class="comment-input">
                    <textarea placeholder="Retour du client..." readonly></textarea>
                  </td>
                  <td rowspan="2" class="signature-area">
                    <div class="signature-box">
                      <!-- Zone de signature -->
                    </div>
                  </td>
                </tr>
                <tr>
                  <td class="comment-label">Commentaire prestataire</td>
                  <td colspan="2" class="comment-input">
                    <textarea placeholder="Notes techniques..." readonly></textarea>
                  </td>
                </tr>
              </table>
            </div>
          </div>
        </div>
      </div>
    `
      )
      .join("");
  }

  renumberSectionsDynamiques() {
    // Assure une numérotation continue après les sections statiques
    this.sectionsDynamiques.forEach((s, i) => {
      s.numero = (this.sectionsStatiques.length + i + 1).toString();
    });
  }

  addSectionDynamique(titre = "") {
    const autoTitleBase = "Spécification";
    const generatedTitle = titre && titre.trim() ? titre.trim() : `${autoTitleBase} ${this.sectionsDynamiques.length + 1}`;
    console.log("[CDC] Adding dynamic section with title:", generatedTitle);
    const newSection = {
      numero: "", // sera renuméroté
      titre: generatedTitle,
      description: "",
      requirements: [{ demande: "", critere: "", accepte: "" }],
    };
    this.sectionsDynamiques.push(newSection);
    this.renumberSectionsDynamiques();
    this.renderSections();
    this.bindSectionEvents();
    // Mise en évidence + scroll + focus
    const container = document.getElementById("sections-dynamiques-container");
    if (container && container.lastElementChild) {
      const newElem = container.lastElementChild;
      newElem.classList.add("flash-add");
      newElem.scrollIntoView({ behavior: "smooth", block: "start" });
      const focusInput = newElem.querySelector('.section-name');
      if (focusInput) {
        focusInput.focus();
        focusInput.select();
      }
      setTimeout(() => newElem.classList.remove("flash-add"), 2400);
    }
  }

  removeSectionDynamique(index) {
    if (confirm("Supprimer cette section technique ?")) {
      this.sectionsDynamiques.splice(index, 1);
      this.renumberSectionsDynamiques();
      this.renderSections();
      this.bindSectionEvents();
    }
  }

  duplicateSectionDynamique(index) {
    console.log("[CDC] Duplicating dynamic section at index:", index);
    const section = { ...this.sectionsDynamiques[index] };
    section.numero = ""; // renumérotation globale ensuite
    section.titre += " (copie)";
    this.sectionsDynamiques.push(section);
    this.renumberSectionsDynamiques();
    this.renderSections();
    this.bindSectionEvents();
  }

  addRequirement(sectionType, sectionIndex) {
    const sections =
      sectionType === "statique"
        ? this.sectionsStatiques
        : this.sectionsDynamiques;
    sections[sectionIndex].requirements.push({
      demande: "",
      critere: "",
      accepte: "",
    });
    this.renderSections();
    this.bindSectionEvents();
  }

  removeRequirement(sectionType, sectionIndex, reqIndex) {
    const sections =
      sectionType === "statique"
        ? this.sectionsStatiques
        : this.sectionsDynamiques;
    if (sections[sectionIndex].requirements.length > 1) {
      sections[sectionIndex].requirements.splice(reqIndex, 1);
      this.renderSections();
      this.bindSectionEvents();
    }
  }

  bindEvents() {
    console.log("[CDC] Binding main events...");

    // Boutons principaux
    const previewBtn = document.getElementById("cdc-preview");
    const exportBtn = document.getElementById("cdc-export");
    const addSectionBtn = document.getElementById("add-section");

    if (previewBtn) {
      previewBtn.addEventListener("click", () => {
        console.log("[CDC] Preview button clicked");
        this.togglePreview();
      });
    }

    if (exportBtn) {
      exportBtn.addEventListener("click", () => {
        console.log("[CDC] Export button clicked");
        this.exportPDF();
      });
    }

    if (addSectionBtn) {
      addSectionBtn.addEventListener("click", () => {
        console.log("[CDC] Add section button clicked");
        this.addSectionDynamique();
      });
    }

    // Méta-données
    const projectName = document.getElementById("project-name");
    const projectClient = document.getElementById("project-client");

    if (projectName) {
      projectName.addEventListener("input", (e) => {
        this.projectData.nom = e.target.value;
        console.log("[CDC] Project name updated:", e.target.value);
      });
    }

    if (projectClient) {
      projectClient.addEventListener("input", (e) => {
        this.projectData.client = e.target.value;
        console.log("[CDC] Project client updated:", e.target.value);
      });
    }

    this.bindSectionEvents();
  }

  bindSectionEvents() {
    console.log("[CDC] Binding section events...");

    // Événements pour les champs de sections dynamiques
    document.querySelectorAll("input[data-field-type]").forEach((input) => {
      input.addEventListener("input", (e) => this.updateSectionField(e));
    });

    // Événements pour les descriptions
    document.querySelectorAll(".section-description").forEach((textarea) => {
      textarea.addEventListener("input", (e) =>
        this.updateSectionDescription(e)
      );
    });

    // Événements pour le contenu des sections statiques
    document.querySelectorAll(".section-text-content").forEach((textarea) => {
      textarea.addEventListener("input", (e) =>
        this.updateSectionTextContent(e)
      );
    });

    // Événements pour les tableaux d'exigences
    document
      .querySelectorAll("input[data-field], select[data-field]")
      .forEach((input) => {
        input.addEventListener("input", (e) => this.updateRequirementData(e));
        input.addEventListener("change", (e) => this.updateRequirementData(e));
      });

    // Événements pour les boutons d'ajout/suppression d'exigences
    document.querySelectorAll(".add-req-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        const sectionType = e.target.dataset.sectionType;
        const sectionIndex = parseInt(e.target.dataset.sectionIndex);
        this.addRequirement(sectionType, sectionIndex);
      });
    });

    document.querySelectorAll(".remove-req-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        const sectionType = e.target.dataset.sectionType;
        const sectionIndex = parseInt(e.target.dataset.sectionIndex);
        const reqIndex = parseInt(e.target.dataset.reqIndex);
        this.removeRequirement(sectionType, sectionIndex, reqIndex);
      });
    });

    // Événements pour les sections dynamiques
    document.querySelectorAll(".duplicate-section-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        const sectionIndex = parseInt(e.target.dataset.sectionIndex);
        this.duplicateSectionDynamique(sectionIndex);
      });
    });

    document.querySelectorAll(".remove-section-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        const sectionIndex = parseInt(e.target.dataset.sectionIndex);
        this.removeSectionDynamique(sectionIndex);
      });
    });

    // Zone de validation : uniquement pour le client (pas d'event listeners)

    // Événements pour les commentaires
    document
      .querySelectorAll("textarea[data-comment-type]")
      .forEach((textarea) => {
        textarea.addEventListener("input", (e) => this.updateSectionComment(e));
      });
  }

  updateSectionField(e) {
    const sectionType = e.target.dataset.sectionType;
    const sectionIndex = parseInt(e.target.dataset.sectionIndex);
    const fieldType = e.target.dataset.fieldType;

    if (sectionType === "dynamique") {
      this.sectionsDynamiques[sectionIndex][fieldType] = e.target.value;
    }
  }

  updateSectionDescription(e) {
    const sectionType = e.target.dataset.sectionType;
    const sectionIndex = parseInt(e.target.dataset.sectionIndex);

    const sections =
      sectionType === "statique"
        ? this.sectionsStatiques
        : this.sectionsDynamiques;
    sections[sectionIndex].description = e.target.value;
  }

  updateSectionTextContent(e) {
    const sectionType = e.target.dataset.sectionType;
    const sectionIndex = parseInt(e.target.dataset.sectionIndex);

    if (sectionType === "statique") {
      this.sectionsStatiques[sectionIndex].contenu = e.target.value;
    }
  }

  updateRequirementData(e) {
    const sectionType = e.target.dataset.sectionType;
    const sectionIndex = parseInt(e.target.dataset.sectionIndex);
    const reqIndex = parseInt(e.target.dataset.req);
    const field = e.target.dataset.field;

    const sections =
      sectionType === "statique"
        ? this.sectionsStatiques
        : this.sectionsDynamiques;
    sections[sectionIndex].requirements[reqIndex][field] = e.target.value;
  }



  updateSectionComment(e) {
    const sectionType = e.target.dataset.sectionType;
    const sectionIndex = parseInt(e.target.dataset.sectionIndex);
    const commentType = e.target.dataset.commentType;

    const sections =
      sectionType === "statique"
        ? this.sectionsStatiques
        : this.sectionsDynamiques;
    const field =
      commentType === "client" ? "commentaireClient" : "commentaireDevs";
    sections[sectionIndex][field] = e.target.value;
  }

  togglePreview() {
    console.log("[CDC] Opening preview popup...");
    this.openPreviewPopup();
  }

  openPreviewPopup() {
  const previewContent = this.generateCDC_HTML();

    const popup = window.open(
      "",
      "CDC_Preview",
      "width=1000,height=800,scrollbars=yes,resizable=yes"
    );

    if (popup) {
      popup.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="UTF-8">
          <title>Aperçu - Cahier des Charges ${this.projectData.numero}</title>
          <style>${this.getPDFStyles()}</style>
        </head>
        <body>
          <div class="popup-controls" style="position: fixed; top: 10px; right: 10px; z-index: 1000; background: white; padding: 10px; border-radius: 8px; box-shadow: 0 2px 10px rgba(0,0,0,0.2);">
            <button onclick="window.print()" style="margin-right: 10px; padding: 8px 16px; background: #f59e0b; color: white; border: none; border-radius: 4px; cursor: pointer;">🖨️ Imprimer</button>
            <button onclick="window.close()" style="padding: 8px 16px; background: #6b7280; color: white; border: none; border-radius: 4px; cursor: pointer;">✕ Fermer</button>
          </div>
          ${previewContent}
        </body>
        </html>
      `);
      popup.document.close();
    } else {
      alert(
        "Popup bloquée ! Veuillez autoriser les popups pour voir l'aperçu."
      );
    }
  }

  generatePreviewHTML() {
    // Helper: chunk an array
    const chunk = (arr, size) => {
      const out = []; for (let i=0;i<arr.length;i+=size){ out.push(arr.slice(i,i+size)); } return out;
    };

    // Page 1: en-tête + sections statiques
    const staticSectionsHTML = this.sectionsStatiques.map(section => `
      <div class="pdf-section">
        <h3>${section.numero}. ${section.titre}</h3>
        ${section.contenu ? `<div class="section-content-text">${section.contenu.replace(/\n/g,'<br>')}</div>` : '<div class="section-content-text"><em>Contenu à renseigner</em></div>'}
      </div>
    `).join("");

    // Sections dynamiques paginées
    let dynamicPagesHTML = "";
    this.sectionsDynamiques.forEach(section => {
      const requirementChunks = chunk(section.requirements, 5);
      requirementChunks.forEach((reqChunk, idx) => {
        const continuation = requirementChunks.length > 1 ? ` (${idx+1}/${requirementChunks.length})` : "";
        dynamicPagesHTML += `
          <div class="pdf-page pdf-page-dynamic">
            <div class="pdf-section">
              <h3>${section.numero}. ${section.titre}${continuation}</h3>
              ${section.description && idx === 0 ? `<p class="section-desc">${section.description}</p>` : ''}
              ${this.renderRequirementsTablePDF(reqChunk)}
            </div>
          </div>
        `;
      });
    });

    // Structure principale du PDF
    return `
      <div class="pdf-document">
        <div class="pdf-page pdf-page-static">
          <div class="header">
            <img src="${this.getLogoBase64()}" alt="Logo" class="logo" />
            <div class="title">CAHIER DES CHARGES</div>
          </div>
          <div class="cdc-details">
            <div><strong>Projet:</strong> ${this.projectData.nom}</div>
            <div><strong>N°:</strong> ${this.projectData.numero}</div>
            <div><strong>Date:</strong> ${this.projectData.date}</div>
            <div><strong>Client:</strong> ${this.projectData.client}</div>
          </div>
          <div class="info-grid">
            <div class="info-section">
              <h3>Contexte</h3>
              <div>${this.sectionsStatiques[0].contenu}</div>
            </div>
            <div class="info-section">
              <h3>Objectifs</h3>
              <div>${this.sectionsStatiques[1].contenu}</div>
            </div>
            <div class="info-section">
              <h3>Informations Client</h3>
              <div>${this.sectionsStatiques[2].contenu}</div>
            </div>
          </div>
          ${staticSectionsHTML}
          <div class="static-page-footer-note">Les sections techniques suivent à partir de la page suivante.</div>
        </div>
        ${dynamicPagesHTML}
        <div class="pdf-page pdf-page-final">
          <div class="pdf-footer">
            <div class="legal-mentions">
              <h4>Mentions légales</h4>
              <p>Ce cahier des charges est valide jusqu'à la livraison finale du projet et n'a aucune valeur juridique s'il n'est pas signé par le client avec la mention "LU et APPROUVÉ".</p>
              <p>Conformément à l'article 1366 du Code civil, la signature électronique a la même valeur juridique que la signature manuscrite.</p>
            </div>
            <div class="signatures">
              <div class="signature-block">
                <h4>Signature du client</h4>
                <p><em>Avec la mention "LU et APPROUVÉ"</em></p>
                <div class="signature-line"></div>
                <p>Date : ________________</p>
              </div>
              <div class="signature-block">
                <h4>Signature du prestataire</h4>
                <p>Blume Horizon</p>
                <div class="signature-line"></div>
                <p>Date : ________________</p>
              </div>
            </div>
          </div>
        </div>
      </div>`;
  }

  async exportPDF() {
    if (!this.projectData.nom || !this.projectData.client) {
      alert("Veuillez remplir le nom du projet et le client avant d'exporter.");
      return;
    }

    try {
  const content = this.generateCDC_HTML();
      if (window.require) {
        const { ipcRenderer } = require('electron');
        const os = require('os');
        const path = require('path');
        const fs = require('fs');

        // Chemin du bureau
        const desktopPath = path.join(os.homedir(), 'Desktop');
        const baseDir = path.join(desktopPath, 'Cahiers_des_charges');
        const filename = `${this.projectData.numero}_${this.projectData.nom.replace(/[^a-zA-Z0-9]/g, "_")}.pdf`;
        const filePath = path.join(baseDir, filename);

        // Crée le dossier si nécessaire
        if (!fs.existsSync(baseDir)) {
          fs.mkdirSync(baseDir, { recursive: true });
        }

        const result = await ipcRenderer.invoke('save-pdf', {
          path: filePath,
          html: `
            <!DOCTYPE html>
            <html>
            <head>
              <meta charset="UTF-8">
              <style>${this.getPDFStyles()}</style>
            </head>
            <body>
              ${content}
            </body>
            </html>
          `
        });

        if (result.success) {
          alert(`✅ PDF exporté avec succès !\nFichier : ${filename}\nDossier : ${baseDir}`);
        } else {
          alert('Erreur lors de la génération du PDF');
        }
      }
    } catch (error) {
      console.error("Erreur export PDF:", error);
      alert("Erreur lors de l'export PDF : " + error.message);
    }
  }

  getPDFStyles() {
    return `
      * { margin: 0; padding: 0; box-sizing: border-box; }
      body { font-family: Arial, sans-serif; font-size: 15px; line-height: 1.6; color: #333; background: #f6faf7; }
      .pdf-document { max-width: 210mm; margin: 0 auto; padding: 24mm; background: #f6faf7; }
      .pdf-page { page-break-after: always; position: relative; min-height: 257mm; display: flex; flex-direction: column; justify-content: flex-start; background: #fff; box-shadow: 0 0 0 1px #e2e8f0; border-radius: 12px; }
      .pdf-page-final { page-break-after: auto; }
      .pdf-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 36px; border-bottom: 2px solid #007cba; padding-bottom: 24px; }
      .logo-section { display: flex; align-items: center; gap: 22px; }
      .logo { max-width: 120px; max-height: 70px; border-radius: 10px; box-shadow: 0 2px 8px rgba(28,112,71,0.08); }
      .company-info h1 { color: #007cba; font-size: 2.1rem; margin-bottom: 2px; font-weight: 700; letter-spacing: .5px; }
      .company-info p { color: #4d5b60; font-style: italic; font-size: 1.1rem; }
      .document-info { text-align: right; }
      .document-info h2 { color: #174e31; font-size: 1.25rem; margin-bottom: 10px; font-weight: 700; letter-spacing: .4px; }
      .document-info p { color: #4d5b60; font-size: 1.05rem; }
      .pdf-project-info { margin: 32px 0; background: #e3f5eb; padding: 22px 28px; border-radius: 10px; border-left: 6px solid #007cba; }
      .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 32px; margin-top: 10px; }
      .info-grid div { font-size: 1.05rem; color: #174e31; }
      .pdf-section { margin: 36px 0; page-break-inside: avoid; }
      .pdf-section h3 { color: #007cba; font-size: 1.25rem; margin-bottom: 18px; border-left: 6px solid #007cba; padding-left: 16px; font-weight: 700; letter-spacing: .3px; background: linear-gradient(90deg,#e3f5eb 0,#fff 80%); border-bottom: none; }
      .section-desc { margin-bottom: 18px; font-style: italic; color: #4d5b60; font-size: 1.05rem; }
      .requirements-table { width: 100%; border-collapse: collapse; margin: 18px 0 24px; font-size: 1.05rem; }
      .requirements-table th { background: #e3f5eb; padding: 14px 14px; border: none; font-weight: 700; text-transform: uppercase; color: #007cba; letter-spacing: .5px; font-size: 1.05rem; }
      .requirements-table td { padding: 12px 14px; border: none; background: #fff; border-bottom: 1px solid #cfe3d7; }
      .requirements-table tr:nth-child(even) td { background: #f6faf7; }
      .status-oui .status-badge { background: #15803d; color: #fff; border-radius: 8px; padding: 4px 14px; font-size: 1em; font-weight: 700; letter-spacing: .5px; }
      .status-non .status-badge { background: #dc2626; color: #fff; border-radius: 8px; padding: 4px 14px; font-size: 1em; font-weight: 700; letter-spacing: .5px; }
      .status-conditionnel .status-badge { background: #eab308; color: #222; border-radius: 8px; padding: 4px 14px; font-size: 1em; font-weight: 700; letter-spacing: .5px; }
      .requirements-table td.status-oui, .requirements-table td.status-non, .requirements-table td.status-conditionnel { text-align: center; }
      /* Tableau de validation stylé */
      .validation-table-pdf { margin-top: 18px; background: #e3f5eb; border-radius: 10px; padding: 16px 18px 18px; box-shadow: 0 1px 4px rgba(28,112,71,0.07); }
      .validation-grid-pdf { width: 100%; border-collapse: collapse; font-size: 1.05rem; }
      .validation-grid-pdf td { border: none; padding: 12px 14px; vertical-align: top; }
      .validation-label-pdf { font-weight: 700; background: #d9e2e7; width: 18%; text-align: center; border-radius: 8px; }
      .validation-checkbox-pdf { text-align: center; font-weight: 700; letter-spacing: 1px; background: #fff; width: 10%; font-size: 1.05rem; border-radius: 8px; }
      .validation-checkbox-pdf:before { content: "☐ "; color: #007cba; font-size: 1.2em; font-weight: 700; }
      .signature-cell-pdf { text-align: center; font-weight: 700; background: #d9e2e7; width: 30%; border-radius: 8px; }
      .comment-label-pdf { font-weight: 700; background: #e3f5eb; width: 18%; border-radius: 8px; }
      .comment-area-pdf { background: #fff; min-height: 80px; border-radius: 8px; box-shadow: inset 0 0 0 1px #cfe3d7; }
      .comment-area-pdf.large { min-height: 140px; }
      .signature-area-pdf { background: #fff; min-height: 100px; position: relative; border-radius: 8px; box-shadow: inset 0 0 0 1px #cfe3d7; }
      .signature-area-pdf:after { content: "Sign."; position: absolute; top: 4px; right: 6px; font-size: 12px; color: #94a3b8; }
      .validation-grid-pdf tr:first-child td { background: #f6faf7; }
      .validation-grid-pdf tr td:first-child { font-size: 1.05rem; }
      .validation-grid-pdf tr:last-child td { border-bottom: none; }
      .validation-grid-pdf td.comment-area-pdf { padding: 0; }
      .comment-area-pdf { position: relative; }
      .comment-area-pdf:before { content: ""; display: block; height: 100%; background: repeating-linear-gradient( to bottom, transparent 0, transparent 18px, rgba(28,112,71,0.08) 19px ); opacity: .5; }
      /* Pagination et pied de page */
      .page-footer-ref { position: absolute; bottom: 14mm; left: 0; right: 0; text-align: center; font-size: 1.05rem; color: #007cba; font-weight: 600; letter-spacing: .3px; }
      .pdf-page-static .pdf-section:last-of-type { margin-bottom: 24px; }
      .static-page-footer-note { margin-top: auto; font-size: 1.05rem; font-style: italic; color: #555; border-top: 1px dashed #cbd5e1; padding-top: 10px; }
      .pdf-page-dynamic .pdf-section { flex: 1 0 auto; }
      /* Footer légal et signatures */
      .pdf-footer { margin-top: 54px; }
      .legal-mentions { margin-bottom: 32px; padding: 22px; background: #e3f5eb; border-radius: 10px; box-shadow: 0 1px 4px rgba(28,112,71,0.07); }
      .legal-mentions h4 { color: #007cba; margin-bottom: 10px; font-size: 1.15rem; }
      .legal-mentions p { margin-bottom: 10px; font-size: 1.05rem; color: #4d5b60; }
      .signatures { display: flex; justify-content: space-between; gap: 32px; }
      .signature-block { flex: 1; text-align: center; background: #f6faf7; border-radius: 10px; box-shadow: 0 1px 4px rgba(28,112,71,0.07); padding: 22px 14px; }
      .signature-block h4 { margin-bottom: 10px; color: #007cba; font-size: 1.15rem; }
      .signature-line { border-bottom: 2px solid #007cba; height: 54px; margin: 20px 0; }
    `;
  }
}

// Initialisation globale
window.cahierChargesManager = null;
