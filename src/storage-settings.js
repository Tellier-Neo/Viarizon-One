class StorageSettingsModule {
  constructor() {
    this.profile = null;
    this.pipelineStages = [];
    this.preferences = null;
    this.settingsPath = '';
    this.pendingLogoDataUrl = '';
    this.sharedStorageEngine = '';
    this.contractClauses = [];
    this.editingClauseId = '';
    this.catalogItems = [];
    this.render();
  }

  async render() {
    const area = document.getElementById('content-area');
    area.innerHTML = `
      <header class="settings-page-heading">
        <h1>Paramètres</h1>
        <p>Personnalisez l’apparence et les valeurs proposées par défaut dans les documents.</p>
      </header>
      <section class="storage-settings app-preferences-panel settings-panel--preferences" aria-labelledby="app-preferences-heading">
        <div class="settings-panel-heading">
          <div>
            <h2 id="app-preferences-heading">Préférences de l’application</h2>
            <p>Apparence locale ; profil d’entreprise et réglages documentaires partagés dans la base active.</p>
          </div>
          <button type="submit" class="btn" form="app-preferences-form">Enregistrer</button>
        </div>
        <form id="app-preferences-form">
            <section class="preference-category preference-category--appearance" aria-labelledby="preference-appearance-heading">
              <fieldset class="preferences-group appearance-group">
                <legend id="preference-appearance-heading">Affichage</legend>
                <div class="preference-fields">
                  <label for="app-theme">Thème</label>
                  <select id="app-theme">
                    <option value="light">Clair</option>
                    <option value="dark">Sombre</option>
                  </select>
                  <label for="app-density">Densité des panneaux</label>
                  <select id="app-density">
                    <option value="compact">Compacte</option>
                    <option value="comfortable">Confortable</option>
                  </select>
                  <label class="preference-checkbox" for="app-start-fullscreen">
                    <input id="app-start-fullscreen" type="checkbox">
                    Démarrer en plein écran
                  </label>
                </div>
              </fieldset>
            </section>
            <section class="preference-category preference-category--company" aria-labelledby="preference-company-heading">
              <fieldset class="preferences-group">
                <legend id="preference-company-heading">Profil d’entreprise</legend>
                <p class="preferences-description">Auto-remplit les informations de l’émetteur dans les documents.</p>
              <div class="preference-fields preference-grid">
                <label for="company-name">Nom de l’entreprise</label>
                <input id="company-name" maxlength="255" autocomplete="organization">
                <label for="company-legal-form">Forme juridique</label>
                <input id="company-legal-form" maxlength="64" placeholder="SAS, SARL, indépendant…">
                <label for="company-contact">Contact ou représentant</label>
                <input id="company-contact" maxlength="255" autocomplete="name">
                <label for="company-siret">SIRET ou identifiant local</label>
                <input id="company-siret" maxlength="64">
                <label for="company-vat">Numéro de TVA</label>
                <input id="company-vat" maxlength="64">
                <label for="company-address">Adresse</label>
                <textarea id="company-address" maxlength="1000" rows="2" autocomplete="street-address"></textarea>
                <label for="company-email">E-mail</label>
                <input id="company-email" type="email" maxlength="320" autocomplete="email">
                <label for="company-phone">Téléphone</label>
                <input id="company-phone" type="tel" maxlength="64" autocomplete="tel">
                <label for="company-logo-file">Logo des documents</label>
                <div class="logo-preference-control">
                  <input id="company-logo-file" type="file" accept="image/png,image/jpeg,image/webp">
                  <button type="button" class="btn outline" id="company-logo-remove">Retirer</button>
                  <img id="company-logo-preview" alt="Aperçu du logo" hidden>
                </div>
              </div>
              </fieldset>
            </section>
            <section class="preference-category preference-category--defaults" aria-labelledby="preference-defaults-heading">
              <fieldset class="preferences-group">
                <legend id="preference-defaults-heading">Valeurs documentaires</legend>
                <p class="preferences-description">Valeurs de départ partagées, modifiables sur chaque document.</p>
              <div class="preference-fields preference-grid">
                <label for="documents-locale">Format régional</label>
                <select id="documents-locale">
                  <option value="fr-FR">Français · France</option>
                  <option value="en-GB">English · United Kingdom</option>
                  <option value="de-DE">Deutsch · Deutschland</option>
                  <option value="es-ES">Español · España</option>
                  <option value="nl-NL">Nederlands · Nederland</option>
                </select>
                <label for="documents-currency">Devise par défaut</label>
                <select id="documents-currency">
                  <option value="EUR">EUR · Euro</option>
                  <option value="USD">USD · Dollar américain</option>
                  <option value="GBP">GBP · Livre sterling</option>
                  <option value="CHF">CHF · Franc suisse</option>
                  <option value="CAD">CAD · Dollar canadien</option>
                  <option value="AUD">AUD · Dollar australien</option>
                </select>
                <label for="documents-jurisdiction">Juridiction documentaire</label>
                <select id="documents-jurisdiction">
                  <option value="FR">France</option><option value="BE">Belgique</option><option value="DE">Allemagne</option><option value="ES">Espagne</option><option value="NL">Pays-Bas</option><option value="LU">Luxembourg</option><option value="IE">Irlande</option><option value="IT">Italie</option><option value="PT">Portugal</option><option value="AT">Autriche</option>
                </select>
                <label for="documents-timezone">Fuseau horaire</label>
                <input id="documents-timezone" maxlength="80" placeholder="Europe/Paris">
                <label for="documents-fiscal-year">Mois de début de l’exercice</label>
                <select id="documents-fiscal-year">${Array.from({ length: 12 }, (_, index) => `<option value="${index + 1}">${new Intl.DateTimeFormat('fr-FR', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, index, 1)))}</option>`).join('')}</select>
                <label for="documents-tax-rate">Taxe par défaut des brouillons (%)</label>
                <input id="documents-tax-rate" type="number" min="0" max="100" step="0.01">
                <label for="documents-quote-validity">Validité proposée des devis (jours)</label>
                <input id="documents-quote-validity" type="number" min="1" max="365" step="1">
                <label for="documents-payment-terms">Délai de paiement proposé (jours)</label>
                <input id="documents-payment-terms" type="number" min="0" max="365" step="1">
                <p class="preferences-note">Le taux de taxe commence à 0 %. Vérifiez votre situation fiscale et les mentions requises pour chaque document.</p>
              </div>
              </fieldset>
            </section>
            <section class="preference-category preference-category--documents" aria-labelledby="preference-documents-heading">
              <fieldset class="preferences-group document-design-group">
                <legend id="preference-documents-heading">Documents et numérotation</legend>
                <p class="preferences-description">Styles indépendants pour devis, factures et contrats.</p>
              <div class="document-preferences-grid">
                ${this.documentPreferenceMarkup('quote', 'Devis')}
                ${this.documentPreferenceMarkup('invoice', 'Factures')}
                ${this.documentPreferenceMarkup('contract', 'Contrats')}
              </div>
              <div class="document-style-preview" id="document-style-preview" aria-live="polite"></div>
              </fieldset>
            </section>
          <p id="app-preferences-status" class="settings-status" role="status" aria-live="polite"></p>
        </form>
      </section>
      <section class="storage-settings settings-panel--storage">
        <h2>Stockage des données</h2>
        <p>Choisissez où les données CRM sont enregistrées. Les changements de stockage sont refusés tant que le profil actuel contient des données non exportées.</p>
        <p>Les sauvegardes peuvent contenir des coordonnées client et des fichiers PDF. Conservez-les dans un emplacement protégé.</p>
        <form id="storage-settings-form">
          <label for="storage-engine">Type de stockage</label>
          <select id="storage-engine" name="engine">
            <option value="json">Fichier local JSON — un poste</option>
            <option value="sqlite">Base SQLite — un poste</option>
            <option value="mysql">MySQL / MariaDB</option>
          </select>
          <div id="mysql-settings" hidden>
            <label for="storage-host">Hôte</label>
            <input id="storage-host" name="host" autocomplete="off">
            <label for="storage-port">Port</label>
            <input id="storage-port" name="port" type="number" min="1" max="65535" value="3306">
            <label for="storage-database">Base de données</label>
            <input id="storage-database" name="database" autocomplete="off">
            <label for="storage-user">Utilisateur</label>
            <input id="storage-user" name="user" autocomplete="username">
            <label for="storage-password">Mot de passe de la base</label>
            <input id="storage-password" name="password" type="password" autocomplete="new-password">
            <p id="storage-password-note">Le mot de passe n’est jamais affiché et est protégé par le stockage sécurisé de Windows.</p>
            <label class="storage-checkbox"><input id="storage-ssl" name="ssl" type="checkbox" checked> Utiliser TLS pour les connexions distantes</label>
          </div>
          <p id="storage-location"></p>
          <div class="storage-actions">
            <button type="button" class="btn outline" id="storage-test">Tester la connexion</button>
            <button type="submit" class="btn" id="storage-save">Enregistrer le stockage</button>
            <button type="button" class="btn outline" id="storage-transfer">Changer de stockage avec transfert</button>
            <button type="button" class="btn outline" id="storage-export">Exporter une sauvegarde</button>
            <button type="button" class="btn outline" id="storage-restore">Restaurer une sauvegarde</button>
          </div>
        </form>
        <p id="storage-status" role="status" aria-live="polite"></p>
      </section>
      <section class="storage-settings settings-panel--pipeline" aria-labelledby="pipeline-heading">
        <h2 id="pipeline-heading">Pipeline commercial</h2>
        <p>Configurez les étapes utilisées pour suivre les prospects. Une étape gagnée et une étape perdue doivent rester actives.</p>
        <div id="pipeline-stages"></div>
        <div class="storage-actions">
          <button type="button" class="btn outline" id="pipeline-add">Ajouter une étape</button>
          <button type="button" class="btn" id="pipeline-save">Enregistrer le pipeline</button>
        </div>
        <p id="pipeline-status" role="status" aria-live="polite"></p>
      </section>
      <section class="storage-settings settings-panel--drafts" aria-labelledby="numbering-heading">
        <h2 id="numbering-heading">Préfixes des brouillons CRM</h2>
        <p>Ces préfixes servent aux brouillons émis depuis les fiches client. Les formats des créateurs Devis, Facture et Contrat se règlent plus haut.</p>
        <label for="draft-number-prefix-quote">Préfixe des devis</label>
        <input id="draft-number-prefix-quote" maxlength="20" autocomplete="off">
        <label for="draft-number-prefix-invoice">Préfixe des factures</label>
        <input id="draft-number-prefix-invoice" maxlength="20" autocomplete="off">
        <label for="draft-number-prefix-contract">Préfixe des contrats</label>
        <input id="draft-number-prefix-contract" maxlength="20" autocomplete="off">
        <label for="draft-number-prefix-specification">Préfixe des cahiers des charges</label>
        <input id="draft-number-prefix-specification" maxlength="20" autocomplete="off">
        <label for="draft-number-prefix-credit_note">Préfixe des avoirs</label>
        <input id="draft-number-prefix-credit_note" maxlength="20" autocomplete="off">
        <div class="storage-actions">
          <button type="button" class="btn" id="numbering-save">Enregistrer la numérotation</button>
        </div>
        <p id="numbering-status" role="status" aria-live="polite"></p>
      </section>
      <section class="storage-settings settings-panel--library" aria-labelledby="clause-library-heading">
        <div class="settings-panel-heading">
          <div>
            <h2 id="clause-library-heading">Bibliothèque partagée</h2>
            <p>Clauses de contrat communes aux utilisateurs du stockage actif. Les catégories sont libres.</p>
          </div>
        </div>
        <div class="clause-library-toolbar">
          <label for="clause-library-filter">Catégorie affichée</label>
          <select id="clause-library-filter"><option value="">Toutes les catégories</option></select>
          <label for="clause-library-search">Recherche</label>
          <input id="clause-library-search" type="search" placeholder="Nom, catégorie ou texte">
          <div class="clause-library-import">
            <label for="clause-library-import-file">Importer des clauses JSON</label>
            <input id="clause-library-import-file" type="file" accept="application/json,.json">
            <input id="clause-import-category" type="text" maxlength="120" placeholder="Catégorie pour les clauses sans catégorie">
            <button type="button" class="btn outline" id="clause-library-import">Importer et ajouter</button>
          </div>
        </div>
        <form id="contract-clause-form" class="clause-editor">
          <h3 id="clause-editor-heading">Ajouter une clause</h3>
          <input id="contract-clause-id" type="hidden">
          <div class="clause-editor-grid">
            <label for="contract-clause-name">Titre<input id="contract-clause-name" maxlength="255" required></label>
            <label for="contract-clause-category">Catégorie libre<input id="contract-clause-category" maxlength="120" list="contract-clause-categories" required><datalist id="contract-clause-categories"></datalist></label>
            <label for="contract-clause-nature">Nature<select id="contract-clause-nature"><option value="clause">Clause</option><option value="anti-clause">Anti-clause</option></select></label>
            <label for="contract-clause-audience">Application<select id="contract-clause-audience"><option value="Commun">Commun</option><option value="B2B">B2B</option><option value="B2C">B2C</option></select></label>
            <label class="clause-editor-text" for="contract-clause-text">Texte<textarea id="contract-clause-text" rows="4" maxlength="16000" required></textarea></label>
          </div>
          <div class="storage-actions">
            <button type="submit" class="btn" id="contract-clause-save">Ajouter à la bibliothèque</button>
            <button type="button" class="btn outline" id="contract-clause-cancel" hidden>Annuler la modification</button>
          </div>
          <p id="contract-clause-status" class="settings-status" role="status" aria-live="polite"></p>
        </form>
        <div class="clause-library-table-wrap">
          <table class="clause-library-table">
            <thead><tr><th>Catégorie</th><th>Clause</th><th>Nature</th><th>Application</th><th>Actions</th></tr></thead>
            <tbody id="contract-clause-library-body"></tbody>
          </table>
          <p id="contract-clause-empty" class="empty" hidden>Aucune clause ne correspond à ce filtre.</p>
        </div>
      </section>
      <section class="storage-settings" aria-labelledby="catalog-heading">
        <div class="settings-panel-heading"><div><h2 id="catalog-heading">Catalogue partagé</h2><p>Produits et prestations réutilisables dans les devis et factures de ce stockage.</p></div></div>
        <form id="catalog-item-form" class="clause-editor">
          <div class="clause-editor-grid">
            <label>Nom<input id="catalog-name" maxlength="255" required></label>
            <label>Catégorie libre<input id="catalog-category" maxlength="120" list="catalog-categories" value="Général"><datalist id="catalog-categories"></datalist></label>
            <label>Description<input id="catalog-description" maxlength="2000"></label>
            <label>Unité<input id="catalog-unit" maxlength="32" value="unité"></label>
            <label>Prix HT (${window.escapeHtml(window.crmPreferences.currency())})<input id="catalog-price" type="number" min="0" step="0.01" required></label>
            <label>Taxe (%)<input id="catalog-tax" type="number" min="0" max="100" step="0.01" value="0" required></label>
          </div>
          <div class="storage-actions"><button type="submit" class="btn">Ajouter au catalogue</button><button type="button" class="btn outline" id="catalog-export">Exporter JSON</button><label class="btn outline" for="catalog-import-file">Importer JSON</label><input id="catalog-import-file" type="file" accept="application/json,.json" hidden></div>
          <p id="catalog-status" role="status" aria-live="polite"></p>
        </form>
        <div class="clause-library-table-wrap"><table class="clause-library-table"><thead><tr><th>Catégorie</th><th>Produit ou prestation</th><th>Unité</th><th>Prix HT</th><th>Taxe</th><th>Actions</th></tr></thead><tbody id="catalog-items-body"></tbody></table><p id="catalog-empty" class="empty" hidden>Le catalogue est vide.</p></div>
      </section>
    `;

    const form = document.getElementById('storage-settings-form');
    form.addEventListener('submit', event => {
      event.preventDefault();
      this.save();
    });
    document.getElementById('storage-engine').addEventListener('change', () => this.updateVisibility());
    document.getElementById('storage-test').addEventListener('click', () => this.test());
    document.getElementById('storage-transfer').addEventListener('click', () => this.transfer());
    document.getElementById('storage-export').addEventListener('click', () => this.exportBackup());
    document.getElementById('storage-restore').addEventListener('click', () => this.restoreBackup());
    document.getElementById('pipeline-add').addEventListener('click', () => this.addPipelineStage());
    document.getElementById('pipeline-save').addEventListener('click', () => this.savePipelineStages());
    document.getElementById('numbering-save').addEventListener('click', () => this.saveDocumentNumbering());
    document.getElementById('contract-clause-form').addEventListener('submit', event => {
      event.preventDefault();
      this.saveContractClause();
    });
    document.getElementById('contract-clause-cancel').addEventListener('click', () => this.resetContractClauseForm());
    document.getElementById('clause-library-import').addEventListener('click', () => this.importContractClauses());
    document.getElementById('clause-library-filter').addEventListener('change', () => this.renderContractClauseLibrary());
    document.getElementById('clause-library-search').addEventListener('input', () => this.renderContractClauseLibrary());
    document.getElementById('contract-clause-library-body').addEventListener('click', event => {
      const button = event.target.closest('[data-clause-action]');
      if (!button) return;
      if (button.dataset.clauseAction === 'edit') this.editContractClause(button.dataset.clauseId);
      if (button.dataset.clauseAction === 'delete') this.deleteContractClause(button.dataset.clauseId);
    });
    document.getElementById('catalog-item-form').addEventListener('submit', event => { event.preventDefault(); this.saveCatalogItem(); });
    document.getElementById('catalog-items-body').addEventListener('click', event => {
      const button = event.target.closest('[data-catalog-delete]');
      if (button) this.deleteCatalogItem(button.dataset.catalogDelete);
    });
    document.getElementById('catalog-export').addEventListener('click', () => this.exportCatalog());
    document.getElementById('catalog-import-file').addEventListener('change', event => this.importCatalog(event.target.files[0]));
    document.getElementById('app-preferences-form').addEventListener('submit', event => {
      event.preventDefault();
      this.saveApplicationPreferences();
    });
    document.getElementById('company-logo-file').addEventListener('change', event => this.readCompanyLogo(event.target.files[0]));
    document.getElementById('company-logo-remove').addEventListener('click', () => this.setLogoPreview(''));
    document.querySelectorAll('[data-document-style], [data-number-mode], [data-number-prefix-enabled]').forEach(field => {
      field.addEventListener('change', () => this.updateDocumentStylePreview());
    });
    document.getElementById('documents-fiscal-year').addEventListener('change', () => this.updateDocumentStylePreview());
    document.querySelectorAll('[data-number-prefix]').forEach(field => {
      field.addEventListener('input', () => this.updateDocumentStylePreview());
    });
    await this.loadApplicationPreferences();
    await this.load();
    await this.loadPipelineStages();
    await this.loadDocumentNumbering();
    await this.loadContractClauseLibrary();
    await this.loadCatalog();
  }

  async loadContractClauseLibrary() {
    const status = document.getElementById('contract-clause-status');
    if (!status) return;
    status.textContent = 'Chargement de la bibliothèque partagée…';
    try {
      const response = await this.apiFetch('/api/contract-clauses');
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Impossible de charger les clauses.');
      this.contractClauses = Array.isArray(result.clauses) ? result.clauses : [];
      this.renderContractClauseLibrary();
      status.textContent = `${this.contractClauses.length} clause(s) partagée(s) dans le stockage actif.`;
    } catch (error) {
      status.textContent = `Bibliothèque partagée indisponible : ${error.message}`;
    }
  }

  async loadCatalog() {
    try {
      const response = await this.apiFetch('/api/catalog-items');
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Catalogue indisponible.');
      this.catalogItems = Array.isArray(result.items) ? result.items : [];
      this.renderCatalog();
    } catch (error) {
      document.getElementById('catalog-status').textContent = error.message;
    }
  }

  renderCatalog() {
    const body = document.getElementById('catalog-items-body');
    if (!body) return;
    const categories = [...new Set(this.catalogItems.map(item => item.category).filter(Boolean))];
    document.getElementById('catalog-categories').replaceChildren(...categories.map(category => new Option(category, category)));
    body.innerHTML = this.catalogItems.map(item => `
      <tr><td>${window.escapeHtml(item.category)}</td><td><strong>${window.escapeHtml(item.name)}</strong><small>${window.escapeHtml(item.description)}</small></td>
      <td>${window.escapeHtml(item.unit)}</td><td>${window.escapeHtml(window.crmPreferences.formatCurrency(item.priceMinor / 100))}</td>
      <td>${window.escapeHtml(item.taxPercent)}%</td><td><button type="button" class="btn outline" data-catalog-delete="${window.escapeHtml(item.id)}">Supprimer</button></td></tr>`).join('');
    document.getElementById('catalog-empty').hidden = this.catalogItems.length > 0;
  }

  async saveCatalogItem(itemOverride) {
    const status = document.getElementById('catalog-status');
    const item = itemOverride || {
      name: document.getElementById('catalog-name').value.trim(),
      category: document.getElementById('catalog-category').value.trim(),
      description: document.getElementById('catalog-description').value.trim(),
      unit: document.getElementById('catalog-unit').value.trim() || 'unité',
      priceMinor: Math.round(Number(document.getElementById('catalog-price').value) * 100),
      taxPercent: Number(document.getElementById('catalog-tax').value)
    };
    try {
      const response = await this.apiFetch('/api/catalog-items', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(item) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Impossible d’enregistrer cet élément.');
      this.catalogItems = result.items;
      this.renderCatalog();
      if (!itemOverride) document.getElementById('catalog-item-form').reset();
      status.textContent = 'Élément partagé enregistré.';
    } catch (error) {
      status.textContent = error.message;
      if (itemOverride) throw error;
    }
  }

  async deleteCatalogItem(id) {
    try {
      const response = await this.apiFetch(`/api/catalog-items/${encodeURIComponent(id)}`, { method: 'DELETE' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Suppression impossible.');
      this.catalogItems = this.catalogItems.filter(item => item.id !== id);
      this.renderCatalog();
      document.getElementById('catalog-status').textContent = 'Élément retiré du catalogue partagé.';
    } catch (error) { document.getElementById('catalog-status').textContent = error.message; }
  }

  exportCatalog() {
    const blob = new Blob([JSON.stringify({ items: this.catalogItems }, null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'viarizon-catalogue.json';
    link.click();
    URL.revokeObjectURL(link.href);
  }

  async importCatalog(file) {
    if (!file) return;
    const status = document.getElementById('catalog-status');
    try {
      const content = JSON.parse(await file.text());
      const items = Array.isArray(content) ? content : content.items;
      if (!Array.isArray(items)) throw new Error('Le JSON doit contenir un tableau « items ».');
      for (const item of items) {
        if (!item || typeof item !== 'object') throw new Error('Un élément du catalogue est invalide.');
        const priceMinor = Number.isSafeInteger(item.priceMinor) ? item.priceMinor : Math.round(Number(item.price) * 100);
        await this.saveCatalogItem({ ...item, id: undefined, priceMinor });
      }
      status.textContent = `${items.length} élément(s) importé(s).`;
    } catch (error) { status.textContent = `Import impossible : ${error.message}`; }
  }

  renderContractClauseLibrary() {
    const tbody = document.getElementById('contract-clause-library-body');
    const filter = document.getElementById('clause-library-filter');
    const datalist = document.getElementById('contract-clause-categories');
    if (!tbody || !filter || !datalist) return;

    const selectedCategory = filter.value;
    const categories = [...new Set(this.contractClauses.map(clause => clause.category).filter(Boolean))]
      .sort((left, right) => left.localeCompare(right, 'fr'));
    filter.replaceChildren(new Option('Toutes les catégories', ''), ...categories.map(category => new Option(category, category)));
    if (categories.includes(selectedCategory)) filter.value = selectedCategory;
    datalist.replaceChildren(...categories.map(category => new Option(category, category)));

    const query = document.getElementById('clause-library-search').value.trim().toLocaleLowerCase('fr');
    const visible = this.contractClauses.filter(clause => {
      if (filter.value && clause.category !== filter.value) return false;
      if (!query) return true;
      return [clause.nom, clause.category, clause.texte].some(value => String(value || '').toLocaleLowerCase('fr').includes(query));
    });
    tbody.innerHTML = visible.map(clause => `
      <tr>
        <td>${window.escapeHtml(clause.category)}</td>
        <td><strong>${window.escapeHtml(clause.nom)}</strong><small>${window.escapeHtml(clause.texte)}</small></td>
        <td>${clause.nature === 'anti-clause' ? 'Anti-clause' : 'Clause'}</td>
        <td>${window.escapeHtml(clause.clientType || 'Commun')}</td>
        <td class="clause-library-actions">
          <button type="button" class="btn outline" data-clause-action="edit" data-clause-id="${window.escapeHtml(clause.id)}">Modifier</button>
          <button type="button" class="btn outline" data-clause-action="delete" data-clause-id="${window.escapeHtml(clause.id)}">Supprimer</button>
        </td>
      </tr>`).join('');
    document.getElementById('contract-clause-empty').hidden = visible.length > 0;
  }

  async saveContractClause() {
    const status = document.getElementById('contract-clause-status');
    const clause = {
      id: this.editingClauseId || `clause-${window.crypto.randomUUID()}`,
      nom: document.getElementById('contract-clause-name').value.trim(),
      category: document.getElementById('contract-clause-category').value.trim(),
      nature: document.getElementById('contract-clause-nature').value,
      clientType: document.getElementById('contract-clause-audience').value,
      texte: document.getElementById('contract-clause-text').value.trim()
    };
    status.textContent = 'Enregistrement de la clause…';
    try {
      const response = await this.apiFetch('/api/contract-clauses', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clauses: [clause] })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Impossible d’enregistrer la clause.');
      this.contractClauses = result.clauses;
      this.resetContractClauseForm();
      this.renderContractClauseLibrary();
      status.textContent = 'Clause enregistrée et partagée dans la base active.';
    } catch (error) {
      status.textContent = error.message;
    }
  }

  editContractClause(id) {
    const clause = this.contractClauses.find(item => item.id === id);
    if (!clause) return;
    this.editingClauseId = clause.id;
    document.getElementById('contract-clause-name').value = clause.nom;
    document.getElementById('contract-clause-category').value = clause.category;
    document.getElementById('contract-clause-nature').value = clause.nature || 'clause';
    document.getElementById('contract-clause-audience').value = clause.clientType || 'Commun';
    document.getElementById('contract-clause-text').value = clause.texte;
    document.getElementById('clause-editor-heading').textContent = 'Modifier la clause';
    document.getElementById('contract-clause-save').textContent = 'Enregistrer les modifications';
    document.getElementById('contract-clause-cancel').hidden = false;
    document.getElementById('contract-clause-name').focus();
  }

  resetContractClauseForm() {
    this.editingClauseId = '';
    document.getElementById('contract-clause-form').reset();
    document.getElementById('clause-editor-heading').textContent = 'Ajouter une clause';
    document.getElementById('contract-clause-save').textContent = 'Ajouter à la bibliothèque';
    document.getElementById('contract-clause-cancel').hidden = true;
  }

  async deleteContractClause(id) {
    if (!confirm('Supprimer cette clause de la bibliothèque partagée ?')) return;
    const status = document.getElementById('contract-clause-status');
    status.textContent = 'Suppression de la clause…';
    try {
      const response = await this.apiFetch(`/api/contract-clauses/${encodeURIComponent(id)}`, { method: 'DELETE' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Impossible de supprimer la clause.');
      this.contractClauses = result.clauses;
      this.renderContractClauseLibrary();
      status.textContent = 'Clause supprimée de la bibliothèque partagée.';
    } catch (error) {
      status.textContent = error.message;
    }
  }

  async importContractClauses() {
    const input = document.getElementById('clause-library-import-file');
    const file = input.files[0];
    const status = document.getElementById('contract-clause-status');
    if (!file) {
      status.textContent = 'Choisissez un fichier JSON à importer.';
      return;
    }
    try {
      const parsed = JSON.parse(await file.text());
      const source = Array.isArray(parsed) ? parsed : parsed?.clauses;
      if (!Array.isArray(source) || !source.length) throw new Error('Le JSON doit contenir une liste de clauses.');
      const existingIds = new Set(this.contractClauses.map(clause => clause.id));
      const categoryFallback = document.getElementById('clause-import-category').value.trim() || 'Import';
      const imported = source.map((item, index) => {
        if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error(`Clause ${index + 1} invalide.`);
        const nom = String(item.nom ?? item.name ?? '').trim();
        const texte = String(item.texte ?? item.text ?? '').trim();
        if (!nom || !texte) throw new Error(`Le titre et le texte de la clause ${index + 1} sont obligatoires.`);
        let id = String(item.id || '').trim().replace(/[^A-Za-z0-9._:-]/g, '-');
        if (!id || existingIds.has(id)) id = `import-${window.crypto.randomUUID()}`;
        existingIds.add(id);
        const audience = item.clientType ?? item.audience;
        const upperName = nom.toLocaleUpperCase('fr');
        return {
          id, nom, texte,
          category: String(item.category ?? item.categorie ?? categoryFallback).trim() || categoryFallback,
          nature: ['anti-clause', 'anti_clause', 'anti'].includes(String(item.nature ?? item.type ?? '').toLowerCase()) ? 'anti-clause' : 'clause',
          clientType: ['Commun', 'B2B', 'B2C'].includes(audience)
            ? audience
            : upperName.includes('(B2B)') ? 'B2B' : upperName.includes('(B2C)') ? 'B2C' : 'Commun'
        };
      });
      status.textContent = `Import de ${imported.length} clause(s)…`;
      const response = await this.apiFetch('/api/contract-clauses', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clauses: imported })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Impossible d’importer les clauses.');
      this.contractClauses = result.clauses;
      input.value = '';
      this.renderContractClauseLibrary();
      status.textContent = `${imported.length} clause(s) ajoutée(s) à la bibliothèque partagée.`;
    } catch (error) {
      status.textContent = `Import impossible : ${error.message}`;
    }
  }

  documentPreferenceMarkup(type, label) {
    const styles = [
      ['professional', 'Professionnel bleu'], ['classic', 'Classique'],
      ['modern', 'Moderne pétrole'], ['minimal', 'Minimaliste']
    ];
    const modes = [
      ['manual', 'Manuelle'], ['sequential', 'Séquentielle'], ['yearly', 'Année civile + séquence'], ['fiscal', 'Exercice + séquence'],
      ['monthly', 'Année/mois + séquence'], ['daily', 'Date + séquence'], ['random', 'Aléatoire']
    ];
    return `
      <fieldset class="document-preference-card" data-document-type="${type}">
        <legend>${label}</legend>
        <label for="document-style-${type}">Style graphique</label>
        <select id="document-style-${type}" data-document-style="${type}">
          ${styles.map(([value, text]) => `<option value="${value}">${text}</option>`).join('')}
        </select>
        <label for="number-prefix-enabled-${type}">Préfixe</label>
        <select id="number-prefix-enabled-${type}" data-number-prefix-enabled="${type}">
          <option value="yes">Oui</option><option value="no">Non</option>
        </select>
        <label for="number-prefix-${type}">Préfixe</label>
        <input id="number-prefix-${type}" data-number-prefix="${type}" maxlength="16" autocomplete="off">
        <label for="number-mode-${type}">Numérotation</label>
        <select id="number-mode-${type}" data-number-mode="${type}">
          ${modes.map(([value, text]) => `<option value="${value}">${text}</option>`).join('')}
        </select>
        <p class="numbering-hint">${type === 'quote' ? 'Devis' : label}: <span data-number-example="${type}"></span></p>
      </fieldset>`;
  }

  setLogoPreview(dataUrl) {
    this.pendingLogoDataUrl = dataUrl || '';
    const fileInput = document.getElementById('company-logo-file');
    if (!this.pendingLogoDataUrl && fileInput) fileInput.value = '';
    const preview = document.getElementById('company-logo-preview');
    if (preview) {
      preview.hidden = !this.pendingLogoDataUrl;
      preview.src = this.pendingLogoDataUrl;
    }
    if (document.getElementById('document-style-preview')) this.updateDocumentStylePreview();
  }

  readCompanyLogo(file) {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 1_400_000) {
      document.getElementById('app-preferences-status').textContent = 'Choisissez un logo PNG, JPEG ou WebP de 1,4 Mo maximum.';
      document.getElementById('company-logo-file').value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => this.setLogoPreview(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => {
      document.getElementById('app-preferences-status').textContent = 'Impossible de lire le fichier du logo.';
    };
    reader.readAsDataURL(file);
  }

  updateDocumentStylePreview() {
    const preview = document.getElementById('document-style-preview');
    if (!preview) return;
    const logo = this.pendingLogoDataUrl
      ? `<img class="mock-logo" src="${window.escapeHtml(this.pendingLogoDataUrl)}" alt="">`
      : '<span class="mock-logo-placeholder">V</span>';
    preview.innerHTML = ['quote', 'invoice', 'contract'].map(type => `<article class="document-mockup" data-document-style="${document.getElementById(`document-style-${type}`).value}">
      <header>${logo}<div><small>VIARIZON STUDIO · ${this.documentTypeLabel(type)}</small><h3>${this.documentTypeLabel(type)} DÉMO-2026</h3></div></header>
      <div class="mockup-parties"><section><small>ÉMETTEUR</small><strong>Viarizon Studio</strong><span>12 rue des Ateliers, Paris</span><span>contact@viarizon.example</span></section><section><small>CLIENT</small><strong>Atelier Lorem Ipsum</strong><span>48 avenue du Texte, Lyon</span><span>bonjour@lorem.example</span></section></div>
      <p class="mockup-description">Accompagnement et conception d’une solution numérique adaptée à vos besoins.</p>
      <table><thead><tr><th>Prestation</th><th>Description</th><th>Montant HT</th></tr></thead><tbody><tr><td>Atelier de cadrage</td><td>Lorem ipsum dolor sit amet, consectetur adipiscing elit.</td><td>1 250,00 €</td></tr><tr><td>Conception</td><td>Sed do eiusmod tempor incididunt ut labore.</td><td>2 400,00 €</td></tr></tbody></table>
      <footer><span>Valable 30 jours · Paiement à 30 jours</span><strong>Total HT&nbsp; 3 650,00 €</strong></footer>
    </article>`).join('');
    for (const docType of ['quote', 'invoice', 'contract']) {
      const prefs = this.readNumberPreference(docType);
      const prefixField = document.getElementById(`number-prefix-${docType}`);
      prefixField.disabled = !prefs.prefixEnabled;
      const example = document.querySelector(`[data-number-example="${docType}"]`);
      if (example) example.textContent = this.makeNumberExample(docType, prefs);
    }
  }

  documentTypeLabel(type) { return ({ quote: 'DEVIS', invoice: 'FACTURE', contract: 'CONTRAT' })[type] || type.toUpperCase(); }

  readNumberPreference(type) {
    return {
      prefixEnabled: document.getElementById(`number-prefix-enabled-${type}`).value === 'yes',
      prefix: document.getElementById(`number-prefix-${type}`).value.trim().toUpperCase(),
      mode: document.getElementById(`number-mode-${type}`).value
    };
  }

  makeNumberExample(type, config) {
    const prefix = config.prefixEnabled && config.prefix ? `${config.prefix}-` : '';
    const date = new Date();
    const sequence = '000042';
    switch (config.mode) {
      case 'manual': return 'Saisie au moment de la création';
      case 'sequential': return `${prefix}${sequence}`;
      case 'fiscal': {
        const startMonth = Number(document.getElementById('documents-fiscal-year')?.value || 1);
        const fiscalYear = date.getMonth() + 1 >= startMonth ? date.getFullYear() : date.getFullYear() - 1;
        return `${prefix}FY${fiscalYear}-${sequence}`;
      }
      case 'monthly': return `${prefix}${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}-${sequence}`;
      case 'daily': return `${prefix}${date.toISOString().slice(0, 10).replace(/-/g, '')}-${sequence}`;
      case 'random': return `${prefix}${Math.random().toString(10).slice(2, 10)}`;
      default: return `${prefix}${date.getFullYear()}-${sequence}`;
    }
  }

  async loadApplicationPreferences() {
    const status = document.getElementById('app-preferences-status');
    try {
      const result = await window.crmBridge.getAppPreferences();
      this.preferences = result.preferences;
      this.settingsPath = result.settingsPath || '';
      this.sharedStorageEngine = result.sharedStorageEngine || '';
      const { appearance, company, documents } = this.preferences;
      document.getElementById('app-theme').value = appearance.theme;
      document.getElementById('app-density').value = appearance.density;
      document.getElementById('app-start-fullscreen').checked = appearance.startFullscreen;
      document.getElementById('company-name').value = company.name;
      document.getElementById('company-legal-form').value = company.legalForm;
      document.getElementById('company-contact').value = company.contactName;
      document.getElementById('company-siret').value = company.siret;
      document.getElementById('company-vat').value = company.vatNumber;
      document.getElementById('company-address').value = company.address;
      document.getElementById('company-email').value = company.email;
      document.getElementById('company-phone').value = company.phone;
      this.setLogoPreview(company.logoDataUrl || '');
      document.getElementById('documents-locale').value = documents.locale;
      document.getElementById('documents-currency').value = documents.currency;
      document.getElementById('documents-jurisdiction').value = documents.jurisdiction || 'FR';
      document.getElementById('documents-timezone').value = documents.timezone || 'Europe/Paris';
      document.getElementById('documents-fiscal-year').value = documents.fiscalYearStartMonth || 1;
      document.getElementById('documents-tax-rate').value = documents.defaultTaxRate;
      document.getElementById('documents-quote-validity').value = documents.quoteValidityDays;
      document.getElementById('documents-payment-terms').value = documents.paymentTermsDays;
      for (const type of ['quote', 'invoice', 'contract']) {
        document.getElementById(`document-style-${type}`).value = documents.styles?.[type] || 'professional';
        const numbering = documents.numbering?.[type] || {};
        document.getElementById(`number-prefix-enabled-${type}`).value = numbering.prefixEnabled === false ? 'no' : 'yes';
        document.getElementById(`number-prefix-${type}`).value = numbering.prefix || '';
        document.getElementById(`number-mode-${type}`).value = numbering.mode || 'yearly';
      }
      this.updateDocumentStylePreview();
      status.textContent = `${this.sharedStorageEngine ? `Profil et documents partagés via ${this.sharedStorageEngine}` : 'Base partagée indisponible'} · Apparence locale : ${this.settingsPath || 'dossier utilisateur'}`;
    } catch (error) {
      status.textContent = `Impossible de lire les préférences : ${error.message}`;
    }
  }

  async saveApplicationPreferences() {
    const status = document.getElementById('app-preferences-status');
    const preferences = {
      appearance: {
        theme: document.getElementById('app-theme').value,
        density: document.getElementById('app-density').value,
        startFullscreen: document.getElementById('app-start-fullscreen').checked
      },
      company: {
        name: document.getElementById('company-name').value.trim(),
        legalForm: document.getElementById('company-legal-form').value.trim(),
        contactName: document.getElementById('company-contact').value.trim(),
        siret: document.getElementById('company-siret').value.trim(),
        vatNumber: document.getElementById('company-vat').value.trim(),
        address: document.getElementById('company-address').value.trim(),
        email: document.getElementById('company-email').value.trim(),
        phone: document.getElementById('company-phone').value.trim(),
        logoDataUrl: this.pendingLogoDataUrl
      },
      documents: {
        locale: document.getElementById('documents-locale').value,
        currency: document.getElementById('documents-currency').value,
        jurisdiction: document.getElementById('documents-jurisdiction').value,
        timezone: document.getElementById('documents-timezone').value.trim(),
        fiscalYearStartMonth: Number(document.getElementById('documents-fiscal-year').value),
        defaultTaxRate: Number(document.getElementById('documents-tax-rate').value),
        quoteValidityDays: Number(document.getElementById('documents-quote-validity').value),
        paymentTermsDays: Number(document.getElementById('documents-payment-terms').value),
        styles: Object.fromEntries(['quote', 'invoice', 'contract'].map(type => [type, document.getElementById(`document-style-${type}`).value])),
        numbering: Object.fromEntries(['quote', 'invoice', 'contract'].map(type => [type, this.readNumberPreference(type)]))
      }
    };
    status.textContent = 'Enregistrement des préférences…';
    try {
      const result = await window.crmBridge.saveAppPreferences(preferences);
      if (!result.success) throw new Error(result.error || 'Impossible d’enregistrer les préférences.');
      this.preferences = result.preferences;
      this.settingsPath = result.settingsPath || this.settingsPath;
      this.sharedStorageEngine = result.sharedStorageEngine || this.sharedStorageEngine;
      window.applyAppPreferences(result.preferences);
      status.textContent = `Profil et réglages documentaires enregistrés dans la base partagée${this.sharedStorageEngine ? ` (${this.sharedStorageEngine})` : ''}. L’apparence reste locale. Le plein écran au démarrage s’appliquera à la prochaine ouverture.`;
    } catch (error) {
      status.textContent = error.message;
    }
  }

  async load() {
    const status = document.getElementById('storage-status');
    try {
      const settings = await window.crmBridge.getStorageSettings();
      this.profile = settings.profile;
      if (this.profile) {
        document.getElementById('storage-engine').value = this.profile.engine || 'json';
        for (const field of ['host', 'port', 'database', 'user']) {
          if (this.profile[field] !== undefined) document.getElementById(`storage-${field}`).value = this.profile[field];
        }
        document.getElementById('storage-ssl').checked = this.profile.ssl !== false;
        if (this.profile.passwordConfigured) {
          document.getElementById('storage-password-note').textContent =
            'Un mot de passe est enregistré de manière protégée. Laissez ce champ vide pour le conserver.';
        }
      }
      const current = settings.status;
      status.textContent = current.configured
        ? `Stockage actif : ${current.engine}.`
        : current.error || 'Aucun stockage disponible. Vérifiez la configuration.';
      document.getElementById('storage-location').textContent =
        this.profile?.filePath ? `Fichier local : ${this.profile.filePath}` : '';
      this.updateVisibility();
    } catch (error) {
      status.textContent = `Impossible de charger les paramètres : ${error.message}`;
    }
  }

  updateVisibility() {
    const isMysql = document.getElementById('storage-engine').value === 'mysql';
    document.getElementById('mysql-settings').hidden = !isMysql;
    document.getElementById('storage-location').textContent = isMysql
      ? 'Les bases MySQL / MariaDB distantes doivent utiliser TLS.'
      : 'Le fichier de données est conservé dans le dossier utilisateur de l’application.';
  }

  readProfile() {
    const engine = document.getElementById('storage-engine').value;
    if (engine !== 'mysql') {
      const profile = { engine };
      if (this.profile?.engine === engine && this.profile.filePath) profile.filePath = this.profile.filePath;
      return profile;
    }
    return {
      engine,
      host: document.getElementById('storage-host').value.trim(),
      port: Number(document.getElementById('storage-port').value),
      database: document.getElementById('storage-database').value.trim(),
      user: document.getElementById('storage-user').value.trim(),
      password: document.getElementById('storage-password').value,
      ssl: document.getElementById('storage-ssl').checked
    };
  }

  async test() {
    const status = document.getElementById('storage-status');
    status.textContent = 'Test de connexion en cours…';
    try {
      const result = await window.crmBridge.testStorage(this.readProfile());
      status.textContent = result.success
        ? `Connexion réussie (${result.engine}).`
        : result.error || 'Échec du test de connexion.';
    } catch (error) {
      status.textContent = `Échec du test de connexion : ${error.message}`;
    }
  }

  async save() {
    const profile = this.readProfile();
    const confirmSchema = ['sqlite', 'mysql'].includes(profile.engine);
    if (confirmSchema && !confirm('L’application va créer ou mettre à niveau son schéma de données dans la base sélectionnée. Continuer ?')) {
      return;
    }
    const status = document.getElementById('storage-status');
    status.textContent = 'Enregistrement du stockage en cours…';
    try {
      const result = await window.crmBridge.configureStorage({ profile, confirmSchema });
      if (!result.success) {
        status.textContent = result.error || 'Impossible d’enregistrer le stockage.';
        return;
      }
      this.profile = { ...profile, passwordConfigured: Boolean(profile.password) || Boolean(this.profile?.passwordConfigured) };
      document.getElementById('storage-password').value = '';
      status.textContent = `Stockage enregistré : ${result.engine}.`;
      if (result.preferences) window.applyAppPreferences(result.preferences);
      await this.loadApplicationPreferences();
      await this.loadContractClauseLibrary();
      await this.load();
    } catch (error) {
      status.textContent = `Impossible d’enregistrer le stockage : ${error.message}`;
    }
  }

  async transfer() {
    const profile = this.readProfile();
    const confirmSchema = ['sqlite', 'mysql'].includes(profile.engine);
    if (!confirm('Copier les données vers le stockage sélectionné et vérifier le transfert ? Le stockage source ne sera pas supprimé.')) return;
    if (confirmSchema && !confirm('L’application va créer ou mettre à niveau le schéma de la destination. Continuer ?')) return;
    const status = document.getElementById('storage-status');
    status.textContent = 'Transfert en cours…';
    try {
      const result = await window.crmBridge.transferStorage({ profile, confirmSchema });
      if (!result.success) {
        status.textContent = result.error || 'Le transfert a échoué.';
        return;
      }
      const count = Object.values(result.collections || {}).reduce((sum, value) => sum + value, 0);
      status.textContent = `Transfert vérifié vers ${result.engine} : ${count} enregistrement(s). La source est conservée.`;
      this.profile = { ...profile, passwordConfigured: Boolean(profile.password) || Boolean(this.profile?.passwordConfigured) };
      document.getElementById('storage-password').value = '';
      if (result.preferences) window.applyAppPreferences(result.preferences);
      await this.loadApplicationPreferences();
      await this.loadContractClauseLibrary();
      await this.load();
    } catch (error) {
      status.textContent = `Le transfert a échoué : ${error.message}`;
    }
  }

  async exportBackup() {
    const status = document.getElementById('storage-status');
    try {
      const result = await window.crmBridge.saveDataBackup();
      if (result.cancelled) return;
      status.textContent = result.success ? 'Sauvegarde exportée.' : result.error || 'Impossible d’exporter les données.';
    } catch (error) {
      status.textContent = `Impossible d’exporter les données : ${error.message}`;
    }
  }

  async restoreBackup() {
    const status = document.getElementById('storage-status');
    try {
      const result = await window.crmBridge.restoreDataBackup();
      if (result.cancelled) return;
      if (!result.success) {
        status.textContent = result.error || 'Impossible de restaurer la sauvegarde.';
        return;
      }
      const count = Object.values(result.collections || {}).reduce((sum, value) => sum + value, 0);
      status.textContent = `Restauration terminée : ${count} enregistrement(s).`;
    } catch (error) {
      status.textContent = `Impossible de restaurer la sauvegarde : ${error.message}`;
    }
  }

  async apiFetch(path, options = {}) {
    const config = await window.crmBridge.getServerConfig();
    if (!config || !config.port || !config.token) throw new Error('Le serveur local n’est pas disponible.');
    const headers = new Headers(options.headers || {});
    headers.set('X-CRM-Token', config.token);
    return fetch(`http://127.0.0.1:${config.port}${path}`, { ...options, headers });
  }

  async loadPipelineStages() {
    const status = document.getElementById('pipeline-status');
    try {
      const response = await this.apiFetch('/api/pipeline-stages');
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Impossible de charger le pipeline.');
      this.pipelineStages = result.stages;
      this.renderPipelineStages();
      status.textContent = '';
    } catch (error) {
      status.textContent = error.message;
    }
  }

  renderPipelineStages() {
    const container = document.getElementById('pipeline-stages');
    container.replaceChildren();
    this.pipelineStages.forEach((stage, index) => {
      const row = document.createElement('div');
      row.className = 'pipeline-stage';
      row.dataset.stageId = stage.id;

      const name = document.createElement('input');
      name.type = 'text';
      name.value = stage.name;
      name.maxLength = 128;
      name.setAttribute('aria-label', `Nom de l’étape ${index + 1}`);

      const classification = document.createElement('select');
      classification.setAttribute('aria-label', `Type de l’étape ${index + 1}`);
      for (const [value, label] of [['open', 'En cours'], ['won', 'Gagné'], ['lost', 'Perdu']]) {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = label;
        classification.append(option);
      }
      classification.value = stage.isWon ? 'won' : stage.isLost ? 'lost' : 'open';

      const enabledLabel = document.createElement('label');
      enabledLabel.className = 'pipeline-enabled';
      const enabled = document.createElement('input');
      enabled.type = 'checkbox';
      enabled.checked = stage.enabled;
      enabled.setAttribute('aria-label', `Étape ${index + 1} active`);
      enabledLabel.append(enabled, document.createTextNode('Active'));

      const actions = document.createElement('div');
      actions.className = 'pipeline-stage-actions';
      for (const [action, label, disabled] of [
        ['up', 'Monter', index === 0],
        ['down', 'Descendre', index === this.pipelineStages.length - 1],
        ['remove', 'Supprimer', false]
      ]) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn outline';
        button.textContent = label;
        button.disabled = disabled;
        button.addEventListener('click', () => this.movePipelineStage(index, action));
        actions.append(button);
      }
      row.append(name, classification, enabledLabel, actions);
      container.append(row);
    });
  }

  movePipelineStage(index, action) {
    if (action === 'remove') {
      this.pipelineStages.splice(index, 1);
    } else {
      const next = action === 'up' ? index - 1 : index + 1;
      if (next < 0 || next >= this.pipelineStages.length) return;
      [this.pipelineStages[index], this.pipelineStages[next]] =
        [this.pipelineStages[next], this.pipelineStages[index]];
    }
    this.renderPipelineStages();
  }

  addPipelineStage() {
    const id = `stage-${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    this.pipelineStages.push({
      id,
      name: 'Nouvelle étape',
      position: this.pipelineStages.length,
      enabled: true,
      isWon: false,
      isLost: false
    });
    this.renderPipelineStages();
  }

  async savePipelineStages() {
    const status = document.getElementById('pipeline-status');
    const stages = [...document.querySelectorAll('.pipeline-stage')].map((row, position) => {
      const classification = row.querySelector('select').value;
      return {
        id: row.dataset.stageId,
        name: row.querySelector('input[type="text"]').value.trim(),
        position,
        enabled: row.querySelector('input[type="checkbox"]').checked,
        isWon: classification === 'won',
        isLost: classification === 'lost'
      };
    });
    status.textContent = 'Enregistrement du pipeline…';
    try {
      const response = await this.apiFetch('/api/pipeline-stages', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stages })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Impossible d’enregistrer le pipeline.');
      this.pipelineStages = result.stages;
      this.renderPipelineStages();
      status.textContent = 'Pipeline enregistré.';
    } catch (error) {
      status.textContent = error.message;
    }
  }

  async loadDocumentNumbering() {
    const status = document.getElementById('numbering-status');
    try {
      const response = await this.apiFetch('/api/document-numbering');
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Impossible de charger la numérotation.');
      for (const [type, prefix] of Object.entries(result.prefixes)) {
        const field = document.getElementById(`draft-number-prefix-${type}`);
        if (field) field.value = prefix;
      }
      status.textContent = '';
    } catch (error) {
      status.textContent = error.message;
    }
  }

  async saveDocumentNumbering() {
    const status = document.getElementById('numbering-status');
    const prefixes = {};
    for (const type of ['quote', 'invoice', 'contract', 'specification', 'credit_note']) {
      prefixes[type] = document.getElementById(`draft-number-prefix-${type}`).value.trim();
    }
    status.textContent = 'Enregistrement de la numérotation…';
    try {
      const response = await this.apiFetch('/api/document-numbering', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prefixes })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Impossible d’enregistrer la numérotation.');
      status.textContent = 'Préfixes enregistrés.';
    } catch (error) {
      status.textContent = error.message;
    }
  }
}

window.StorageSettingsModule = StorageSettingsModule;
