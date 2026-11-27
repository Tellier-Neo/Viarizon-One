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
        <p id="crm-document-association-status" role="status" aria-live="polite">
          Le PDF pourra être ajouté aux fichiers du client choisi.
        </p>
      </section>
    `;
  },

  async loadClients(selectedClientId = '', onChange = () => {}) {
    const select = document.getElementById('crm-document-client');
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
      select.addEventListener('change', () => onChange(select.value));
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
    return { clientId, documentType, reference };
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
  nextDocumentNumber(type, fallbackPrefix = '') {
    const config = window.crmAppPreferences?.documents?.numbering?.[type] || {};
    if (config.mode === 'manual') return '';
    const prefix = config.prefixEnabled === false ? '' : (config.prefix || fallbackPrefix).replace(/[^A-Za-z0-9._/-]/g, '').toUpperCase();
    const now = new Date();
    const year = String(now.getFullYear());
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const mode = config.mode || 'yearly';
    const period = mode === 'yearly' ? year : mode === 'monthly' ? `${year}${month}` : mode === 'daily' ? `${year}${month}${day}` : 'all';
    let suffix;
    if (mode === 'random') {
      suffix = Math.random().toString(36).slice(2, 9).toUpperCase();
    } else {
      const key = `viarizon-number:${type}:${period}`;
      let next = 1;
      try { next = Number(localStorage.getItem(key)) || 1; } catch (_) { /* stockage local indisponible */ }
      suffix = String(next).padStart(6, '0');
      try { localStorage.setItem(key, String(next + 1)); } catch (_) { /* numéro généré pour cette session */ }
    }
    const periodPart = mode === 'yearly' ? year : mode === 'monthly' ? `${year}${month}` : mode === 'daily' ? `${year}${month}${day}` : '';
    return [prefix, periodPart, suffix].filter(Boolean).join('-');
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
