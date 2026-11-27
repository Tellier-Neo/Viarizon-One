class CahierChargesManager {
  // Utility escapes
  escapeHTML(str){
    if(str === null || str === undefined) return '';
    return String(str).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
  }

  renderValidationBlock(section){
    return `
      <div class="block-validation">
        <div class="val-title">Validation de la section – ${this.escapeHTML(section.titre)}</div>
        <table class="val-table">
          <tr>
            <th>Décision client</th>
            <td class="checks">☐ Conforme &nbsp; ☐ À revoir &nbsp; ☐ Refusée</td>
            <th>Signature client</th>
            <td class="sig"></td>
          </tr>
          <tr>
            <th>Commentaire client</th>
            <td colspan="3" class="comment"></td>
          </tr>
          <tr>
            <th>Note prestataire</th>
            <td colspan="3" class="comment"></td>
          </tr>
        </table>
      </div>`;
  }

  buildPDFDocument(){
    // Chunk requirements per 6 lines for better readability
    const chunk=(arr,size)=>{const o=[];for(let i=0;i<arr.length;i+=size)o.push(arr.slice(i,i+size));return o;};

    const pages=[];
    
    // Generate table of contents
    const tocEntries = [];
    tocEntries.push('Sections Administratives');
    this.sectionsStatiques.forEach(s => tocEntries.push(`• ${s.titre}`));
    tocEntries.push('Sections Techniques');
    this.sectionsDynamiques.forEach(s => tocEntries.push(`• ${s.titre}`));
    tocEntries.push('Signatures et Mentions Légales');
    
    const sommaire = `
      <div class="sommaire-block">
        <h2 class="sommaire-title">Sommaire</h2>
        <div class="sommaire-content">
          ${tocEntries.map(entry => `<div class="sommaire-line">${this.escapeHTML(entry)}</div>`).join('')}
        </div>
      </div>
    `;
    
    // Cover + admin sections
    const adminHTML=this.sectionsStatiques.map(s=>`
      <div class="section-block">
        <h3>${this.escapeHTML(s.titre)}</h3>
        <div class="section-text">${s.contenu?this.escapeHTML(s.contenu).replace(/\n/g,'<br>'):'<em>Contenu à renseigner</em>'}</div>
      </div>`).join('');

    pages.push(`
      <div class="page">
        <header class="page-header">
          <div class="head-left"><div class="brand">Cahier des charges</div></div>
          <div class="doc-ref"><div class="doc-type">CAHIER DES CHARGES</div><div class="doc-num">${this.escapeHTML(this.projectData.numero)}</div></div>
        </header>
        <main class="content">
          <div class="project-meta">
            <div><strong>Projet:</strong> ${this.escapeHTML(this.projectData.nom||'')}</div>
            <div><strong>Client:</strong> ${this.escapeHTML(this.projectData.client||'')}</div>
            <div><strong>Date:</strong> ${this.escapeHTML(this.projectData.date)}</div>
          </div>
          ${sommaire}
          <h2 class="sec-title">Sections Administratives</h2>
          ${adminHTML}
        </main>
      </div>`);

    // Technical sections; each may span multiple pages
    this.sectionsDynamiques.forEach(section=>{
      const reqChunks=chunk(section.requirements,6);
      reqChunks.forEach((rc,idx)=>{
        const reqTable=`<table class="req-table"><thead><tr><th style="width:30%">Demande</th><th style="width:46%">Critère d'acceptation</th><th style="width:12%">Accepté</th><th style="width:12%">Note</th></tr></thead><tbody>${rc.map(r=>`<tr><td>${this.escapeHTML(r.demande)}</td><td>${this.escapeHTML(r.critere)}</td><td>${r.accepte?this.escapeHTML(r.accepte):''}</td><td></td></tr>`).join('')}</tbody></table>`;
        const addValidation = (idx===reqChunks.length-1) ? this.renderValidationBlock(section) : '';
        pages.push(`
        <div class="page">
          <header class="page-header">
            <div class="head-left"><div class="brand-sm">Cahier des charges</div></div>
            <div class="doc-ref small">Section technique</div>
          </header>
          <main class="content">
            <h2 class="sec-title">${this.escapeHTML(section.titre)}${reqChunks.length>1?` <span class="part">(Partie ${idx+1}/${reqChunks.length})</span>`:''}</h2>
            ${section.description && idx===0?`<p class="section-desc">${this.escapeHTML(section.description)}</p>`:''}
            ${reqTable}
            ${addValidation}
          </main>
        </div>`);
      });
    });

    // Final page
    pages.push(`
      <div class="page">
        <header class="page-header">
          <div class="head-left"><div class="brand-sm">Cahier des charges</div></div>
          <div class="doc-ref small">Signatures</div>
        </header>
        <main class="content">
          <h2 class="sec-title">Signatures finales</h2>
          <div class="signatures-wrapper">
            <div class="sig-block">
              <h4>Client</h4>
              <div class="sig-box"></div>
              <p class="sig-note">Date: ____ / ____ / ______</p>
            </div>
            <div class="sig-block">
              <h4>Prestataire</h4>
              <div class="sig-box"></div>
              <p class="sig-note">Date: ____ / ____ / ______</p>
            </div>
          </div>
          <div class="legal">
            <p><strong>Nature du document :</strong> Ce document rassemble les besoins, les objectifs et les critères d'acceptation définis pour le projet.</p>
            <p><strong>Validation :</strong> Les modalités de validation, de modification et de livraison sont à définir entre les parties.</p>
            <p><strong>Objectif :</strong> Décrire les attentes et les spécifications du projet afin de faciliter sa réalisation.</p>
            <p><strong>Confidentialité :</strong> Les règles de confidentialité applicables sont à convenir entre les parties.</p>
            <p><strong>Droits :</strong> Les droits relatifs aux éléments fournis ou réalisés sont à définir dans les documents contractuels concernés.</p>
          </div>
        </main>
      </div>`);

    // Compose final with CSS + pagination script
    const total=pages.length;
    const css=`
      *{box-sizing:border-box;} body{margin:0;font-family:'Segoe UI',Arial,Helvetica,sans-serif;color:#1f2937;background:#f8fafc;line-height:1.6;} .page{width:210mm;min-height:297mm;margin:0 auto 16mm;background:#fff;position:relative;padding:20mm 20mm 24mm;display:flex;flex-direction:column;border:1px solid #e2e8f0;box-shadow:0 6px 16px rgba(0,0,0,.1);border-radius:2px;} .page:last-child{margin-bottom:0;} header.page-header{display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #0f4c81;padding-bottom:12px;margin-bottom:24px;} .logo{height:55px;width:auto;object-fit:contain;} .brand{font-size:22px;font-weight:700;color:#0f4c81;letter-spacing:.3px;} .brand-sm{font-size:18px;font-weight:600;color:#0f4c81;} .doc-ref{text-align:right;font-size:13px;font-weight:600;color:#0f4c81;} .doc-ref.small{font-size:12px;} .doc-type{font-size:14px;letter-spacing:.5px;} .doc-num{font-size:12px;margin-top:6px;padding:6px 10px;border:1px solid #0f4c81;border-radius:6px;display:inline-block;background:#f0f7ff;} main.content{flex:1;display:block;} h2.sec-title{font-size:20px;margin:0 0 18px;color:#0f4c81;letter-spacing:.3px;font-weight:700;border-left:4px solid #0f4c81;padding-left:12px;} h2.sec-title .part{font-size:13px;color:#374151;font-weight:500;} .project-meta{background:linear-gradient(135deg,#eef6fb 0%,#f0f7ff 100%);border:1px solid #c5d9e6;padding:16px 18px;border-radius:10px;font-size:14px;line-height:1.6;margin-bottom:26px;box-shadow:0 2px 4px rgba(15,76,129,.08);} .sommaire-block{background:#f8fafc;border:1px solid #e2e8f0;padding:18px 20px;border-radius:10px;margin-bottom:26px;} .sommaire-title{font-size:18px;color:#0f4c81;margin:0 0 14px;font-weight:700;border-bottom:2px solid #0f4c81;padding-bottom:8px;} .sommaire-content{} .sommaire-line{padding:4px 0;font-size:13px;color:#374151;border-bottom:1px dotted #e2e8f0;} .sommaire-line:last-child{border-bottom:none;} .section-block{margin-bottom:28px;padding:16px 0;} .section-block h3{margin:0 0 10px;font-size:16px;color:#0f4c81;border-left:3px solid #0f4c81;padding-left:10px;font-weight:600;} .section-text{font-size:14px;line-height:1.65;color:#374151;padding-left:13px;} table.req-table{width:100%;border-collapse:collapse;margin:8px 0 18px;font-size:13px;box-shadow:0 2px 4px rgba(0,0,0,.05);border-radius:8px;overflow:hidden;} table.req-table th{background:#0f4c81;color:#fff;padding:12px 10px;text-align:left;font-weight:600;font-size:12px;letter-spacing:.3px;} table.req-table td{border:1px solid #dce5ec;padding:10px;vertical-align:top;} table.req-table tbody tr:nth-child(even) td{background:#f8fafc;} table.req-table tbody tr:hover td{background:#f0f7ff;} .section-desc{font-size:13px;font-style:italic;margin:0 0 14px;color:#4b5563;padding:8px 12px;background:#f8fafc;border-radius:6px;border-left:3px solid #94a3b8;} .block-validation{margin-top:22px;border:2px solid #d8e2ea;border-radius:12px;padding:18px 20px;background:linear-gradient(135deg,#f5f9fc 0%,#eef6fb 100%);box-shadow:0 4px 8px rgba(15,76,129,.1);} .block-validation .val-title{font-size:14px;font-weight:700;color:#0f4c81;margin:0 0 12px;text-transform:uppercase;letter-spacing:.5px;} .val-table{width:100%;border-collapse:collapse;font-size:12px;} .val-table th,.val-table td{border:1px solid #d8e2ea;padding:10px;vertical-align:top;} .val-table th{background:#eef4f8;text-align:left;font-weight:700;color:#0f4c81;} .val-table .checks{white-space:nowrap;font-weight:600;} .sig{height:80px;background:#fff;border-radius:4px;} .comment{height:80px;background:#fff;border-radius:4px;} .signatures-wrapper{display:flex;gap:32px;margin:16px 0 32px;} .sig-block{flex:1;background:linear-gradient(135deg,#f5f9fc 0%,#eef6fb 100%);border:2px solid #d8e2ea;padding:20px;border-radius:12px;text-align:center;box-shadow:0 4px 8px rgba(15,76,129,.1);} .sig-block h4{margin:0 0 12px;color:#0f4c81;font-size:15px;font-weight:700;} .sig-box{height:100px;border:3px dashed #0f4c81;border-radius:10px;background:#fff;} .sig-note{font-size:12px;color:#4b5563;margin:10px 0 0;font-weight:500;} .legal{font-size:12px;line-height:1.7;color:#374151;border-top:3px solid #0f4c81;padding-top:18px;background:#f8fafc;padding:18px;border-radius:8px;} .legal p{margin-bottom:12px;} .legal strong{color:#0f4c81;} @media print{ body{background:#fff;} .page{margin:0;background:#fff;box-shadow:none;border:none;} }
    `;

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>CDC ${this.escapeHTML(this.projectData.numero)}</title><style>${css}</style></head><body>${pages.join('')}</body></html>`;
    return html;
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
      numero: "",
      client: "",
      date: new Date().toLocaleDateString(window.crmPreferences.locale()),
    };
    this.init();
  }

  init() {
    this.renderInterface();
    this.bindEvents();
    window.crmDocumentAssociation.loadClients();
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
        <div class="cdc-header devis-header">
          <div class="cdc-heading">
            <h1>Créateur de cahier des charges</h1>
            <div class="devis-info cdc-info">
              <span><strong>N° Cahier des charges :</strong> ${this.escapeHTML(this.projectData.numero || 'à attribuer')}</span>
              <span><strong>Date :</strong> ${this.escapeHTML(this.projectData.date)}</span>
            </div>
          </div>
          <div class="cdc-header-actions">
            <div class="cdc-actions">
              <button id="cdc-save-draft" class="btn-admin">Enregistrer brouillon CRM</button>
              <button id="cdc-preview" class="btn-admin preview">Aperçu</button>
              <button id="cdc-export" class="btn-admin export">Exporter en PDF</button>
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
                  <input type="text" id="project-numero" value="${this.escapeHTML(this.projectData.numero)}" readonly>
                </div>
              </div>
              <div class="meta-row">
                <div class="meta-field">
                  <label>Client/Entreprise *</label>
                  <input type="text" id="project-client" placeholder="Nom du client ou entreprise" required>
                </div>
                <div class="meta-field">
                  <label>Date</label>
                  <input type="text" id="project-date" value="${this.escapeHTML(this.projectData.date)}" readonly>
                </div>
              </div>
            </div>

            ${window.crmDocumentAssociation.pickerMarkup()}

            <!-- Sections administratives (VERT) -->
            <div class="cdc-sections-group admin-section">
              <div class="section-group-header admin-header">
                <h2>SECTIONS ADMINISTRATIVES</h2>
                <span class="section-badge admin-badge">OBLIGATOIRE</span>
              </div>
              <div id="sections-statiques-container"></div>
            </div>

            <!-- Sections techniques (JAUNE) -->
            <div class="cdc-sections-group tech-section">
              <div class="section-group-header tech-header">
                <h2>SECTIONS TECHNIQUES</h2>
                <button id="add-section" class="btn-admin add-tech">+ Ajouter Spécification</button>
              </div>
              <div id="sections-dynamiques-container"></div>
            </div>

            <!-- Section juridique (GRIS) -->
            <div class="cdc-sections-group legal-section">
              <div class="section-group-header legal-header">
                <h2>SECTION JURIDIQUE</h2>
                <span class="section-badge legal-badge">STANDARD</span>
              </div>
              <div class="legal-placeholder">
                <p>Conditions générales et clauses contractuelles standard</p>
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
            <span class="section-number-display">${this.escapeHTML(section.numero)}</span>
            <span class="section-name-display">${this.escapeHTML(section.titre)}</span>
            <span class="section-static-badge">Obligatoire</span>
          </div>
        </div>
        
        <div class="section-content">
          <div class="text-content-field">
            <label>Contenu de la section</label>
            <textarea class="section-text-content" placeholder="Rédigez le contenu de cette section..." data-section-type="statique" data-section-index="${index}">${
          this.escapeHTML(section.contenu)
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
              this.escapeHTML(section.numero)
            }" placeholder="5" data-section-type="dynamique" data-section-index="${index}" data-field-type="numero">
            <input type="text" class="section-name" value="${
              this.escapeHTML(section.titre)
            }" placeholder="Titre de la section" data-section-type="dynamique" data-section-index="${index}" data-field-type="titre">
            <span class="section-dynamic-badge">Personnalisée</span>
          </div>
          <div class="section-actions">
            <button class="btn outline small duplicate-section-btn" data-section-index="${index}"></button>
            <button class="btn outline small remove-section-btn" data-section-index="${index}"></button>
          </div>
        </div>
        
        <div class="section-content">
          <div class="description-field">
            <label>Description</label>
            <textarea class="section-description" placeholder="Description de cette section..." data-section-type="dynamique" data-section-index="${index}">${
          this.escapeHTML(section.description)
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
                      this.escapeHTML(req.demande)
                    }" data-field="demande" data-req="${reqIndex}" data-section-type="dynamique" data-section-index="${index}"></td>
                    <td><input type="text" value="${
                      this.escapeHTML(req.critere)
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
                    <td><button class="btn outline small remove-req-btn" data-section-type="dynamique" data-section-index="${index}" data-req-index="${reqIndex}">Supprimer</button></td>
                  </tr>
                `
                  )
                  .join("")}
              </tbody>
            </table>
            <button class="btn outline small add-req-btn" data-section-type="dynamique" data-section-index="${index}">Ajouter une ligne</button>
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
    const saveDraftBtn = document.getElementById("cdc-save-draft");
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
    if (saveDraftBtn) saveDraftBtn.addEventListener("click", () => this.saveCrmDraft());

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

  async ensureDocumentNumber() {
    if (this.projectData.numero) return true;
    try {
      this.projectData.numero = await window.crmPreferences.nextDocumentNumber("specification", new Date());
      const numberInput = document.getElementById("project-numero");
      const numberDisplay = document.querySelector(".cdc-info span:first-child");
      if (numberInput) numberInput.value = this.projectData.numero;
      if (numberDisplay) numberDisplay.innerHTML = `<strong>N° Cahier des charges :</strong> ${this.escapeHTML(this.projectData.numero)}`;
      return true;
    } catch (error) {
      alert(error.message || "Impossible de réserver un numéro.");
      return false;
    }
  }

  async saveCrmDraft() {
    const title = `Cahier des charges${this.projectData.nom ? ` · ${this.projectData.nom}` : ''}`;
    const payload = { projectData: this.projectData, administrativeSections: this.sectionsStatiques, technicalSections: this.sectionsDynamiques };
    try {
      const result = await window.crmDocumentAssociation.saveDraft('specification', title, payload);
      alert(`Brouillon enregistré dans le CRM (ID ${result.id}).`);
    } catch (error) { alert(error.message); }
  }

  async openPreviewPopup() {
    if (!(await this.ensureDocumentNumber())) return;
  const previewContent = this.buildPDFDocument();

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
          <title>Aperçu - Cahier des Charges ${this.escapeHTML(this.projectData.numero)}</title>
          <style>
            ${this.getPDFStyles()}
            .popup-controls { position:fixed; top:12px; right:12px; z-index:1000; display:flex; gap:8px; padding:8px; border:1px solid #dce2e9; border-radius:8px; background:#fff; box-shadow:0 4px 14px rgba(20,32,48,.12); }
            .popup-controls button { min-height:34px; padding:7px 12px; border:1px solid #3569a8; border-radius:6px; background:#3569a8; color:#fff; font:600 12px "Segoe UI",Arial,sans-serif; cursor:pointer; }
            .popup-controls button:hover { background:#28598f; border-color:#28598f; }
            .popup-controls .popup-secondary { border-color:#dce2e9; background:#f8fafc; color:#344252; }
            .popup-controls .popup-secondary:hover { background:#eef2f6; border-color:#cbd5e1; }
            @media print { .popup-controls { display:none !important; } }
          </style>
        </head>
        <body>
          <div class="popup-controls">
            <button onclick="window.print()">Imprimer</button>
            <button class="popup-secondary" onclick="window.close()">Fermer</button>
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

    const renderRequirementsTable = requirements => `
      <table class="req-table">
        <thead><tr><th>Demande</th><th>Critère d'acceptation</th><th>Accepté</th><th>Note</th></tr></thead>
        <tbody>${requirements.map(requirement => `
          <tr>
            <td>${this.escapeHTML(requirement.demande)}</td>
            <td>${this.escapeHTML(requirement.critere)}</td>
            <td>${this.escapeHTML(requirement.accepte)}</td>
            <td></td>
          </tr>`).join("")}
        </tbody>
      </table>`;

    // Page 1: en-tête + sections statiques
    const staticSectionsHTML = this.sectionsStatiques.map(section => `
      <div class="pdf-section">
        <h3>${this.escapeHTML(section.numero)}. ${this.escapeHTML(section.titre)}</h3>
        ${section.contenu ? `<div class="section-content-text">${this.escapeHTML(section.contenu).replace(/\n/g,'<br>')}</div>` : '<div class="section-content-text"><em>Contenu à renseigner</em></div>'}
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
              <h3>${this.escapeHTML(section.numero)}. ${this.escapeHTML(section.titre)}${continuation}</h3>
              ${section.description && idx === 0 ? `<p class="section-desc">${this.escapeHTML(section.description)}</p>` : ''}
              ${renderRequirementsTable(reqChunk)}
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
            <div class="title">CAHIER DES CHARGES</div>
          </div>
          <div class="cdc-details">
            <div><strong>Projet:</strong> ${this.escapeHTML(this.projectData.nom)}</div>
            <div><strong>N°:</strong> ${this.escapeHTML(this.projectData.numero)}</div>
            <div><strong>Date:</strong> ${this.escapeHTML(this.projectData.date)}</div>
            <div><strong>Client:</strong> ${this.escapeHTML(this.projectData.client)}</div>
          </div>
          <div class="info-grid">
            <div class="info-section">
              <h3>Contexte</h3>
              <div>${this.escapeHTML(this.sectionsStatiques[0].contenu).replace(/\n/g,'<br>')}</div>
            </div>
            <div class="info-section">
              <h3>Objectifs</h3>
              <div>${this.escapeHTML(this.sectionsStatiques[1].contenu).replace(/\n/g,'<br>')}</div>
            </div>
            <div class="info-section">
              <h3>Informations Client</h3>
              <div>${this.escapeHTML(this.sectionsStatiques[2].contenu).replace(/\n/g,'<br>')}</div>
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
              <p>Les conditions de validation et de signature sont à définir entre les parties.</p>
              <p>Vérifiez les obligations applicables avant d'utiliser ce document.</p>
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
                <p>Prestataire</p>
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

    if (!(await this.ensureDocumentNumber())) return;

    try {
  const content = this.buildPDFDocument();
      const filename = `${this.projectData.numero}_${this.projectData.nom.replace(/[^a-zA-Z0-9]/g, "_")}.pdf`;
      const result = await window.crmBridge.savePdf({
        path: filename,
        crmAssociation: window.crmDocumentAssociation.forExport('CAHIER_DES_CHARGES', this.projectData.numero),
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
        alert(window.crmDocumentAssociation.exportMessage('Cahier des charges', result));
      } else if (!result.cancelled) {
        alert('Erreur lors de la génération du PDF');
      }
    } catch (error) {
      console.error("Erreur export PDF:", error);
      alert("Erreur lors de l'export PDF : " + error.message);
    }
  }

  // getPDFStyles no longer used; kept empty for backward compatibility
  getPDFStyles(){return ''}
}

// Initialisation globale
window.cahierChargesManager = null;
