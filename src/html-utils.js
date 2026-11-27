window.escapeHtml = function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
};

window.crmDocumentAssociation = {
  pickerMarkup() {
    return `
      <section class="crm-document-association" aria-labelledby="crm-document-association-heading">
        <h3 id="crm-document-association-heading">Archiver dans le CRM</h3>
        <label for="crm-document-client">Client associé (facultatif)</label>
        <select id="crm-document-client" disabled>
          <option value="">Chargement des clients…</option>
        </select>
        <label for="crm-document-project">Projet associé (facultatif)</label>
        <select id="crm-document-project" disabled>
          <option value="">Sélectionner d’abord un client</option>
        </select>
        <p id="crm-document-association-status" role="status" aria-live="polite">
          Le PDF pourra être ajouté aux fichiers du client choisi.
        </p>
      </section>
    `;
  },

  async loadClients(selectedClientId = '', onChange = () => {}) {
    const select = document.getElementById('crm-document-client');
    const projectSelect = document.getElementById('crm-document-project');
    const status = document.getElementById('crm-document-association-status');
    if (!select || !status) return;

    try {
      const config = await window.crmBridge.getServerConfig();
      if (!config?.port || !config?.token) throw new Error('Le serveur local n’est pas disponible.');
      const response = await fetch(`http://127.0.0.1:${config.port}/api/clients?limit=500`, {
        headers: { 'X-CRM-Token': config.token }
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Impossible de charger les clients.');

      const emptyOption = document.createElement('option');
      emptyOption.value = '';
      emptyOption.textContent = 'Ne pas archiver dans un dossier client';
      const clientOptions = (Array.isArray(result.clients) ? result.clients : []).map(client => {
        const option = document.createElement('option');
        option.value = client.UC_id;
        const name = [client.prenom, client.nom].filter(Boolean).join(' ') || client.UC_id;
        option.textContent = `${name} · ${client.UC_id}`;
        return option;
      });
      select.replaceChildren(emptyOption, ...clientOptions);
      select.disabled = clientOptions.length === 0;
      if (clientOptions.some(option => option.value === selectedClientId)) {
        select.value = selectedClientId;
      }
      const loadProjects = async clientId => {
        if (!projectSelect) return;
        projectSelect.replaceChildren(new Option(clientId ? 'Chargement des projets…' : 'Aucun projet associé', ''));
        projectSelect.disabled = true;
        if (!clientId) return;
        try {
          const projectsResponse = await fetch(`http://127.0.0.1:${config.port}/api/clients/${encodeURIComponent(clientId)}/projects`, {
            headers: { 'X-CRM-Token': config.token }
          });
          const projectsResult = await projectsResponse.json();
          if (!projectsResponse.ok) throw new Error(projectsResult.error || 'Impossible de charger les projets.');
          const options = (projectsResult.projects || []).map(project => new Option(project.projectName, project.id));
          projectSelect.replaceChildren(new Option('Aucun projet associé', ''), ...options);
          projectSelect.disabled = options.length === 0;
        } catch (error) {
          projectSelect.replaceChildren(new Option(error.message, ''));
          projectSelect.disabled = true;
        }
      };
      select.addEventListener('change', () => { onChange(select.value); loadProjects(select.value); });
      if (select.value) await loadProjects(select.value);
      status.textContent = clientOptions.length
        ? 'Le PDF sera conservé dans la liste des fichiers de la fiche client.'
        : 'Aucun client actif à associer.';
    } catch (error) {
      const option = document.createElement('option');
      option.value = '';
      option.textContent = 'Association CRM indisponible';
      select.replaceChildren(option);
      select.disabled = true;
      status.textContent = error.message;
    }
  },

  forExport(documentType, reference) {
    const clientId = document.getElementById('crm-document-client')?.value;
    if (!clientId) return undefined;
    const projectId = document.getElementById('crm-document-project')?.value;
    return { clientId, ...(projectId ? { projectId } : {}), documentType, reference };
  },

  async saveDraft(type, title, payload, sourceLines = []) {
    const clientId = document.getElementById('crm-document-client')?.value;
    if (!clientId) throw new Error('Choisissez un client pour enregistrer le brouillon dans le CRM.');
    const projectId = document.getElementById('crm-document-project')?.value || undefined;
    const taxPercent = Number(window.crmAppPreferences?.documents?.defaultTaxPercent) || 0;
    const draftPayload = { ...payload };
    delete draftPayload.numero;
    const lines = (sourceLines.length ? sourceLines : [{ description: title, amount: 0 }]).map(line => ({
      description: String(line.description || line.nom || title).slice(0, 2000),
      unit: line.unit || 'unité',
      quantity: Number(line.quantity) > 0 ? Number(line.quantity) : 1,
      unitPriceMinor: Math.max(0, Math.round(Number(line.amount ?? line.prix ?? 0) * 100)),
      discountPercent: Number(line.discountPercent) || 0,
      taxPercent: Number(line.taxPercent ?? taxPercent) || 0
    }));
    const response = await this.apiFetch('/api/documents', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, clientId, projectId, jurisdiction: window.crmAppPreferences?.documents?.jurisdiction || 'FR', currency: window.crmPreferences.currency(), locale: window.crmPreferences.locale(), payload: { title, source: 'generator', ...draftPayload }, lines })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Impossible d’enregistrer le brouillon.');
    return result;
  },

  exportMessage(label, result) {
    const savedPath = `${label} enregistré : ${result.path}`;
    if (!result.crmAssociation) return savedPath;
    if (result.crmAssociation.success) {
      return `${savedPath}\nCopie archivée dans le dossier CRM : ${result.crmAssociation.documentReference}.`;
    }
    return `${savedPath}\nL’archivage CRM a échoué : ${result.crmAssociation.error || 'erreur inconnue'}`;
  }
};

window.crmPreferences = {
  company() {
    return window.crmAppPreferences?.company || {};
  },
  locale() {
    return window.crmAppPreferences?.documents?.locale || 'fr-FR';
  },
  currency() {
    return window.crmAppPreferences?.documents?.currency || 'EUR';
  },
  defaultTaxRate() {
    return Number(window.crmAppPreferences?.documents?.defaultTaxRate ?? 0);
  },
  paymentDueDate() {
    const days = Number(window.crmAppPreferences?.documents?.paymentTermsDays ?? 30);
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + (Number.isInteger(days) ? days : 30));
    return `${dueDate.getFullYear()}-${String(dueDate.getMonth() + 1).padStart(2, '0')}-${String(dueDate.getDate()).padStart(2, '0')}`;
  },
  formatCurrency(value) {
    const amount = Number(value);
    return new Intl.NumberFormat(this.locale(), {
      style: 'currency',
      currency: this.currency(),
      maximumFractionDigits: 2
    }).format(Number.isFinite(amount) ? amount : 0);
  },
  async apiFetch(path, options = {}) {
    const config = await window.crmBridge.getServerConfig();
    if (!config?.port || !config?.token) throw new Error('Le serveur local n’est pas disponible.');
    const headers = new Headers(options.headers || {});
    headers.set('X-CRM-Token', config.token);
    return fetch(`http://127.0.0.1:${config.port}${path}`, { ...options, headers });
  },
  formatDate(value, options = {}) {
    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(this.locale(), options);
  },
  documentStyle(type) {
    return window.crmAppPreferences?.documents?.styles?.[type] || 'professional';
  },
  documentLogo() {
    const logo = window.crmAppPreferences?.company?.logoDataUrl || '';
    return logo ? `<img class="document-logo" src="${window.escapeHtml(logo)}" alt="Logo de l’entreprise">` : '';
  },
  async nextDocumentNumber(type, date = new Date()) {
    const config = window.crmAppPreferences?.documents?.numbering?.[type] || {};
    if (config.mode === 'manual') return '';
    const issueDate = date instanceof Date ? date.toISOString().slice(0, 10) : String(date).slice(0, 10);
    const response = await this.apiFetch('/api/document-numbers/next', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, date: issueDate })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Impossible de réserver un numéro de document.');
    return result.number;
  },
  async claimDocumentNumber(type, number) {
    const response = await this.apiFetch('/api/document-numbers/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, number })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Ce numéro est déjà utilisé.');
    return result.number;
  },
  formatManualDocumentNumber(type, value) {
    const number = String(value || '').trim();
    const config = window.crmAppPreferences?.documents?.numbering?.[type] || {};
    const prefix = config.prefixEnabled === false ? '' : String(config.prefix || '').trim().toUpperCase();
    if (!number || !prefix || number.toUpperCase().startsWith(`${prefix}-`) || number.toUpperCase() === prefix) return number;
    return `${prefix}-${number}`;
  },
  documentTemplateCSS() {
    return `
      :root { color-scheme: light; }
      html, body { background:#fff!important; color:#333!important; }
      @media print {
        html, body { background:#fff!important; color:#333!important; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
      }
      body.document-design-professional { --doc-accent:#3569a8; --doc-tint:#eaf1f9; --doc-font:"Segoe UI",Arial,sans-serif; }
      body.document-design-classic { --doc-accent:#334155; --doc-tint:#f1f5f9; --doc-font:Georgia,"Times New Roman",serif; }
      body.document-design-modern { --doc-accent:#0f766e; --doc-tint:#e6f5f2; --doc-font:"Segoe UI",Arial,sans-serif; }
      body.document-design-minimal { --doc-accent:#64748b; --doc-tint:#f1f3f5; --doc-font:"Segoe UI",Arial,sans-serif; }
      body[class*="document-design-"] { font-family:var(--doc-font); }
      body[class*="document-design-"] .document-logo { max-width:160px; max-height:52px; object-fit:contain; }
      body[class*="document-design-"] .header, body[class*="document-design-"] .contrat-header { border-color:var(--doc-accent)!important; }
      body[class*="document-design-"] .title, body[class*="document-design-"] .company h2,
      body[class*="document-design-"] .devis-info h1, body[class*="document-design-"] .partie h3,
      body[class*="document-design-"] .info-section h3, body[class*="document-design-"] .total-final,
      body[class*="document-design-"] .contrat-title, body[class*="document-design-"] .article-title,
      body[class*="document-design-"] .signature-title { color:var(--doc-accent)!important; }
      body[class*="document-design-"] .prestations th, body[class*="document-design-"] .prestations-table th { background:var(--doc-accent)!important; color:#fff!important; }
      body[class*="document-design-"] .conditions, body[class*="document-design-"] .total-final { border-color:var(--doc-accent)!important; }
      body[class*="document-design-"] .contrat-block, body[class*="document-design-"] .signature-block,
      body[class*="document-design-"] .article-content { background:var(--doc-tint)!important; }
      body[class*="document-design-"] .contrat-block strong { color:var(--doc-accent)!important; }
      body[class*="document-design-"] .signature-line { border-color:var(--doc-accent)!important; }
      body.document-design-classic .header, body.document-design-classic .contrat-header { border-bottom-width:3px!important; }
      body.document-design-minimal .contrat-doc-container { box-shadow:none!important; border:1px solid #d1d5db; }
      body.document-design-modern .partie, body.document-design-modern .info-section,
      body.document-design-modern .contrat-block, body.document-design-modern .signature-block { border-radius:12px; }
    `;
  }
};
