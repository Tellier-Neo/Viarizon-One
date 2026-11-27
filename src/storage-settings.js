class StorageSettingsModule {
  constructor() {
    this.profile = null;
    this.pipelineStages = [];
    this.preferences = null;
    this.settingsPath = '';
    this.pendingLogoDataUrl = '';
    this.render();
  }

  async render() {
    const area = document.getElementById('content-area');
    area.innerHTML = `
      <header class="settings-page-heading">
        <h1>Paramètres</h1>
        <p>Personnalisez l’apparence et les valeurs proposées par défaut dans les documents.</p>
      </header>
      <section class="storage-settings app-preferences-panel" aria-labelledby="app-preferences-heading">
        <div class="settings-panel-heading">
          <div>
            <h2 id="app-preferences-heading">Préférences de l’application</h2>
            <p>Enregistrées sur cet ordinateur dans votre dossier utilisateur.</p>
          </div>
          <button type="submit" class="btn" form="app-preferences-form">Enregistrer</button>
        </div>
        <form id="app-preferences-form">
          <div class="app-preferences-layout">
            <fieldset class="preferences-group appearance-group">
              <legend>Affichage</legend>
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
            <details class="preferences-group">
              <summary>Profil d’entreprise <span>Auto-remplit les informations de l’émetteur</span></summary>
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
            </details>
            <details class="preferences-group">
              <summary>Valeurs documentaires <span>Valeurs de départ, modifiables pour chaque document</span></summary>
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
                <label for="documents-tax-rate">Taxe par défaut des brouillons (%)</label>
                <input id="documents-tax-rate" type="number" min="0" max="100" step="0.01">
                <label for="documents-quote-validity">Validité proposée des devis (jours)</label>
                <input id="documents-quote-validity" type="number" min="1" max="365" step="1">
                <label for="documents-payment-terms">Délai de paiement proposé (jours)</label>
                <input id="documents-payment-terms" type="number" min="0" max="365" step="1">
                <p class="preferences-note">Le taux de taxe commence à 0 %. Vérifiez votre situation fiscale et les mentions requises pour chaque document.</p>
              </div>
            </details>
            <details class="preferences-group document-design-group">
              <summary>Présentation et numérotation <span>Réglages indépendants pour devis, factures et contrats</span></summary>
              <div class="document-preferences-grid">
                ${this.documentPreferenceMarkup('quote', 'Devis')}
                ${this.documentPreferenceMarkup('invoice', 'Factures')}
                ${this.documentPreferenceMarkup('contract', 'Contrats')}
              </div>
              <div class="document-style-preview" id="document-style-preview" aria-live="polite"></div>
            </details>
          </div>
          <p id="app-preferences-status" class="settings-status" role="status" aria-live="polite"></p>
        </form>
      </section>
      <section class="storage-settings">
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
      <section class="storage-settings" aria-labelledby="pipeline-heading">
        <h2 id="pipeline-heading">Pipeline commercial</h2>
        <p>Configurez les étapes utilisées pour suivre les prospects. Une étape gagnée et une étape perdue doivent rester actives.</p>
        <div id="pipeline-stages"></div>
        <div class="storage-actions">
          <button type="button" class="btn outline" id="pipeline-add">Ajouter une étape</button>
          <button type="button" class="btn" id="pipeline-save">Enregistrer le pipeline</button>
        </div>
        <p id="pipeline-status" role="status" aria-live="polite"></p>
      </section>
      <section class="storage-settings" aria-labelledby="numbering-heading">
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
        <div class="storage-actions">
          <button type="button" class="btn" id="numbering-save">Enregistrer la numérotation</button>
        </div>
        <p id="numbering-status" role="status" aria-live="polite"></p>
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
    document.getElementById('app-preferences-form').addEventListener('submit', event => {
      event.preventDefault();
      this.saveApplicationPreferences();
    });
    document.getElementById('company-logo-file').addEventListener('change', event => this.readCompanyLogo(event.target.files[0]));
    document.getElementById('company-logo-remove').addEventListener('click', () => this.setLogoPreview(''));
    document.querySelectorAll('[data-document-style], [data-number-mode], [data-number-prefix-enabled]').forEach(field => {
      field.addEventListener('change', () => this.updateDocumentStylePreview());
    });
    document.querySelectorAll('[data-number-prefix]').forEach(field => {
      field.addEventListener('input', () => this.updateDocumentStylePreview());
    });
    await this.loadApplicationPreferences();
    await this.load();
    await this.loadPipelineStages();
    await this.loadDocumentNumbering();
  }

  documentPreferenceMarkup(type, label) {
    const styles = [
      ['professional', 'Professionnel bleu'], ['classic', 'Classique'],
      ['modern', 'Moderne pétrole'], ['minimal', 'Minimaliste']
    ];
    const modes = [
      ['manual', 'Manuelle'], ['sequential', 'Séquentielle'], ['yearly', 'Année + séquence'],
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
      status.textContent = this.settingsPath ? `Fichier de préférences : ${this.settingsPath}` : 'Préférences enregistrées sur cet ordinateur.';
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
      window.applyAppPreferences(result.preferences);
      status.textContent = `Préférences enregistrées. Le plein écran au démarrage s’appliquera à la prochaine ouverture. Fichier : ${this.settingsPath}`;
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
    for (const type of ['quote', 'invoice', 'contract', 'specification']) {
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
