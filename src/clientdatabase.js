class ClientDatabaseModule {
  constructor() {
    this.state = {
      clients: [], filtered: [], loading: false, error: null,
      filters: { q: '', type: 'ALL', isClient: 'ALL', sort: 'alpha' },
      showArchived: false,
      serverPort: null, serverToken: null, view: 'list', // list | profile | projects
      activeClient: null, activeTab: 'infos',
      profile: { client: null, documents: [], savedDocuments: [], projects: [], files: [], tasks: [], activities: [] },
      projectsList: [],
      showArchivedProjects: false,
      pagination: { limit: 50, offset: 0, total: 0 },
      pipelineStages: [],
      pipelineError: null,
      editingDocument: null,
      editMode: false // Mode édition du profil
    };
    this.init();
  }

  async init() {
    await this.resolveServerPort();
    await this.loadPipelineStages();
    this.renderListLayout();
    this.loadClients();
  }

  async loadPipelineStages() {
    try {
      const response = await this.apiFetch(`${this.apiBase()}/api/pipeline-stages`);
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Impossible de charger les étapes commerciales.');
      this.state.pipelineStages = result.stages;
      this.state.pipelineError = null;
    } catch (error) {
      this.state.pipelineError = error.message;
    }
  }

  async resolveServerPort() {
    try {
      const config = await window.crmBridge.getServerConfig();
      this.state.serverPort = config?.port || null;
      this.state.serverToken = config?.token || null;
    } catch (e) { console.warn('Port serveur introuvable:', e.message); }
  }

  apiBase() { return this.state.serverPort ? `http://127.0.0.1:${this.state.serverPort}` : null; }
  escapeHTML(value) { return window.escapeHtml(value); }
  apiFetch(url, options = {}) {
    if (!this.state.serverToken) throw new Error('Le serveur local n’est pas configuré.');
    const headers = new Headers(options.headers || {});
    headers.set('X-CRM-Token', this.state.serverToken);
    return fetch(url, { ...options, headers });
  }
  readFileAsBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result !== 'string') {
          reject(new Error('Impossible de lire le fichier.'));
          return;
        }
        const separator = reader.result.indexOf(',');
        if (separator < 0) {
          reject(new Error('Format de fichier invalide.'));
          return;
        }
        resolve(reader.result.slice(separator + 1));
      };
      reader.onerror = () => reject(new Error('Impossible de lire le fichier.'));
      reader.readAsDataURL(file);
    });
  }
  setLoading(v) { this.state.loading = v; const l = document.getElementById('clientdb-loader'); if (l) l.style.display = v ? 'block':'none'; }

  async loadClients() {
    if (!this.apiBase()) { this.state.error='Serveur interne non disponible'; this.renderMessage(); return; }
    this.state.error = null;
    this.setLoading(true);
    try {
      const url = new URL(this.apiBase()+ '/api/clients');
      const { q, type, isClient } = this.state.filters;
      if (q) url.searchParams.set('q', q);
      if (type !== 'ALL') url.searchParams.set('type', type);
      if (isClient !== 'ALL') url.searchParams.set('isClient', isClient);
      url.searchParams.set('limit', String(this.state.pagination.limit));
      url.searchParams.set('offset', String(this.state.pagination.offset));
      if (this.state.showArchived) url.searchParams.set('includeArchived', '1');
      const res = await this.apiFetch(url.toString());
      if (!res.ok) throw new Error(`Impossible de charger les clients (HTTP ${res.status}).`);
      const data = await res.json();
      this.state.clients = data.clients || [];
      this.state.pagination.total = Number(data.count) || 0;
      this.applyFilters();
    } catch (e) {
      this.state.error = e.message;
      this.state.clients = [];
      this.state.filtered = [];
      this.state.pagination.total = 0;
      this.renderMessage();
    }
    finally { this.setLoading(false); }
  }

  applyFilters() {
    let rows = [...this.state.clients];
    const { sort } = this.state.filters;
    if (sort === 'alpha') rows.sort((a,b)=> a.nom.localeCompare(b.nom));
    this.state.filtered = rows;
    if (this.state.view === 'list') this.renderTableBody();
  }

  // ================= LIST VIEW =================
  renderListLayout() {
    const area = document.getElementById('content-area');
    area.innerHTML = `
      <div class="clientdb-container">
        <div class="clientdb-header">
          <h2>Gestion des clients et des projets</h2>
          <div class="action-bar">
            <button class="btn" id="btn-new-client">Nouveau client</button>
            <button class="btn" id="btn-upload-pdf">Importer un PDF</button>
            <button class="btn outline" id="btn-import-clients">Importer des clients (CSV)</button>
            <button class="btn outline" id="btn-export-clients">Exporter les clients (CSV)</button>
            <input id="client-csv-file" type="file" accept=".csv,text/csv" aria-label="Fichier CSV de clients" hidden />
            <button class="btn outline" id="btn-view-projects">Voir les projets</button>
            <button class="btn outline" id="btn-view-documents">Voir les documents</button>
            <button class="btn outline" id="btn-all-clients">Voir tous les clients</button>
            <button class="btn outline" id="btn-view-b2b">Voir les clients B2B</button>
            <button class="btn outline" id="btn-view-b2c">Voir les clients B2C</button>
            <button class="btn outline" id="btn-only-prospects">Voir les prospects</button>
            <button class="btn outline" id="btn-archived-clients">Clients archivés</button>
            <button class="btn outline" id="btn-test-db">Tester le stockage</button>
          </div>
        </div>
        <div class="clientdb-filters">
          <input id="clientdb-search" placeholder="Rechercher par nom ou identifiant" />
          <select id="clientdb-type">
            <option value="ALL">Tous les types</option>
            <option value="B2B">B2B</option>
            <option value="B2C">B2C</option>
          </select>
          <select id="clientdb-isClient">
            <option value="ALL">Tous les statuts</option>
            <option value="1">Clients</option>
            <option value="0">Prospects</option>
          </select>
          <select id="clientdb-sort">
            <option value="alpha">Nom (A à Z)</option>
          </select>
          <button id="clientdb-refresh">Rafraîchir</button>
        </div>
        <div id="clientdb-loader" style="display:none;margin:10px 0;">Chargement...</div>
        <div id="clientdb-message" class="clientdb-message"></div>
        <div class="clientdb-table-wrapper">
          <table class="clientdb-table">
            <thead>
              <tr>
                <th>Nom</th><th>Type</th><th>Statut</th><th>Email</th><th>Téléphone</th><th>Identifiant</th>
              </tr>
            </thead>
            <tbody id="clientdb-tbody"></tbody>
          </table>
        </div>
        <div class="clientdb-pagination" id="clientdb-pagination" aria-label="Pagination des clients"></div>
      </div>
      <style>
        .clientdb-container { 
          padding: 20px; 
          padding-top: 60px; 
          background: linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%);
          min-height: calc(100vh - 60px);
        }
        
        .clientdb-header { 
          display: flex; 
          justify-content: space-between; 
          align-items: center; 
          margin-bottom: 25px;
          background: white;
          padding: 20px;
          border-radius: 12px;
          box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06);
          border: 1px solid #e2e8f0;
        }
        
        .clientdb-header h2 {
          color: #1e293b;
          font-size: 24px;
          font-weight: 700;
          margin: 0;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          background-clip: text;
        }

        .clientdb-pagination {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 12px;
          padding: 14px;
        }
        
        .action-bar { 
          display: flex; 
          gap: 8px; 
          flex-wrap: wrap; 
          position: relative; 
          z-index: 10;
          align-items: center;
        }
        
        .btn {
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: #fff;
          border: none;
          padding: 10px 16px;
          border-radius: 8px;
          cursor: pointer;
          font-weight: 600;
          font-size: 13px;
          transition: all 0.2s ease;
          box-shadow: 0 2px 4px rgba(102, 126, 234, 0.2);
          position: relative;
          overflow: hidden;
        }
        
        .btn:hover {
          transform: translateY(-1px);
          box-shadow: 0 4px 8px rgba(102, 126, 234, 0.3);
        }
        
        .btn:active {
          transform: translateY(0);
        }
        
        .btn.outline {
          background: white;
          color: #667eea;
          border: 2px solid #667eea;
          box-shadow: 0 2px 4px rgba(102, 126, 234, 0.1);
        }
        
        .btn.outline:hover {
          background: #667eea;
          color: white;
          transform: translateY(-1px);
          box-shadow: 0 4px 8px rgba(102, 126, 234, 0.25);
        }
        
        .clientdb-filters { 
          display: flex; 
          gap: 12px; 
          flex-wrap: wrap; 
          margin-bottom: 20px;
          background: white;
          padding: 16px;
          border-radius: 10px;
          box-shadow: 0 2px 4px rgba(0, 0, 0, 0.05);
          border: 1px solid #e2e8f0;
        }
        
        .clientdb-filters input, .clientdb-filters select { 
          padding: 10px 14px; 
          border: 2px solid #e2e8f0; 
          border-radius: 8px;
          font-size: 14px;
          transition: all 0.2s ease;
          background: #fafafa;
        }
        
        .clientdb-filters input:focus, .clientdb-filters select:focus {
          outline: none;
          border-color: #667eea;
          box-shadow: 0 0 0 3px rgba(102, 126, 234, 0.1);
          background: white;
        }
        
        .clientdb-filters button { 
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: #fff; 
          border: none; 
          padding: 10px 20px; 
          border-radius: 8px; 
          cursor: pointer;
          font-weight: 600;
          transition: all 0.2s ease;
          box-shadow: 0 2px 4px rgba(102, 126, 234, 0.2);
        }
        
        .clientdb-filters button:hover { 
          transform: translateY(-1px);
          box-shadow: 0 4px 8px rgba(102, 126, 234, 0.3);
        }
        
        .clientdb-table-wrapper { 
          overflow-x: auto; 
          overflow-y: auto;
          border: 1px solid #e2e8f0; 
          border-radius: 12px;
          box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06);
          background: white;
          scrollbar-width: thin;
          scrollbar-color: #cbd5e1 #f1f5f9;
        }
        
        .clientdb-table-wrapper::-webkit-scrollbar {
          width: 8px;
          height: 8px;
        }
        
        .clientdb-table-wrapper::-webkit-scrollbar-track {
          background: #f1f5f9;
          border-radius: 4px;
        }
        
        .clientdb-table-wrapper::-webkit-scrollbar-thumb {
          background: #cbd5e1;
          border-radius: 4px;
        }
        
        .clientdb-table-wrapper::-webkit-scrollbar-thumb:hover {
          background: #9ca3af;
        }
        
        .clientdb-table { 
          width: 100%; 
          border-collapse: collapse; 
          font-size: 14px;
          background: white;
        }
        
        .clientdb-table th { 
          background: linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%);
          text-align: left; 
          padding: 12px 16px; 
          position: sticky; 
          top: 0;
          font-weight: 700;
          color: #374151;
          border-bottom: 2px solid #e2e8f0;
        }
        
        .clientdb-table td { 
          padding: 12px 16px; 
          border-top: 1px solid #f3f4f6; 
          cursor: pointer;
          transition: background-color 0.15s ease;
        }
        
        .clientdb-table tbody tr:hover { 
          background: linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%);
        }
        
        .status-badge { 
          padding: 4px 12px; 
          border-radius: 20px; 
          font-size: 11px; 
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }
        
        .status-client { 
          background: linear-gradient(135deg, #dcfce7 0%, #bbf7d0 100%);
          color: #166534;
          border: 1px solid #22c55e;
        }
        
        .status-prospect { 
          background: linear-gradient(135deg, #fee2e2 0%, #fecaca 100%);
          color: #991b1b;
          border: 1px solid #ef4444;
        }
        
        .clientdb-message { 
          margin: 15px 0; 
          font-weight: 500;
          padding: 12px;
          border-radius: 8px;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
        }
        
        .create-client-form { 
          background: white;
          border: 1px solid #e2e8f0; 
          border-radius: 12px; 
          padding: 20px; 
          margin: 20px 0;
          box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06);
        }
        
        .form-row { 
          display: flex; 
          gap: 12px; 
          margin-bottom: 12px; 
        }
        
        .form-row input, .form-row select { 
          flex: 1; 
          padding: 10px 14px; 
          border: 2px solid #e2e8f0; 
          border-radius: 8px;
          transition: all 0.2s ease;
          background: #fafafa;
        }
        
        .form-row input:focus, .form-row select:focus {
          outline: none;
          border-color: #667eea;
          box-shadow: 0 0 0 3px rgba(102, 126, 234, 0.1);
          background: white;
        }

        .profile-header { display:flex; gap:15px; align-items:center; }
        .tabs { display:flex; gap:10px; margin-top:20px; border-bottom:1px solid #e2e8f0; }
        .tab-btn { background:transparent; border:none; padding:10px 14px; cursor:pointer; font-weight:500; }
        .tab-btn.active { border-bottom:3px solid #667eea; color:#667eea; }
        .profile-actions { display:flex; gap:10px; margin-top:15px; }
        .section { margin-top:20px; }
        .doc-list, .proj-list { border:1px solid #e2e8f0; border-radius:8px; padding:10px; background:#f8fafc; }
        .doc-item, .proj-item { padding:8px 6px; border-bottom:1px solid #e2e8f0; font-size:13px; }
        .doc-item:last-child, .proj-item:last-child { border-bottom:none; }
        .inline-form { display:flex; gap:10px; flex-wrap:wrap; margin-top:10px; }
        .inline-form input, .inline-form select { padding:8px 10px; border:1px solid #cbd5e1; border-radius:6px; }
        .empty { font-style:italic; color:#64748b; padding:10px 0; }
        .file-item { display:flex; justify-content:space-between; align-items:center; padding:8px; border-bottom:1px solid #e2e8f0; }
        .file-item:last-child { border-bottom:none; }
        .file-actions { display:flex; gap:5px; }
        .file-actions button { padding:4px 8px; font-size:12px; }
        .projects-container { padding:20px; padding-top:60px; }
        .projects-header { display:flex; justify-content:space-between; align-items:center; margin-bottom:20px; }
        .projects-header h2 { color:#1e293b; margin:0; }
        .projects-actions { display:flex; gap:10px; }
        .projects-table-wrapper { overflow:auto; border:1px solid #e2e8f0; border-radius:8px; box-shadow:0 1px 3px rgba(0,0,0,0.1); }
        .projects-table { width:100%; border-collapse:collapse; font-size:14px; background:#fff; }
        .projects-table th { background:#f8fafc; text-align:left; padding:12px 8px; font-weight:600; color:#374151; border-bottom:2px solid #e5e7eb; }
        .projects-table td { padding:10px 8px; border-bottom:1px solid #f3f4f6; }
        .projects-table tbody tr { cursor:pointer; transition:background-color 0.2s; }
        .projects-table tbody tr:hover { background:#f8fafc; }
        .projects-table tbody tr:nth-child(even) { background:#fafbfc; }
        .projects-table tbody tr:nth-child(even):hover { background:#f1f5f9; }
        .projects-empty { text-align:center; padding:40px; color:#6b7280; font-style:italic; }
        
        /* Mode édition en ligne */
        .info-grid.edit-mode {
          background: linear-gradient(135deg, #fef3c7 0%, #fde68a 100%);
          border: 2px solid #f59e0b;
          border-radius: 12px;
          padding: 20px;
          position: relative;
        }
        
        .info-grid.edit-mode::before {
          content: ' Mode Édition';
          position: absolute;
          top: -12px;
          left: 20px;
          background: #f59e0b;
          color: white;
          padding: 4px 12px;
          border-radius: 6px;
          font-size: 12px;
          font-weight: 600;
        }
        
        .edit-field {
          width: 100%;
          padding: 8px 12px;
          border: 2px solid #e5e7eb;
          border-radius: 6px;
          font-size: 14px;
          transition: all 0.2s ease;
          background: white;
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
        }
        
        .edit-field:focus {
          outline: none;
          border-color: #3b82f6;
          box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
          background: #fefefe;
        }
        
        .edit-field:required {
          border-left: 4px solid #ef4444;
        }
        
        .edit-field:required:valid {
          border-left: 4px solid #10b981;
        }
        
        .edit-textarea {
          resize: vertical;
          min-height: 60px;
          font-family: inherit;
        }
        
        .info-grid.edit-mode .info-item label {
          font-weight: 600;
          color: #374151;
          margin-bottom: 6px;
          display: block;
        }
        
        .actions-bar {
          transition: background-color 0.3s ease;
          border-radius: 8px;
          padding: 10px;
        }
      </style>
    `;
    this.bindListEvents();
  }

  renderMessage() { 
    const box = document.getElementById('clientdb-message'); 
    if (!box) return; 
    if (this.state.error) { 
      box.textContent=this.state.error; box.style.color='#dc2626'; 
    } else if (this.state.filtered.length=== 0) { 
      box.replaceChildren();
      if (this.state.clients.length === 0) {
        box.append(document.createTextNode('Aucun client. '));
        const createButton = document.createElement('button');
        createButton.className = 'btn';
        createButton.textContent = 'Créer le premier client';
        createButton.addEventListener('click', () => this.showCreateClientForm());
        box.append(createButton);
      } else {
        box.textContent = 'Aucun résultat pour ces filtres.';
      }
      box.style.color='#64748b'; 
    } else { 
      box.textContent=''; 
    } 
  }

  renderTableBody() {
    const tbody = document.getElementById('clientdb-tbody'); if (!tbody) return;
    tbody.innerHTML = this.state.filtered.map(c => {
      const badge = c.isClient ? '<span class="status-badge status-client">Client</span>' : '<span class="status-badge status-prospect">Prospect</span>';
      const action = this.state.showArchived
        ? '<button class="btn outline" data-action="restore-client">Restaurer</button> <button class="btn danger" data-action="permanent-delete-client">Effacer définitivement</button>'
        : '<button class="btn danger" data-action="delete-client">Archiver</button>';
      return `<tr data-ucid="${this.escapeHTML(c.UC_id)}">
                <td>${this.escapeHTML(c.nom)}${c.prenom ? ' ' + this.escapeHTML(c.prenom) : ''}</td>
                <td>${this.escapeHTML(c.type)}</td>
                <td>${badge}</td>
                <td>${this.escapeHTML(c.mail || '-')}</td>
                <td>${this.escapeHTML(c.telephone || '-')}</td>
                <td>${this.escapeHTML(c.UC_id)}</td>
                <td>${action}</td>
              </tr>`;
    }).join('');
    this.renderMessage();
    this.renderPagination();
  }

  renderPagination() {
    const container = document.getElementById('clientdb-pagination');
    if (!container) return;
    const { limit, offset, total } = this.state.pagination;
    const currentPage = Math.floor(offset / limit) + 1;
    const pageCount = Math.max(1, Math.ceil(total / limit));
    container.replaceChildren();
    const previous = document.createElement('button');
    previous.type = 'button';
    previous.className = 'btn outline';
    previous.textContent = 'Précédent';
    previous.disabled = offset === 0;
    previous.addEventListener('click', () => {
      this.state.pagination.offset = Math.max(0, offset - limit);
      this.loadClients();
    });
    const summary = document.createElement('span');
    summary.setAttribute('aria-live', 'polite');
    summary.textContent = `${currentPage} / ${pageCount} — ${total} résultat(s)`;
    const next = document.createElement('button');
    next.type = 'button';
    next.className = 'btn outline';
    next.textContent = 'Suivant';
    next.disabled = offset + limit >= total;
    next.addEventListener('click', () => {
      this.state.pagination.offset = offset + limit;
      this.loadClients();
    });
    container.append(previous, summary, next);
  }

  bindListEvents() {
    const search = document.getElementById('clientdb-search');
    const type = document.getElementById('clientdb-type');
    const isClient = document.getElementById('clientdb-isClient');
    const sort = document.getElementById('clientdb-sort');
    const refresh = document.getElementById('clientdb-refresh');
    search.addEventListener('input', ()=> { this.state.filters.q = search.value; this.state.pagination.offset = 0; this.loadClients(); });
    type.addEventListener('change', ()=> { this.state.filters.type = type.value; this.state.pagination.offset = 0; this.loadClients(); });
    isClient.addEventListener('change', ()=> { this.state.filters.isClient = isClient.value; this.state.pagination.offset = 0; this.loadClients(); });
    sort.addEventListener('change', ()=> { this.state.filters.sort = sort.value; this.applyFilters(); });
    refresh.addEventListener('click', ()=> this.loadClients());
    
    // Actions rapides
    const newClient = document.getElementById('btn-new-client');
    const uploadPdf = document.getElementById('btn-upload-pdf');
    const viewProjects = document.getElementById('btn-view-projects');
    const viewDocuments = document.getElementById('btn-view-documents');
    const allClients = document.getElementById('btn-all-clients');
    const viewB2B = document.getElementById('btn-view-b2b');
    const viewB2C = document.getElementById('btn-view-b2c');
    const onlyProspects = document.getElementById('btn-only-prospects');
    const archivedClients = document.getElementById('btn-archived-clients');
    const testDb = document.getElementById('btn-test-db');
    const importClients = document.getElementById('btn-import-clients');
    const exportClients = document.getElementById('btn-export-clients');
    const csvFile = document.getElementById('client-csv-file');
    
    if (newClient) {
      newClient.addEventListener('click', ()=> this.showCreateClientForm());
    }
    if (uploadPdf) {
      uploadPdf.addEventListener('click', ()=> this.showGlobalPdfUploadForm());
    }
    if (viewProjects) {
      viewProjects.addEventListener('click', ()=> this.showProjectsView());
    }
    if (viewDocuments) {
      viewDocuments.addEventListener('click', ()=> this.showFilesView());
    }
    if (allClients) {
      allClients.addEventListener('click', ()=> { this.state.showArchived=false; this.state.pagination.offset=0; this.state.filters={q:'',type:'ALL',isClient:'ALL',sort:'alpha'}; this.loadClients(); });
    }
    if (viewB2B) {
      viewB2B.addEventListener('click', ()=> { this.state.pagination.offset=0; this.state.filters={q:'',type:'B2B',isClient:'ALL',sort:'alpha'}; this.loadClients(); });
    }
    if (viewB2C) {
      viewB2C.addEventListener('click', ()=> { this.state.pagination.offset=0; this.state.filters={q:'',type:'B2C',isClient:'ALL',sort:'alpha'}; this.loadClients(); });
    }
    if (onlyProspects) {
      onlyProspects.addEventListener('click', ()=> { this.state.pagination.offset=0; this.state.filters={q:'',type:'ALL',isClient:'0',sort:'alpha'}; this.loadClients(); });
    }
    if (archivedClients) {
      archivedClients.addEventListener('click', () => {
        this.state.showArchived = true;
        this.state.pagination.offset = 0;
        this.state.filters = { q: '', type: 'ALL', isClient: 'ALL', sort: 'alpha' };
        this.loadClients();
      });
    }
    if (testDb) {
      testDb.addEventListener('click', ()=> this.testDatabaseConnection());
    }
    if (importClients && csvFile) {
      importClients.addEventListener('click', () => csvFile.click());
      csvFile.addEventListener('change', () => this.importClientsCsv(csvFile));
    }
    if (exportClients) {
      exportClients.addEventListener('click', () => this.exportClientsCsv());
    }
    
    const tbody = document.getElementById('clientdb-tbody');
    if (tbody) tbody.addEventListener('click', (e)=> {
      const tr = e.target.closest('tr[data-ucid]');
      if (!tr) return;
      if (e.target.closest('[data-action="delete-client"]')) {
        e.stopPropagation();
        this.deleteClient(tr.dataset.ucid);
        return;
      }
      if (e.target.closest('[data-action="restore-client"]')) {
        e.stopPropagation();
        this.restoreClient(tr.dataset.ucid);
        return;
      }
      if (e.target.closest('[data-action="permanent-delete-client"]')) {
        e.stopPropagation();
        this.permanentlyDeleteClient(tr.dataset.ucid);
        return;
      }
      if (this.state.showArchived) return;
      this.openProfile(tr.dataset.ucid);
    });
  }

  // =============== CREATION CLIENT =================
  showCreateClientForm() {
    const existing = document.getElementById('create-client-form');
    if (existing) { existing.remove(); return; }
    const container = document.querySelector('.clientdb-container');
    const form = document.createElement('div');
    form.id = 'create-client-form';
    form.className = 'create-client-form';
    form.innerHTML = `
      <h3>Créer un nouveau client</h3>
      <div class="form-row">
        <select id="client-type">
          <option value="">Sélectionner un type de client</option>
          <option value="B2B">Entreprise (B2B)</option>
          <option value="B2C">Particulier (B2C)</option>
        </select>
        <input id="client-ucid" placeholder="Identifiant client (facultatif)" />
        <button class="btn outline" id="gen-ucid">Générer</button>
      </div>
      <div class="form-row">
        <input id="client-nom" placeholder="Nom *" required />
        <input id="client-prenom" placeholder="Prénom (B2C)" />
        <input id="client-siret" placeholder="Identifiant d'entreprise (facultatif)" />
      </div>
      <div class="form-row">
        <input id="client-mail" placeholder="Email" type="email" />
        <input id="client-tel" placeholder="Téléphone" />
      </div>
      <div class="form-row">
        <input id="client-adresse" placeholder="Adresse" style="flex:2;" />
        <select id="client-pipeline-stage">
          <option value="">Sélectionner une étape commerciale</option>
          ${this.state.pipelineStages.filter(stage => stage.enabled).map(stage =>
            `<option value="${this.escapeHTML(stage.id)}">${this.escapeHTML(stage.name)}</option>`
          ).join('')}
        </select>
      </div>
      ${this.state.pipelineError ? `<p role="alert">${this.escapeHTML(this.state.pipelineError)}</p>` : ''}
      <div class="form-row">
        <button class="btn" id="create-client-btn">Créer</button>
        <button class="btn outline" id="cancel-create">Annuler</button>
      </div>
    `;
    container.insertBefore(form, container.children[1]);
    
    document.getElementById('gen-ucid').addEventListener('click', ()=> {
      const rand = Array.from(crypto.getRandomValues(new Uint8Array(6)), b=> b.toString(16).padStart(2,'0')).join('').toUpperCase();
      document.getElementById('client-ucid').value = 'CLT-' + rand;
    });
    const cancelBtn = document.getElementById('cancel-create');
    const createBtn = document.getElementById('create-client-btn');
    
    cancelBtn.addEventListener('click', ()=> form.remove());
    createBtn.addEventListener('click', ()=> this.createClient());
  }

  async createClient() {
    const type = document.getElementById('client-type').value;
    const UC_id = document.getElementById('client-ucid').value.trim() || 'CLT-' + Array.from(crypto.getRandomValues(new Uint8Array(6)), b=>b.toString(16).padStart(2,'0')).join('').toUpperCase();
    const nom = document.getElementById('client-nom').value.trim();
    const prenom = document.getElementById('client-prenom').value.trim();
    const siret = document.getElementById('client-siret').value.trim();
    const mail = document.getElementById('client-mail').value.trim();
    const telephone = document.getElementById('client-tel').value.trim();
    const adresse = document.getElementById('client-adresse').value.trim();
    const pipelineStage = document.getElementById('client-pipeline-stage').value;
    const selectedStage = this.state.pipelineStages.find(stage => stage.id === pipelineStage && stage.enabled);
    
    if (!type) { alert('Sélectionnez un type de client'); return; }
    if (!selectedStage) { alert('Sélectionnez une étape commerciale.'); return; }
    if (!nom) { alert('Le nom du client est obligatoire.'); return; }
    if (type === 'B2C' && !prenom) { alert('Le prénom est obligatoire pour un client particulier.'); return; }
    
    try {
      const res = await this.apiFetch(this.apiBase()+'/api/clients', {
        method: 'POST', headers: {'Content-Type':'application/json'},
        body: JSON.stringify({
          type, UC_id, nom, prenom, siret, telephone, mail, adresse,
          isClient: selectedStage.isWon,
          pipelineStage: selectedStage.id
        })
      });
      if (!res.ok) { const err = await res.json(); throw new Error(err.error); }
      document.getElementById('create-client-form').remove();
      await this.loadClients();
      this.openProfile(UC_id);
    } catch (e) { alert(e.message); }
  }

  // =============== UPLOAD PDF GLOBAL =================
  showGlobalPdfUploadForm() {
    const existing = document.getElementById('global-pdf-form');
    if (existing) { existing.remove(); return; }
    const container = document.querySelector('.clientdb-container');
    const form = document.createElement('div');
    form.id = 'global-pdf-form';
    form.className = 'create-client-form';
    form.innerHTML = `
      <h3>Importer un fichier PDF</h3>
      <p style="color:#6b7280;font-size:14px;">Associez ce fichier à un client existant ou laissez-le sans association.</p>
      <div class="form-row">
        <input id="global-pdf-ref" placeholder="Référence du document *" required />
        <select id="global-pdf-type" required>
          <option value="">-- Type de document --</option>
          <option value="DEVIS">Devis</option>
          <option value="FACTURE">Facture</option>
          <option value="CONTRAT">Contrat</option>
          <option value="CAHIER_CHARGES">Cahier des charges</option>
          <option value="TECH">Document technique</option>
          <option value="AUTRE">Autre</option>
        </select>
      </div>
      <div class="form-row">
        <input type="file" id="global-pdf-file" accept=".pdf" required />
        <input id="global-pdf-ucid" placeholder="Identifiant client (facultatif)" />
        <button class="btn outline" id="list-ucids">Lister clients</button>
      </div>
      <div class="form-row">
        <button class="btn" id="upload-global-pdf">Importer le PDF</button>
        <button class="btn outline" id="cancel-global-pdf">Annuler</button>
      </div>
      <div id="clients-dropdown" style="display:none;max-height:150px;overflow-y:auto;border:1px solid #cbd5e1;border-radius:6px;margin-top:10px;">
      </div>
    `;
    container.insertBefore(form, container.children[1]);
    
    const cancelPdfBtn = document.getElementById('cancel-global-pdf');
    const uploadBtn = document.getElementById('upload-global-pdf');
    const listBtn = document.getElementById('list-ucids');
    
    cancelPdfBtn.addEventListener('click', ()=> form.remove());
    uploadBtn.addEventListener('click', ()=> this.uploadGlobalPDF());
    listBtn.addEventListener('click', ()=> this.showClientsDropdown());
  }

  async showClientsDropdown() {
    const dropdown = document.getElementById('clients-dropdown');
    if (dropdown.style.display === 'block') {
      dropdown.style.display = 'none';
      return;
    }
    
    // Charger la liste des clients
    if (this.state.clients.length === 0) {
      await this.loadClients();
    }
    
    dropdown.replaceChildren();
    if (this.state.clients.length === 0) {
      dropdown.textContent = 'Aucun client trouvé';
    } else {
      this.state.clients.forEach(client => {
        const option = document.createElement('button');
        option.type = 'button';
        option.className = 'client-dropdown-option';
        option.textContent = `${client.UC_id} - ${client.nom}${client.prenom ? ` ${client.prenom}` : ''} (${client.type})`;
        option.addEventListener('click', () => {
          document.getElementById('global-pdf-ucid').value = client.UC_id;
          dropdown.style.display = 'none';
        });
        dropdown.append(option);
      });
    }
    dropdown.style.display = 'block';
  }

  async uploadGlobalPDF() {
    const refEl = document.getElementById('global-pdf-ref');
    const typeEl = document.getElementById('global-pdf-type');
    const fileEl = document.getElementById('global-pdf-file');
    const ucidEl = document.getElementById('global-pdf-ucid');
    
    if (!refEl.value.trim() || !typeEl.value || !fileEl.files.length) { 
      alert('La référence, le type de document et le fichier sont obligatoires.');
      return; 
    }
    
    const file = fileEl.files[0];
    
    if (file.size > 8*1024*1024) { 
      alert('La taille du fichier dépasse la limite de 8 Mo.');
      return; 
    }
    if (file.type !== 'application/pdf') { 
      alert('Seuls les fichiers PDF sont acceptés.');
      return; 
    }
    
    const ucid = ucidEl.value.trim() || 'GLOBAL';
    
    try {
      const base64 = await this.readFileAsBase64(file);
      const endpoint = ucid === 'GLOBAL' ? '/api/files/global' : `/api/clients/${encodeURIComponent(ucid)}/files`;
      const res = await this.apiFetch(this.apiBase() + endpoint, {
        method: 'POST',
        headers: {'Content-Type':'application/json'},
        body: JSON.stringify({
          ref: refEl.value.trim(),
          documentType: typeEl.value,
          filename: file.name,
          mime: file.type,
          dataBase64: base64
        })
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Impossible d’importer le PDF.');
      }

      await res.json();
      document.getElementById('global-pdf-form').remove();
      alert('PDF importé avec succès.');
      if (this.state.view === 'files') await this.showFilesView();
    } catch (error) {
      alert('Erreur : ' + error.message);
    }
  }

  // =============== TEST BASE DE DONNÉES =================
  async testDatabaseConnection() {
    if (!this.apiBase()) {
      alert('Le serveur local est indisponible.');
      return;
    }
    
    try {
      const res = await this.apiFetch(this.apiBase() + '/api/health');
      const health = await res.json();
      if (!res.ok) throw new Error(health.error || `Erreur HTTP ${res.status}.`);
      const database = health.database || {};
      let message = 'Diagnostic du stockage\n\n';
      message += `Moteur : ${database.engine || 'non configuré'}\n`;
      message += `État : ${database.connected ? 'Connexion établie' : 'Indisponible'}\n`;
      if (database.error) message += `Détail : ${database.error}\n`;
      alert(message);
    } catch (e) {
      alert('Impossible de tester le stockage :\n' + e.message);
    }
  }

  async exportClientsCsv() {
    try {
      const response = await this.apiFetch(`${this.apiBase()}/api/clients/export.csv`);
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Impossible d’exporter les clients.');
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = 'clients.csv';
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      alert(error.message);
    }
  }

  async importClientsCsv(input) {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    try {
      const csv = await file.text();
      const previewResponse = await this.apiFetch(`${this.apiBase()}/api/clients/import.csv`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csv })
      });
      const preview = await previewResponse.json();
      if (!previewResponse.ok) throw new Error(preview.error || 'Impossible de vérifier le fichier CSV.');
      if (!preview.ready) {
        const issues = [
          ...preview.errors.map(item => `Ligne ${item.row} : ${item.error}`),
          ...preview.duplicates.map(item => `Ligne ${item.row} : doublon (${item.fields.join(', ')})`)
        ];
        alert(issues.join('\n') || 'Le fichier ne contient aucun client importable.');
        return;
      }
      if (!confirm(`${preview.validCount} client(s) prêt(s) à importer. Continuer ?`)) return;
      const importResponse = await this.apiFetch(`${this.apiBase()}/api/clients/import.csv`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csv, confirm: true })
      });
      const result = await importResponse.json();
      if (!importResponse.ok) throw new Error(result.error || 'Impossible d’importer les clients.');
      alert(`${result.imported} client(s) importé(s).`);
      await this.loadClients();
    } catch (error) {
      alert(error.message);
    }
  }

  // =============== VUE PROJETS =================
  async showProjectsView() {
    this.state.view = 'projects';
    try {
      const url = new URL(`${this.apiBase()}/api/projects`);
      url.searchParams.set('limit', '500');
      if (this.state.showArchivedProjects) url.searchParams.set('includeArchived', '1');
      const res = await this.apiFetch(url.toString());
      if (!res.ok) throw new Error(`Impossible de charger les projets (HTTP ${res.status}).`);
      const data = await res.json();
      this.state.projectsList = data.projects || [];
    } catch (e) {
      this.state.projectsList = [];
      alert(e.message);
    }
    this.renderProjectsView();
  }

  renderProjectsView() {
    const area = document.getElementById('content-area');
    area.innerHTML = `
      <style>
        .projects-container { padding:20px; padding-top:60px; }
        .projects-header { display:flex; justify-content:space-between; align-items:center; margin-bottom:20px; }
        .projects-header h2 { color:#1e293b; margin:0; }
        .projects-actions { display:flex; gap:10px; }
        .projects-table-wrapper { overflow:auto; border:1px solid #e2e8f0; border-radius:8px; box-shadow:0 1px 3px rgba(0,0,0,0.1); }
        .projects-table { width:100%; border-collapse:collapse; font-size:14px; background:#fff; }
        .projects-table th { background:#f8fafc; text-align:left; padding:12px 8px; font-weight:600; color:#374151; border-bottom:2px solid #e5e7eb; }
        .projects-table td { padding:10px 8px; border-bottom:1px solid #f3f4f6; }
        .projects-table tbody tr { cursor:pointer; transition:background-color 0.2s; }
        .projects-table tbody tr:hover { background:#f8fafc; }
        .projects-table tbody tr:nth-child(even) { background:#fafbfc; }
        .projects-table tbody tr:nth-child(even):hover { background:#f1f5f9; }
        .projects-empty { text-align:center; padding:40px; color:#6b7280; font-style:italic; }
        .btn { background:#667eea; color:#fff; border:none; padding:8px 14px; border-radius:6px; cursor:pointer; font-weight:500; }
        .btn.outline { background:#fff; color:#667eea; border:1px solid #667eea; }
        .btn:hover { opacity:0.9; }
        .status-badge { padding:2px 8px; border-radius:12px; font-size:12px; font-weight:600; }
        .status-client { background:#dcfce7; color:#166534; }
        .status-prospect { background:#fee2e2; color:#991b1b; }
      </style>
      <div class="projects-container">
        <div class="projects-header">
          <h2>Vue Projets Globale (${this.state.projectsList.length})</h2>
          <div class="projects-actions">
            <button class="btn outline" id="back-clients">← Retour Clients</button>
            <button class="btn outline" id="toggle-archived-projects">${this.state.showArchivedProjects ? 'Masquer les projets archivés' : 'Afficher les projets archivés'}</button>
            <button class="btn" id="refresh-projects">Rafraîchir</button>
          </div>
        </div>
        ${this.state.projectsList.length > 0 ? `
        <div class="projects-table-wrapper">
          <table class="projects-table">
            <thead>
              <tr><th>Projet</th><th>Client</th><th>Type</th><th>Statut</th><th>Devis</th><th>Contrat</th><th>Tech</th><th>Fini le</th><th>Actions</th></tr>
            </thead>
            <tbody>
              ${this.state.projectsList.map(p=> `
                <tr data-ucid="${this.escapeHTML(p.UC_id)}" data-project-id="${this.escapeHTML(p.id)}">
                  <td><strong>${this.escapeHTML(p.projectName)}</strong></td>
                  <td>${this.escapeHTML(p.clientName || p.UC_id)}</td>
                  <td>${this.escapeHTML(p.clientType)}</td>
                  <td><span class="status-badge ${Number(p.status)===1?'status-client':'status-prospect'}">${this.escapeHTML(p.statusLabel)}</span></td>
                  <td>${this.escapeHTML(p.devisRef || '-')}</td>
                  <td>${this.escapeHTML(p.contratRef || '-')}</td>
                  <td>${this.escapeHTML(p.techRef || '-')}</td>
                  <td>${this.escapeHTML(p.finishedDate ? new Date(p.finishedDate).toLocaleDateString(window.crmPreferences.locale()) : '-')}</td>
                  <td>${p.archivedAt
                    ? '<button class="btn outline" data-action="restore-project">Restaurer</button>'
                    : '<button class="btn outline" data-action="archive-project">Archiver</button>'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        ` : `
        <div class="projects-empty">
          <h3>Aucun projet trouvé</h3>
          <p>Les projets apparaîtront ici une fois créés dans les profils clients.</p>
        </div>
        `}
      </div>
    `;
    document.getElementById('back-clients').addEventListener('click', ()=> { this.state.view='list'; this.renderListLayout(); this.loadClients(); });
    document.getElementById('refresh-projects').addEventListener('click', ()=> this.showProjectsView());
    document.getElementById('toggle-archived-projects').addEventListener('click', () => {
      this.state.showArchivedProjects = !this.state.showArchivedProjects;
      this.showProjectsView();
    });
    const tbody = document.querySelector('.projects-table tbody');
    if (tbody) tbody.addEventListener('click', (e)=> {
      const tr = e.target.closest('tr[data-ucid]');
      if (!tr) return;
      const button = e.target.closest('button[data-action]');
      if (button) {
        e.stopPropagation();
        if (button.dataset.action === 'archive-project') this.archiveProject(tr.dataset.projectId);
        if (button.dataset.action === 'restore-project') this.restoreProject(tr.dataset.projectId);
        return;
      }
      this.openProfile(tr.getAttribute('data-ucid'));
    });
  }

  async archiveProject(id) {
    if (!confirm('Archiver ce projet ?')) return;
    try {
      const response = await this.apiFetch(`${this.apiBase()}/api/projects/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (!response.ok) throw new Error('Impossible d’archiver le projet.');
      await this.showProjectsView();
    } catch (error) {
      alert(error.message);
    }
  }

  async restoreProject(id) {
    try {
      const response = await this.apiFetch(`${this.apiBase()}/api/projects/${encodeURIComponent(id)}/restore`, { method: 'POST' });
      if (!response.ok) throw new Error('Impossible de restaurer le projet.');
      await this.showProjectsView();
    } catch (error) {
      alert(error.message);
    }
  }

  // =============== VUE DOCUMENTS GLOBALE =================
  async showDocumentsView() {
    this.state.view = 'documents';
    try {
      const res = await this.apiFetch(this.apiBase()+'/api/documents/all');
      if (!res.ok) throw new Error(`Impossible de charger les documents (HTTP ${res.status}).`);
      const data = await res.json();
      this.state.documentsList = data.documents || [];
    } catch (e) {
      this.state.documentsList = [];
      alert(e.message);
    }
    this.renderDocumentsView();
  }

  renderDocumentsView() {
    const area = document.getElementById('content-area');
    area.innerHTML = `
      <style>
        .documents-container { padding:20px; padding-top:60px; }
        .documents-header { display:flex; justify-content:space-between; align-items:center; margin-bottom:20px; }
        .documents-header h2 { color:#1e293b; margin:0; }
        .documents-actions { display:flex; gap:10px; }
        .documents-table-wrapper { overflow:auto; border:1px solid #e2e8f0; border-radius:8px; box-shadow:0 1px 3px rgba(0,0,0,0.1); }
        .documents-table { width:100%; border-collapse:collapse; font-size:14px; background:#fff; }
        .documents-table th { background:#f8fafc; text-align:left; padding:12px 8px; font-weight:600; color:#374151; border-bottom:2px solid #e5e7eb; }
        .documents-table td { padding:10px 8px; border-bottom:1px solid #f3f4f6; }
        .documents-table tbody tr { cursor:pointer; transition:background-color 0.2s; }
        .documents-table tbody tr:hover { background:#f8fafc; }
        .documents-table tbody tr:nth-child(even) { background:#fafbfc; }
        .documents-table tbody tr:nth-child(even):hover { background:#f1f5f9; }
        .documents-empty { text-align:center; padding:40px; color:#6b7280; font-style:italic; }
        .btn { background:#667eea; color:#fff; border:none; padding:8px 14px; border-radius:6px; cursor:pointer; font-weight:500; }
        .btn.outline { background:#fff; color:#667eea; border:1px solid #667eea; }
        .btn:hover { opacity:0.9; }
        .doc-type-badge { padding:2px 8px; border-radius:12px; font-size:11px; font-weight:600; }
        .doc-devis { background:#ddd6fe; color:#5b21b6; }
        .doc-contrat { background:#dcfce7; color:#166534; }
        .doc-facture { background:#fef3c7; color:#92400e; }
        .doc-tech { background:#dbeafe; color:#1e40af; }
        .doc-autre { background:#f3f4f6; color:#374151; }
      </style>
      <div class="documents-container">
        <div class="documents-header">
          <h2>Tous les Documents Référencés (${this.state.documentsList.length})</h2>
          <div class="documents-actions">
            <button class="btn outline" id="back-clients">← Retour Clients</button>
            <button class="btn" id="refresh-documents">Rafraîchir</button>
          </div>
        </div>
        ${this.state.documentsList.length > 0 ? `
        <div class="documents-table-wrapper">
          <table class="documents-table">
            <thead>
              <tr><th>Type</th><th>Référence</th><th>Client</th><th>Identifiant</th><th>Actions</th></tr>
            </thead>
            <tbody>
              ${this.state.documentsList.map(d=> `
                <tr data-ucid="${this.escapeHTML(d.UC_id)}" data-docid="${this.escapeHTML(d.id)}">
                  <td><span class="doc-type-badge doc-${this.escapeHTML(String(d.type).toLowerCase())}">${this.escapeHTML(d.type)}</span></td>
                  <td><strong>${this.escapeHTML(d.ref)}</strong></td>
                  <td>${this.escapeHTML(d.clientName || 'Client introuvable')}</td>
                  <td>${this.escapeHTML(d.UC_id)}</td>
                  <td>
                    <button class="btn outline" data-action="open-client">Consulter le client</button>
                    <button class="btn outline" data-action="delete-document">Supprimer</button>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        ` : `
        <div class="documents-empty">
          <h3>Aucun document référencé</h3>
          <p>Les références de documents apparaîtront ici une fois ajoutées dans les profils clients.</p>
        </div>
        `}
      </div>
    `;
    document.getElementById('back-clients').addEventListener('click', ()=> { this.state.view='list'; this.renderListLayout(); this.loadClients(); });
    document.getElementById('refresh-documents').addEventListener('click', ()=> this.showDocumentsView());
    const documentsBody = document.querySelector('.documents-table tbody');
    if (documentsBody) documentsBody.addEventListener('click', event => {
      const button = event.target.closest('button[data-action]');
      const row = button && button.closest('tr');
      if (!button || !row) return;
      if (button.dataset.action === 'open-client') this.openProfile(row.dataset.ucid);
      if (button.dataset.action === 'delete-document') this.deleteDocument(row.dataset.docid);
    });
  }

  // =============== VUE FICHIERS PDF GLOBALE =================
  async showFilesView() {
    this.state.view = 'files';
    try {
      const filesRes = await this.apiFetch(this.apiBase()+'/api/files/all');
      if (!filesRes.ok) throw new Error(`Impossible de charger les fichiers (HTTP ${filesRes.status}).`);
      const filesData = await filesRes.json();
      const docsRes = await this.apiFetch(this.apiBase()+'/api/documents/all');
      if (!docsRes.ok) throw new Error(`Impossible de charger les références (HTTP ${docsRes.status}).`);
      const docsData = await docsRes.json();
      this.state.filesList = filesData.files || [];
      this.state.documentsList = docsData.documents || [];
    } catch (e) { 
      this.state.filesList = [];
      this.state.documentsList = [];
      alert(e.message);
    }
    this.renderFilesView();
  }

  renderFilesView() {
    const area = document.getElementById('content-area');
    area.innerHTML = `
      <style>
        .files-container { padding:20px; padding-top:60px; }
        .files-header { display:flex; justify-content:space-between; align-items:center; margin-bottom:20px; }
        .files-header h2 { color:#1e293b; margin:0; }
        .files-actions { display:flex; gap:10px; }
        .files-table-wrapper { overflow:auto; border:1px solid #e2e8f0; border-radius:8px; box-shadow:0 1px 3px rgba(0,0,0,0.1); }
        .files-table { width:100%; border-collapse:collapse; font-size:14px; background:#fff; }
        .files-table th { background:#f8fafc; text-align:left; padding:12px 8px; font-weight:600; color:#374151; border-bottom:2px solid #e5e7eb; }
        .files-table td { padding:10px 8px; border-bottom:1px solid #f3f4f6; }
        .files-table tbody tr { cursor:pointer; transition:background-color 0.2s; }
        .files-table tbody tr:hover { background:#f8fafc; }
        .files-table tbody tr:nth-child(even) { background:#fafbfc; }
        .files-table tbody tr:nth-child(even):hover { background:#f1f5f9; }
        .files-empty { text-align:center; padding:40px; color:#6b7280; font-style:italic; }
        .btn { background:#667eea; color:#fff; border:none; padding:8px 14px; border-radius:6px; cursor:pointer; font-weight:500; }
        .btn.outline { background:#fff; color:#667eea; border:1px solid #667eea; }
        .btn:hover { opacity:0.9; }
        .file-size { color:#6b7280; font-size:12px; }
        .doc-type-badge { padding:2px 8px; border-radius:12px; font-size:11px; font-weight:600; }
        .doc-devis { background:#ddd6fe; color:#5b21b6; }
        .doc-contrat { background:#dcfce7; color:#166534; }
        .doc-facture { background:#fef3c7; color:#92400e; }
        .doc-cahier-charges { background:#fecaca; color:#991b1b; }
        .doc-tech { background:#dbeafe; color:#1e40af; }
        .doc-autre { background:#f3f4f6; color:#374151; }
      </style>
      <div class="files-container">
        <div class="files-header">
          <h2>Documents PDF (${this.state.filesList.length})</h2>
          <div class="files-actions">
            <button class="btn outline" id="back-clients">Retour aux clients</button>
            <button class="btn" id="refresh-files">Rafraîchir</button>
          </div>
        </div>
        
        <h3 style="margin:20px 0 10px 0;color:#374151;">Fichiers PDF enregistrés (${this.state.filesList.length})</h3>
        ${this.state.filesList.length > 0 ? `
        <div class="files-table-wrapper">
          <table class="files-table">
            <thead>
              <tr><th>Type</th><th>Référence</th><th>Nom fichier</th><th>Client</th><th>Taille</th><th>Date</th><th>Actions</th></tr>
            </thead>
            <tbody>
              ${this.state.filesList.map(f=> `
                <tr data-ucid="${this.escapeHTML(f.UC_id)}" data-fileref="${this.escapeHTML(f.ref)}" data-filename="${this.escapeHTML(f.filename)}">
                  <td><span class="doc-type-badge doc-${this.escapeHTML((f.document_type || 'pdf').toLowerCase().replace('_', '-'))}">${this.escapeHTML(f.document_type || 'PDF')}</span></td>
                  <td><strong>${this.escapeHTML(f.ref)}</strong></td>
                  <td>${this.escapeHTML(f.filename)}</td>
                  <td>${this.escapeHTML(f.clientName || f.UC_id)}</td>
                  <td class="file-size">${this.escapeHTML((f.size/1024).toFixed(1))} Ko</td>
                  <td>${this.escapeHTML(new Date(f.createdAt).toLocaleDateString(window.crmPreferences.locale()))}</td>
                  <td>
                    <button class="btn outline" data-action="view-file">Consulter le PDF</button>
                    <button class="btn outline" data-action="download-file">Télécharger</button>
                    <button class="btn outline" data-action="open-client">Consulter le client</button>
                    <button class="btn outline" data-action="delete-file">Supprimer</button>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        ` : `
        <div class="files-empty">
          <h3>Aucun fichier PDF trouvé</h3>
          <p>Utilisez le bouton « Importer un PDF » pour ajouter vos premiers documents.</p>
        </div>
        `}
      </div>
    `;
    document.getElementById('back-clients').addEventListener('click', ()=> { this.state.view='list'; this.renderListLayout(); this.loadClients(); });
    document.getElementById('refresh-files').addEventListener('click', ()=> this.showFilesView());
    const filesBody = document.querySelector('.files-table tbody');
    if (filesBody) filesBody.addEventListener('click', event => {
      const button = event.target.closest('button[data-action]');
      const row = button && button.closest('tr');
      if (!button || !row) return;
      const ref = row.dataset.fileref;
      if (button.dataset.action === 'view-file') this.viewPDF(ref);
      if (button.dataset.action === 'download-file') this.downloadPDF(ref, row.dataset.filename);
      if (button.dataset.action === 'open-client' && row.dataset.ucid !== 'GLOBAL') this.openProfile(row.dataset.ucid);
      if (button.dataset.action === 'delete-file' && confirm('Supprimer ce fichier ?')) this.deleteFile(ref);
    });
  }

  // =============== FONCTIONS DE SUPPRESSION =================
  async deleteDocument(docId) {
    if (!confirm('Supprimer cette référence document ?')) return;
    try {
      const res = await this.apiFetch(this.apiBase()+`/api/documents/${docId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Erreur suppression document');
      await this.showDocumentsView(); // Refresh
    } catch (e) { alert(e.message); }
  }

  async deleteFile(fileRef) {
    if (!confirm('Supprimer ce fichier PDF définitivement ?')) return;
    try {
      const res = await this.apiFetch(this.apiBase()+`/api/files/${encodeURIComponent(fileRef)}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Erreur suppression fichier');
      await this.showFilesView(); // Refresh
    } catch (e) { alert(e.message); }
  }

  async deleteClient(ucid) {
    try {
      const preview = await this.apiFetch(this.apiBase() + `/api/clients/${encodeURIComponent(ucid)}?dryRun=1`);
      if (!preview.ok) throw new Error('Impossible de vérifier les éléments associés au client.');
      const counts = (await preview.json()).toDelete;
      const details = counts
        ? `\n\nLes données associées seront conservées : ${counts.projects} projet(s), ${counts.documentReferences} référence(s) documentaire(s), ${counts.files} fichier(s).`
        : '';
      if (!confirm(`Archiver ce client ? Il pourra être restauré ultérieurement.${details}`)) return;
      const res = await this.apiFetch(this.apiBase() + `/api/clients/${encodeURIComponent(ucid)}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Impossible d’archiver le client.');
      alert('Client archivé.');
      await this.loadClients();
    } catch (e) {
      alert(`Erreur : ${e.message}`);
    }
  }

  async restoreClient(ucid) {
    try {
      const res = await this.apiFetch(this.apiBase() + `/api/clients/${encodeURIComponent(ucid)}/restore`, { method: 'POST' });
      if (!res.ok) throw new Error('Impossible de restaurer le client.');
      await this.loadClients();
    } catch (e) {
      alert(`Erreur : ${e.message}`);
    }
  }

  async permanentlyDeleteClient(ucid) {
    if (!confirm('Cette opération effacera définitivement le client, ses projets, documents et fichiers. Exportez vos données avant de continuer.')) return;
    if (prompt(`Pour confirmer, saisissez l’identifiant du client : ${ucid}`) !== ucid) return;
    try {
      const res = await this.apiFetch(this.apiBase() + `/api/clients/${encodeURIComponent(ucid)}/permanent`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmation: ucid })
      });
      if (!res.ok) throw new Error('Impossible d’effacer définitivement le client.');
      await this.loadClients();
    } catch (e) {
      alert(`Erreur : ${e.message}`);
    }
  }

  // =============== PROFILE VIEW =================
  async openProfile(ucId) {
    if (!this.apiBase()) return;
    this.state.view = 'profile';
    this.state.activeClient = ucId;
    await this.loadFullProfile(ucId);
    this.renderProfile();
  }

  async loadFullProfile(ucId) {
    this.state.error = null;
    try {
      const res = await this.apiFetch(this.apiBase()+`/api/clients/${encodeURIComponent(ucId)}/full`);
      if (!res.ok) throw new Error('Impossible de charger le profil');
      const data = await res.json();
      const filesRes = await this.apiFetch(this.apiBase()+`/api/clients/${encodeURIComponent(ucId)}/files`);
      if (!filesRes.ok) throw new Error('Impossible de charger les fichiers du client.');
      const filesData = await filesRes.json();
      const [tasksRes, activitiesRes, savedDocumentsRes] = await Promise.all([
        this.apiFetch(this.apiBase()+`/api/tasks?clientId=${encodeURIComponent(ucId)}`),
        this.apiFetch(this.apiBase()+`/api/activities?clientId=${encodeURIComponent(ucId)}`),
        this.apiFetch(this.apiBase()+`/api/documents?clientId=${encodeURIComponent(ucId)}`)
      ]);
      if (!tasksRes.ok || !activitiesRes.ok || !savedDocumentsRes.ok) {
        throw new Error('Impossible de charger les activités, tâches et documents.');
      }
      const [tasksData, activitiesData, savedDocumentsData] = await Promise.all([
        tasksRes.json(), activitiesRes.json(), savedDocumentsRes.json()
      ]);
      this.state.profile = {
        ...data,
        files: filesData.files || [],
        tasks: tasksData.tasks || [],
        activities: activitiesData.activities || [],
        savedDocuments: savedDocumentsData.documents || []
      };
    } catch (e) {
      this.state.error = e.message;
      this.state.profile = { client: null, documents: [], savedDocuments: [], projects: [], files: [], tasks: [], activities: [] };
    }
  }

  renderProfile() {
    const area = document.getElementById('content-area');
    const { client, documents, projects, files } = this.state.profile;
    if (!client) {
      area.textContent = this.state.error || 'Client introuvable.';
      return;
    }
    area.innerHTML = `
      <style>
        .profile-container { padding: 20px; padding-top: 60px; background: #f8fafc; min-height: 100vh; }
        .profile-nav { margin-bottom: 20px; }
        .profile-nav .btn { background: #6366f1; color: white; border: none; padding: 10px 20px; border-radius: 8px; cursor: pointer; font-weight: 500; text-decoration: none; display: inline-flex; align-items: center; gap: 8px; }
        .profile-nav .btn:hover { background: #4f46e5; }
        .profile-card { background: white; border-radius: 12px; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.05); overflow: hidden; margin-bottom: 20px; }
        .profile-header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; }
        .profile-title { display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px; }
        .profile-title h1 { margin: 0; font-size: 28px; font-weight: 600; }
        .profile-title .status-badge { background: rgba(255,255,255,0.2); color: white; padding: 6px 16px; border-radius: 20px; font-size: 14px; font-weight: 500; }
        .profile-title .status-badge.client { background: rgba(34, 197, 94, 0.8); }
        .profile-title .status-badge.prospect { background: rgba(239, 68, 68, 0.8); }
        .profile-meta { display: flex; gap: 20px; font-size: 14px; opacity: 0.9; }
        .tabs { display: flex; background: white; border-bottom: 2px solid #e5e7eb; }
        .tab-btn { background: transparent; border: none; padding: 15px 25px; cursor: pointer; font-weight: 500; font-size: 15px; color: #6b7280; border-bottom: 3px solid transparent; transition: all 0.2s; }
        .tab-btn:hover { color: #4f46e5; background: #f8fafc; }
        .tab-btn.active { color: #4f46e5; border-bottom-color: #4f46e5; background: #f8fafc; }
        .tab-content { background: white; padding: 30px; }
        .section { margin-bottom: 30px; }
        .section h3 { color: #1f2937; margin-bottom: 20px; font-size: 20px; font-weight: 600; }
        .info-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 20px; margin-bottom: 30px; }
        .info-item { padding: 15px; background: #f8fafc; border-radius: 8px; border-left: 4px solid #6366f1; }
        .info-item label { display: block; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 5px; }
        .info-item value { display: block; font-size: 16px; font-weight: 500; color: #1f2937; }
        .actions-bar { display: flex; gap: 15px; padding: 20px; background: #f1f5f9; border-radius: 8px; justify-content: center; }
        .btn { background: #6366f1; color: white; border: none; padding: 10px 20px; border-radius: 8px; cursor: pointer; font-weight: 500; transition: all 0.2s; display: inline-flex; align-items: center; gap: 8px; }
        .btn:hover { background: #4f46e5; transform: translateY(-1px); }
        .btn.outline { background: white; color: #6366f1; border: 2px solid #6366f1; }
        .btn.outline:hover { background: #6366f1; color: white; }
        .btn.danger { background: #ef4444; }
        .btn.danger:hover { background: #dc2626; }
        .doc-list, .proj-list { background: #f8fafc; border: 1px solid #e5e7eb; border-radius: 8px; padding: 15px; }
        .doc-item, .proj-item { padding: 12px; border-bottom: 1px solid #e5e7eb; display: flex; justify-content: space-between; align-items: center; }
        .doc-item:last-child, .proj-item:last-child { border-bottom: none; }
        .empty { text-align: center; padding: 40px; color: #6b7280; font-style: italic; }
        .inline-form { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 20px; padding: 20px; background: #f1f5f9; border-radius: 8px; }
        .inline-form input, .inline-form select { padding: 10px; border: 2px solid #e5e7eb; border-radius: 6px; font-size: 14px; }
        .inline-form input:focus, .inline-form select:focus { outline: none; border-color: #6366f1; }
        #draft-document-form > label, #draft-document-form > input, #draft-document-form > select, #draft-document-form > textarea, #draft-lines, #draft-document-form > .form-row { flex: 1 1 100%; }
        #draft-document-form textarea { min-height: 90px; padding: 10px; border: 2px solid #e5e7eb; border-radius: 6px; font: inherit; }
        .draft-line { flex: 1 1 100%; min-width: 0; border: 1px solid #cbd5e1; border-radius: 6px; padding: 14px; }
        .draft-line label { display: block; margin: 8px 0 4px; font-weight: 600; }
        .draft-line input { box-sizing: border-box; max-width: 100%; }
        #draft-document-form .form-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
        .file-item { display: flex; justify-content: space-between; align-items: center; padding: 15px; border-bottom: 1px solid #e5e7eb; }
        .file-item:last-child { border-bottom: none; }
        .file-info { flex: 1; }
        .file-actions { display: flex; gap: 8px; }
        .file-actions .btn { padding: 6px 12px; font-size: 12px; }
        .doc-type-badge { padding:4px 10px; border-radius:12px; font-size:11px; font-weight:600; }
        .doc-devis { background:#ddd6fe; color:#5b21b6; }
        .doc-contrat { background:#dcfce7; color:#166534; }
        .doc-facture { background:#fef3c7; color:#92400e; }
        .doc-tech { background:#dbeafe; color:#1e40af; }
        .doc-autre { background:#f3f4f6; color:#374151; }
        .status-progress { background:#fef3c7; color:#92400e; }
      </style>
      <div class="profile-container">
        <div class="profile-nav">
          <button class="btn" id="back-list">Retour à la liste</button>
        </div>
        
        <div class="profile-card">
          <div class="profile-header">
            <div class="profile-title">
              <h1>${this.escapeHTML(client.nom)}${client.prenom?' '+this.escapeHTML(client.prenom):''}</h1>
              <span class="status-badge ${client.isClient ? 'client' : 'prospect'}">${client.isClient ? 'Client' : 'Prospect'}</span>
            </div>
            <div class="profile-meta">
              <span>Identifiant : ${this.escapeHTML(client.UC_id)}</span>
              <span>Type : ${this.escapeHTML(client.type)}</span>
              <span>${documents.length} documents • ${projects.length} projets • ${files.length} fichiers</span>
            </div>
          </div>
          
          <div class="tabs">
            ${this.tabButton('infos','Informations')}
            ${this.tabButton('contacts','Contacts et adresses')}
            ${this.tabButton('documents','Documents')}
            ${this.tabButton('projects','Projets')}
            ${this.tabButton('activity','Activités et tâches')}
            ${this.tabButton('full','Vue d’ensemble')}
          </div>
          
          <div class="tab-content" id="tab-content"></div>
        </div>
      </div>
    `;
    document.getElementById('back-list').addEventListener('click', ()=> { this.state.view='list'; this.renderListLayout(); this.loadClients(); });
    this.renderActiveTab();
  }

  tabButton(key,label) { return `<button class="tab-btn ${this.state.activeTab===key?'active':''}" data-tab="${key}">${label}</button>`; }

  renderActiveTab() {
    const container = document.getElementById('tab-content');
    if (!container) return;
    const {
      client, documents, savedDocuments = [], projects, files, tasks = [], activities = [],
    } = this.state.profile;
    const contacts = client?.contacts || [];
    const addresses = client?.addresses || [];
    const pipelineStages = this.state.pipelineStages || [];
    const draft = this.state.editingDocument || {};
    const defaultTaxRate = window.crmPreferences.defaultTaxRate();
    const draftLines = draft.lines?.length ? draft.lines : [
      { description: '', quantity: 1, unit: 'unité', unitPriceMinor: 0, discountPercent: 0, taxPercent: defaultTaxRate }
    ];
    let html = '';
    if (this.state.activeTab === 'infos') {
      html = `
        <div class="section">
          <h3>Informations du ${client.type === 'B2B' ? 'client entreprise' : 'client particulier'}</h3>
          
          <div class="info-grid ${this.state.editMode ? 'edit-mode' : ''}">
            <div class="info-item">
              <label>Nom${client.type === 'B2B' ? ' de l\'entreprise' : ''}</label>
              ${this.state.editMode ? 
                `<input type="text" id="edit-nom" value="${this.escapeHTML(client.nom || '')}" class="edit-field" required />` :
                `<value>${this.escapeHTML(client.nom)}</value>`
             
              }
            </div>
            
            ${client.type === 'B2C' || this.state.editMode ? `
            <div class="info-item">
              <label>Prénom</label>
              ${this.state.editMode ? 
                `<input type="text" id="edit-prenom" value="${this.escapeHTML(client.prenom || '')}" class="edit-field" ${client.type === 'B2C' ? 'required' : ''} />` :
                `<value>${this.escapeHTML(client.prenom || 'Non renseigné')}</value>`
              }
            </div>
            ` : ''}
            
            ${client.type === 'B2B' || this.state.editMode ? `
            <div class="info-item">
              <label>Identifiant d'entreprise</label>
              ${this.state.editMode ? 
                `<input type="text" id="edit-siret" value="${this.escapeHTML(client.siret || '')}" class="edit-field" />` :
                `<value>${this.escapeHTML(client.siret || 'Non renseigné')}</value>`
              }
            </div>
            ` : ''}
            
            <div class="info-item">
              <label>Téléphone</label>
              ${this.state.editMode ? 
                `<input type="tel" id="edit-tel" value="${this.escapeHTML(client.telephone || '')}" class="edit-field" />` :
                `<value>${this.escapeHTML(client.telephone || 'Non renseigné')}</value>`
              }
            </div>
            
            <div class="info-item">
              <label>Email</label>
              ${this.state.editMode ? 
                `<input type="email" id="edit-mail" value="${this.escapeHTML(client.mail || '')}" class="edit-field" />` :
                `<value>${this.escapeHTML(client.mail || 'Non renseigné')}</value>`
              }
            </div>
            
            <div class="info-item" style="grid-column: 1 / -1;">
              <label>Adresse</label>
              ${this.state.editMode ? 
                `<textarea id="edit-adresse" class="edit-field edit-textarea" rows="2" placeholder="Adresse complète">${this.escapeHTML(client.adresse || '')}</textarea>` :
                `<value>${this.escapeHTML(client.adresse || 'Non renseignée')}</value>`
              }
            </div>
          </div>

          <div class="inline-form">
            <label for="profile-pipeline-stage">Étape commerciale</label>
            <select id="profile-pipeline-stage">
              ${pipelineStages.filter(stage => stage.enabled).map(stage =>
                `<option value="${this.escapeHTML(stage.id)}" ${stage.id === client.pipelineStage ? 'selected' : ''}>${this.escapeHTML(stage.name)}</option>`
              ).join('')}
            </select>
            <button class="btn outline" id="save-pipeline-stage">Mettre à jour l’étape</button>
          </div>

          <div class="actions-bar">
            ${!this.state.editMode ? `
              <button class="btn outline" id="toggle-status">
                ${client.isClient ? 'Passer en prospect' : 'Marquer comme client'}
              </button>
              <button class="btn" id="refresh-profile">Actualiser les données</button>
              <button class="btn outline" id="edit-client">Modifier les informations</button>
            ` : `
              <button class="btn" id="save-changes">Appliquer les modifications</button>
              <button class="btn outline" id="cancel-edit">Annuler les modifications</button>
            `}
          </div>
        </div>`;
    } else if (this.state.activeTab === 'contacts') {
      html = `
        <div class="section">
          <h3>Contacts (${contacts.length})</h3>
          <div class="doc-list">
            ${contacts.length ? contacts.map(contact => `
              <div class="doc-item">
                <div><strong>${this.escapeHTML(`${contact.firstName || ''} ${contact.lastName || ''}`.trim())}</strong>
                  ${contact.isPrimary ? '<span class="status-badge status-client">Principal</span>' : ''}
                  <small>${this.escapeHTML(contact.role || '')} · ${this.escapeHTML(contact.email || '')} · ${this.escapeHTML(contact.phone || '')}</small>
                </div>
                <button class="btn danger" data-action="delete-contact" data-contact-id="${this.escapeHTML(contact.id)}">Supprimer</button>
              </div>
            `).join('') : '<div class="empty">Aucun contact secondaire enregistré.</div>'}
          </div>
          <div class="inline-form">
            <input id="contact-first-name" placeholder="Prénom">
            <input id="contact-last-name" placeholder="Nom">
            <input id="contact-role" placeholder="Fonction">
            <input id="contact-email" type="email" placeholder="E-mail">
            <input id="contact-phone" type="tel" placeholder="Téléphone">
            <label><input id="contact-primary" type="checkbox"> Contact principal</label>
            <button class="btn" id="add-contact">Ajouter un contact</button>
          </div>
          <h3>Adresses (${addresses.length})</h3>
          <div class="doc-list">
            ${addresses.length ? addresses.map(address => `
              <div class="doc-item">
                <div><strong>${this.escapeHTML(address.label || address.street)}</strong>
                  ${address.isPrimary ? '<span class="status-badge status-client">Principale</span>' : ''}
                  <small>${this.escapeHTML([address.street, address.postalCode, address.city, address.countryCode].filter(Boolean).join(' · '))}</small>
                </div>
                <button class="btn danger" data-action="delete-address" data-address-id="${this.escapeHTML(address.id)}">Supprimer</button>
              </div>
            `).join('') : '<div class="empty">Aucune adresse enregistrée.</div>'}
          </div>
          <div class="inline-form">
            <input id="address-label" placeholder="Libellé">
            <input id="address-street" placeholder="Adresse">
            <input id="address-postal-code" placeholder="Code postal">
            <input id="address-city" placeholder="Ville">
            <input id="address-country-code" placeholder="Code pays (ISO)">
            <label><input id="address-primary" type="checkbox"> Adresse principale</label>
            <button class="btn" id="add-address">Ajouter une adresse</button>
          </div>
        </div>`;
    } else if (this.state.activeTab === 'documents') {
      html = `
        <div class="section">
          <h3>Références des documents (${documents.length})</h3>
          <div class="doc-list">
            ${documents.length? documents.map(d=> `
              <div class="doc-item">
                <div>
                  <span class="doc-type-badge doc-${this.escapeHTML(String(d.type).toLowerCase())}">${this.escapeHTML(d.type)}</span>
                  <strong>${this.escapeHTML(d.ref)}</strong>
                </div>
              </div>
            `).join('') : '<div class="empty">Aucune référence de document<br><small>Ajoutez des références pour organiser vos documents.</small></div>'}
          </div>
          
          <div class="inline-form" id="doc-form">
            <select id="new-doc-type">
              <option value="">Sélectionner le type</option>
              <option value="DEVIS">Devis</option>
              <option value="CONTRAT">Contrat</option>
              <option value="FACTURE">Facture</option>
              <option value="TECH">Document technique</option>
              <option value="AUTRE">Autre</option>
            </select>
            <input id="new-doc-ref" placeholder="Référence du document" />
            <button class="btn" id="add-doc">Ajouter la référence</button>
          </div>

          <h3 style="margin-top:30px;">Brouillons enregistrés (${savedDocuments.length})</h3>
          <div class="doc-list">
            ${savedDocuments.length ? savedDocuments.map(document => `
              <div class="doc-item">
                <div>
                  <strong>${this.escapeHTML(document.payload?.title || document.type)}</strong>
                  <small>${this.escapeHTML(document.type)} · ${document.status === 'paid' ? 'Payée' : document.status === 'issued' ? 'Émise' : 'Brouillon'}
                    ${document.number ? ` · ${this.escapeHTML(document.number)}` : ''}
                    · v${this.escapeHTML(document.version)}</small>
                </div>
                <div class="file-actions">
                  ${document.status === 'draft' ? `
                    <button class="btn outline" data-action="edit-draft" data-document-id="${this.escapeHTML(document.id)}">Reprendre</button>
                    <button class="btn" data-action="issue-draft" data-document-id="${this.escapeHTML(document.id)}">Émettre</button>
                  ` : ''}
                  ${document.type === 'invoice' && document.status === 'issued'
                    ? `<button class="btn outline" data-action="add-payment" data-document-id="${this.escapeHTML(document.id)}">Enregistrer un paiement</button>`
                    : ''}
                  ${document.type === 'invoice' && ['issued', 'paid'].includes(document.status)
                    ? `<button class="btn outline" data-action="credit-note" data-document-id="${this.escapeHTML(document.id)}">Créer un avoir</button>` : ''}
                </div>
              </div>
            `).join('') : '<div class="empty">Aucun brouillon enregistré.</div>'}
          </div>

          <div class="inline-form" id="draft-document-form">
            <h4>${draft.id ? 'Modifier le brouillon' : 'Nouveau brouillon'}</h4>
            <label for="draft-document-type">Type de document</label>
            <select id="draft-document-type">
              <option value="quote" ${draft.type === 'quote' ? 'selected' : ''}>Devis</option>
              <option value="invoice" ${draft.type === 'invoice' ? 'selected' : ''}>Facture</option>
              <option value="credit_note" ${draft.type === 'credit_note' ? 'selected' : ''}>Avoir</option>
              <option value="contract" ${draft.type === 'contract' ? 'selected' : ''}>Contrat</option>
              <option value="specification" ${draft.type === 'specification' ? 'selected' : ''}>Cahier des charges</option>
            </select>
            <label for="draft-project">Projet associé (facultatif)</label>
            <select id="draft-project">
              <option value="">Aucun projet</option>
              ${projects.map(project => `<option value="${this.escapeHTML(project.id)}" ${project.id === draft.projectId ? 'selected' : ''}>${this.escapeHTML(project.projectName)}</option>`).join('')}
            </select>
            <label for="draft-title">Titre</label>
            <input id="draft-title" maxlength="255" value="${this.escapeHTML(draft.payload?.title || '')}" />
            <label for="draft-notes">Notes</label>
            <textarea id="draft-notes" maxlength="20000">${this.escapeHTML(draft.payload?.notes || '')}</textarea>
            <label for="draft-jurisdiction">Juridiction</label>
            <input id="draft-jurisdiction" maxlength="2" value="${this.escapeHTML(draft.jurisdiction || 'FR')}" />
            <label for="draft-currency">Devise (code ISO)</label>
            <input id="draft-currency" maxlength="3" value="${this.escapeHTML(draft.currency || window.crmPreferences.currency())}" />
            <label for="draft-issue-date">Date du document</label>
            <input id="draft-issue-date" type="date" value="${this.escapeHTML(draft.issueDate || '')}" />
            <label for="draft-due-date">Date d’échéance</label>
            <input id="draft-due-date" type="date" value="${this.escapeHTML(draft.dueDate || '')}" />
            <div id="draft-lines">
              ${draftLines.map((line, index) => `
                <fieldset class="draft-line" data-line-index="${index}">
                  <legend>Ligne ${index + 1}</legend>
                  <label for="draft-line-description-${index}">Description</label>
                  <input id="draft-line-description-${index}" class="draft-line-description" maxlength="2000" value="${this.escapeHTML(line.description || '')}" />
                  <div class="form-row">
                    <label for="draft-line-quantity-${index}">Quantité</label>
                    <input id="draft-line-quantity-${index}" class="draft-line-quantity" type="number" min="0.0001" step="0.0001" value="${this.escapeHTML(line.quantity ?? '1')}" />
                    <label for="draft-line-unit-${index}">Unité</label>
                    <input id="draft-line-unit-${index}" class="draft-line-unit" maxlength="32" value="${this.escapeHTML(line.unit || 'unité')}" />
                    <label for="draft-line-price-${index}">Prix unitaire</label>
                    <input id="draft-line-price-${index}" class="draft-line-price" type="number" min="0" step="0.01" value="${line.unitPriceMinor === undefined ? '' : (Number(line.unitPriceMinor) / 100).toFixed(2)}" />
                  </div>
                  <div class="form-row">
                    <label for="draft-line-discount-${index}">Remise (%)</label>
                    <input id="draft-line-discount-${index}" class="draft-line-discount" type="number" min="0" max="100" step="0.01" value="${this.escapeHTML(line.discountPercent ?? 0)}" />
                    <label for="draft-line-tax-${index}">Taxe (%)</label>
                    <input id="draft-line-tax-${index}" class="draft-line-tax" type="number" min="0" max="100" step="0.01" value="${this.escapeHTML(line.taxPercent ?? defaultTaxRate)}" />
                  </div>
                  <button type="button" class="btn outline" data-action="remove-draft-line" data-line-index="${index}">Supprimer la ligne</button>
                </fieldset>
              `).join('')}
            </div>
            <div class="form-row">
              <button class="btn outline" type="button" id="add-draft-line">Ajouter une ligne</button>
              <button class="btn" id="save-document-draft">${draft.id ? 'Enregistrer le brouillon' : 'Créer le brouillon'}</button>
              ${draft.id ? '<button class="btn outline" id="cancel-document-draft">Annuler</button>' : ''}
            </div>
          </div>
          
          <h3 style="margin-top:30px;">Fichiers PDF enregistrés (${files.length})</h3>
          <div class="doc-list">
            ${files.length ? files.map(f=> `
              <div class="file-item">
                <div class="file-info">
                  <div><strong>${this.escapeHTML(f.ref)}</strong> - ${this.escapeHTML(f.filename)}</div>
                  <small>${this.escapeHTML((f.size/1024).toFixed(1))} Ko • ${this.escapeHTML(new Date(f.createdAt).toLocaleDateString(window.crmPreferences.locale()))}</small>
                </div>
                <div class="file-actions">
                  <button class="btn outline" data-action="view-file" data-fileref="${this.escapeHTML(f.ref)}">Consulter</button>
                  <button class="btn outline" data-action="download-file" data-fileref="${this.escapeHTML(f.ref)}" data-filename="${this.escapeHTML(f.filename)}">Télécharger</button>
                </div>
              </div>
            `).join('') : '<div class="empty">Aucun fichier PDF enregistré<br><small>Importez des fichiers PDF pour les consulter directement.</small></div>'}
          </div>
          
          <div class="inline-form" id="pdf-form">
            <input id="new-pdf-ref" placeholder="Référence du fichier" />
            <input type="file" id="new-pdf-file" accept=".pdf" />
            <button class="btn" id="upload-pdf">Importer le PDF</button>
          </div>
        </div>`;
    } else if (this.state.activeTab === 'projects') {
      html = `
        <div class="section">
          <h3>Projets (${projects.length})</h3>
          <div class="proj-list">
            ${projects.length? projects.map(p=> `
              <div class="proj-item">
                <div>
                  <div><strong>${this.escapeHTML(p.projectName)}</strong></div>
                  <div style="margin-top:8px;">
                    <span class="status-badge ${p.status===1?'status-client':(p.status===2?'status-prospect':'status-progress')}">${this.escapeHTML(p.statusLabel)}</span>
                  </div>
                  <small style="display:block;margin-top:8px;color:#6b7280;">
                     Devis : ${this.escapeHTML(p.devisRef||'Non défini')} •
                     Contrat : ${this.escapeHTML(p.contratRef||'Non défini')} •
                     Document technique : ${this.escapeHTML(p.techRef||'Non défini')}
                    ${p.finishedDate ? ` • Terminé le ${this.escapeHTML(new Date(p.finishedDate).toLocaleDateString(window.crmPreferences.locale()))}` : ''}
                  </small>
                </div>
              </div>
            `).join('') : '<div class="empty">Aucun projet en cours<br><small>Créez un projet pour ce client.</small></div>'}
          </div>
          
          <div class="inline-form" id="proj-form">
            <input id="new-proj-name" placeholder="Nom du projet" style="flex: 2;" />
            <input id="new-proj-devis" placeholder="Référence du devis" />
            <input id="new-proj-contrat" placeholder="Référence contrat" />
            <input id="new-proj-tech" placeholder="Référence du document technique" />
            <select id="new-proj-status">
              <option value="">Sélectionner un statut</option>
              <option value="0">En cours</option>
              <option value="1">Terminé</option>
              <option value="2">Suspendu</option>
            </select>
            <button class="btn" id="add-proj">Créer le projet</button>
          </div>
        </div>`;
    } else if (this.state.activeTab === 'full') {
      html = `
        <div class="section">
          <h3>Vue d’ensemble complète</h3>
          
          <div class="info-grid" style="margin-bottom:30px;">
            <div class="info-item">
              <label>Statut</label>
              <value>${client.isClient? 'Client actif':'Prospect'}</value>
            </div>
            <div class="info-item">
              <label>Type</label>
              <value>${client.type === 'B2B' ? 'Entreprise' : 'Particulier'}</value>
            </div>
            <div class="info-item">
              <label>Références documents</label>
              <value>${documents.length} références</value>
            </div>
            <div class="info-item">
              <label>Fichiers PDF</label>
              <value>${files.length} fichiers</value>
            </div>
            <div class="info-item">
              <label>Projets</label>
              <value>${projects.length} projets</value>
            </div>
            <div class="info-item">
              <label>Projets terminés</label>
              <value>${projects.filter(p => p.status === 1).length} terminés</value>
            </div>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:20px;">
            <div>
              <h4 style="color:#1f2937;margin-bottom:15px;">Documents</h4>
              <div class="doc-list">
                ${documents.length? documents.map(d=> `
                  <div class="doc-item">
                    <span class="doc-type-badge doc-${this.escapeHTML(String(d.type).toLowerCase())}">${this.escapeHTML(d.type)}</span>
                    ${this.escapeHTML(d.ref)}
                  </div>
                `).join('') : '<div class="empty">Aucune référence</div>'}
              </div>
            </div>
            
            <div>
              <h4 style="color:#1f2937;margin-bottom:15px;">Projets</h4>
              <div class="proj-list">
                ${projects.length? projects.map(p=> `
                  <div class="proj-item">
                    <div><strong>${this.escapeHTML(p.projectName)}</strong></div>
                    <span class="status-badge ${p.status===1?'status-client':(p.status===2?'status-prospect':'status-progress')}">${this.escapeHTML(p.statusLabel)}</span>
                  </div>
                `).join('') : '<div class="empty">Aucun projet</div>'}
              </div>
            </div>
            
            <div>
              <h4 style="color:#1f2937;margin-bottom:15px;">Fichiers PDF</h4>
              <div class="doc-list">
                ${files.length? files.map(f=> `
                  <div class="doc-item">
                    <div>
                      <strong>${this.escapeHTML(f.ref)}</strong><br>
                      <small>${this.escapeHTML(f.filename)} • ${this.escapeHTML((f.size/1024).toFixed(1))} Ko</small>
                    </div>
                  </div>
                `).join('') : '<div class="empty">Aucun fichier</div>'}
              </div>
            </div>
          </div>
        </div>`;
    } else if (this.state.activeTab === 'activity') {
      html = `
        <div class="section">
          <h3>Activités (${activities.length})</h3>
          <div class="doc-list">
            ${activities.length ? activities.map(item => `
              <div class="doc-item">
                <div><strong>${this.escapeHTML(item.title)}</strong><br>
                  <small>${this.escapeHTML(item.type)} · ${this.escapeHTML(new Date(item.occurredAt).toLocaleString(window.crmPreferences.locale()))}</small>
                  ${item.description ? `<p>${this.escapeHTML(item.description)}</p>` : ''}
                </div>
              </div>
            `).join('') : '<div class="empty">Aucune activité enregistrée.</div>'}
          </div>
          <div class="inline-form">
            <select id="new-activity-type">
              <option value="note">Note</option><option value="call">Appel</option>
              <option value="email">E-mail</option><option value="meeting">Réunion</option>
              <option value="other">Autre</option>
            </select>
            <input id="new-activity-title" placeholder="Titre de l’activité">
            <input id="new-activity-description" placeholder="Détail (facultatif)">
            <button class="btn" id="add-activity">Ajouter une activité</button>
          </div>
          <h3>Tâches (${tasks.length})</h3>
          <div class="doc-list">
            ${tasks.length ? tasks.map(task => `
              <div class="doc-item">
                <div><strong>${this.escapeHTML(task.title)}</strong>
                  <small> · ${this.escapeHTML(task.status)}${task.dueAt ? ` · Échéance : ${this.escapeHTML(new Date(task.dueAt).toLocaleDateString(window.crmPreferences.locale()))}` : ''}</small>
                </div>
                <button class="btn outline" data-action="toggle-task" data-task-id="${this.escapeHTML(task.id)}" data-task-status="${this.escapeHTML(task.status)}">
                  ${task.status === 'completed' ? 'Rouvrir' : 'Terminer'}
                </button>
              </div>
            `).join('') : '<div class="empty">Aucune tâche enregistrée.</div>'}
          </div>
          <div class="inline-form">
            <input id="new-task-title" placeholder="Titre de la tâche">
            <select id="new-task-priority">
              <option value="normal">Priorité normale</option><option value="low">Faible</option>
              <option value="high">Élevée</option><option value="urgent">Urgente</option>
            </select>
            <input id="new-task-due" type="datetime-local" aria-label="Échéance">
            <button class="btn" id="add-task">Ajouter une tâche</button>
          </div>
        </div>`;
    }
    container.innerHTML = html;
    this.bindProfileTabEvents();
  }

  bindProfileTabEvents() {
    // Switch onglets
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', ()=> { this.state.activeTab = btn.dataset.tab; this.renderProfile(); });
    });
    const { client } = this.state.profile;
    if (this.state.activeTab === 'infos') {
      document.getElementById('save-pipeline-stage')?.addEventListener('click', () => this.savePipelineStage(client));
      if (!this.state.editMode) {
        // Mode lecture
        const toggle = document.getElementById('toggle-status');
        const refresh = document.getElementById('refresh-profile');
        const editClient = document.getElementById('edit-client');
        
        if (toggle) {
          toggle.addEventListener('click', ()=> this.toggleStatus(client));
        }
        if (refresh) {
          refresh.addEventListener('click', ()=> this.reloadProfile());
        }
        if (editClient) {
          editClient.addEventListener('click', ()=> this.toggleEditMode(true));
        }
      } else {
        // Mode édition
        const saveBtn = document.getElementById('save-changes');
        const cancelBtn = document.getElementById('cancel-edit');
        
        if (saveBtn) {
          saveBtn.addEventListener('click', ()=> this.saveInlineChanges(client));
        }
        if (cancelBtn) {
          cancelBtn.addEventListener('click', ()=> this.toggleEditMode(false));
        }
      }
    }
    if (this.state.activeTab === 'documents') {
      const addDoc = document.getElementById('add-doc');
      const uploadPdf = document.getElementById('upload-pdf');
      const draftType = document.getElementById('draft-document-type');
      draftType?.addEventListener('change', () => {
        const dueDate = document.getElementById('draft-due-date');
        if (draftType.value === 'invoice' && dueDate && !dueDate.value) {
          dueDate.value = this.defaultPaymentDueDate();
        }
      });
      document.getElementById('save-document-draft')?.addEventListener('click', () => this.saveDocumentDraft());
      document.getElementById('cancel-document-draft')?.addEventListener('click', () => {
        this.state.editingDocument = null;
        this.renderProfile();
      });
      document.getElementById('add-draft-line')?.addEventListener('click', () => this.addDraftLine());
      if (addDoc) addDoc.addEventListener('click', ()=> this.addDocument());
      if (uploadPdf) uploadPdf.addEventListener('click', ()=> this.uploadPDF());
      const tabContent = document.getElementById('tab-content');
      if (tabContent) tabContent.addEventListener('click', event => {
        const button = event.target.closest('button[data-action]');
        if (!button) return;
        if (button.dataset.action === 'view-file') this.viewPDF(button.dataset.fileref);
        if (button.dataset.action === 'download-file') {
          this.downloadPDF(button.dataset.fileref, button.dataset.filename);
        }
        if (button.dataset.action === 'edit-draft') this.editDocumentDraft(button.dataset.documentId);
        if (button.dataset.action === 'issue-draft') this.issueDocumentDraft(button.dataset.documentId);
        if (button.dataset.action === 'add-payment') this.recordInvoicePayment(button.dataset.documentId);
        if (button.dataset.action === 'credit-note') this.createCreditNote(button.dataset.documentId);
        if (button.dataset.action === 'remove-draft-line') this.removeDraftLine(Number(button.dataset.lineIndex));
      });
    }
    if (this.state.activeTab === 'contacts') {
      document.getElementById('add-contact')?.addEventListener('click', () => this.addContact());
      document.getElementById('add-address')?.addEventListener('click', () => this.addAddress());
      document.getElementById('tab-content')?.addEventListener('click', event => {
        const button = event.target.closest('button[data-action]');
        if (!button) return;
        if (button.dataset.action === 'delete-contact') this.deleteContact(button.dataset.contactId);
        if (button.dataset.action === 'delete-address') this.deleteAddress(button.dataset.addressId);
      });
    }
    if (this.state.activeTab === 'projects') {
      const addProj = document.getElementById('add-proj');
      if (addProj) addProj.addEventListener('click', ()=> this.addProject());
    }
    if (this.state.activeTab === 'activity') {
      document.getElementById('add-activity')?.addEventListener('click', () => this.addActivity());
      document.getElementById('add-task')?.addEventListener('click', () => this.addTask());
      document.getElementById('tab-content')?.addEventListener('click', event => {
        const button = event.target.closest('button[data-action="toggle-task"]');
        if (button) this.toggleTask(button.dataset.taskId, button.dataset.taskStatus);
      });
    }
  }

  async toggleStatus(client) {
    try {
      const newVal = client.isClient ? 0 : 1;
      const res = await this.apiFetch(this.apiBase()+`/api/clients/${encodeURIComponent(client.UC_id)}/status`, { method:'PATCH', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ isClient: newVal }) });
      if (!res.ok) throw new Error('Échec mise à jour statut');
      await this.reloadProfile();
    } catch (e) { alert(e.message); }
  }

  async savePipelineStage(client) {
    const stageId = document.getElementById('profile-pipeline-stage').value;
    try {
      const response = await this.apiFetch(`${this.apiBase()}/api/clients/${encodeURIComponent(client.UC_id)}/pipeline`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stageId })
      });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || 'Impossible de mettre à jour l’étape commerciale.');
      }
      await this.reloadProfile('infos');
    } catch (error) {
      alert(error.message);
    }
  }

  async addDocument() {
    const typeEl = document.getElementById('new-doc-type');
    const refEl = document.getElementById('new-doc-ref');
    if (!refEl.value.trim()) { alert('Référence requise'); return; }
    try {
      const res = await this.apiFetch(this.apiBase()+`/api/clients/${encodeURIComponent(this.state.activeClient)}/documents`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ type: typeEl.value, ref: refEl.value.trim() }) });
      if (!res.ok) throw new Error('Erreur ajout document');
      refEl.value='';
      await this.reloadProfile('documents');
    } catch (e) { alert(e.message); }
  }

  async editDocumentDraft(id) {
    try {
      const response = await this.apiFetch(`${this.apiBase()}/api/documents/${encodeURIComponent(id)}`);
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Impossible de charger le brouillon.');
      this.state.editingDocument = result.document;
      this.renderProfile();
    } catch (error) {
      alert(error.message);
    }
  }

  async issueDocumentDraft(id) {
    try {
      const draftResponse = await this.apiFetch(`${this.apiBase()}/api/documents/${encodeURIComponent(id)}`);
      const draftResult = await draftResponse.json();
      if (!draftResponse.ok) throw new Error(draftResult.error || 'Impossible de charger le brouillon.');
      const draft = draftResult.document;
      const numberConfig = window.crmAppPreferences?.documents?.numbering?.[draft.type] || {};
      let manualNumber;
      if (numberConfig.mode === 'manual') {
        const prefix = numberConfig.prefixEnabled === false ? '' : String(numberConfig.prefix || '').trim().toUpperCase();
        manualNumber = prompt('Numéro à attribuer au document :', prefix ? `${prefix}-` : '');
        if (manualNumber === null) return;
        manualNumber = manualNumber.trim();
        if (!manualNumber) throw new Error('Le numéro du document est obligatoire.');
      }
      if (!confirm('L’émission rendra ce document non modifiable et attribuera son numéro. Continuer ?')) return;
      const response = await this.apiFetch(`${this.apiBase()}/api/documents/${encodeURIComponent(id)}/issue`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: true, ...(manualNumber ? { number: manualNumber } : {}) })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Impossible d’émettre le document.');
      await this.reloadProfile('documents');
      alert(`Document émis sous le numéro ${result.number}.`);
    } catch (error) {
      alert(error.message);
    }
  }

  async recordInvoicePayment(id) {
    try {
      const documentResponse = await this.apiFetch(`${this.apiBase()}/api/documents/${encodeURIComponent(id)}`);
      const documentResult = await documentResponse.json();
      if (!documentResponse.ok) throw new Error(documentResult.error || 'Impossible de charger la facture.');
      const outstandingMinor = Number(documentResult.document.outstandingMinor);
      if (outstandingMinor <= 0) {
        await this.reloadProfile('documents');
        return;
      }
      const enteredAmount = prompt(
        `Solde restant : ${(outstandingMinor / 100).toFixed(2)} ${documentResult.document.currency}. Montant reçu :`,
        (outstandingMinor / 100).toFixed(2)
      );
      if (enteredAmount === null) return;
      const match = /^\s*(\d+)(?:[,.](\d{1,2}))?\s*$/.exec(enteredAmount);
      if (!match) throw new Error('Saisissez un montant valide avec deux décimales au maximum.');
      const amountMinor = Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0'));
      if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) throw new Error('Le montant du paiement est invalide.');
      const response = await this.apiFetch(`${this.apiBase()}/api/documents/${encodeURIComponent(id)}/payments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amountMinor })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Impossible d’enregistrer le paiement.');
      await this.reloadProfile('documents');
    } catch (error) {
      alert(error.message);
    }
  }

  async createCreditNote(id) {
    if (!confirm('Créer un brouillon d’avoir en reprenant les lignes de cette facture ?')) return;
    try {
      const response = await this.apiFetch(`${this.apiBase()}/api/documents/${encodeURIComponent(id)}/credit-notes`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}'
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Impossible de créer l’avoir.');
      await this.reloadProfile('documents');
      alert('Brouillon d’avoir créé. Vous pouvez le reprendre et ajuster les lignes avant émission.');
    } catch (error) { alert(error.message); }
  }

  addDraftLine() {
    const current = this.state.editingDocument || { payload: {}, lines: [] };
    const defaultTaxRate = window.crmPreferences.defaultTaxRate();
    const lines = current.lines?.length ? [...current.lines] : [
      { description: '', quantity: 1, unit: 'unité', unitPriceMinor: 0, discountPercent: 0, taxPercent: defaultTaxRate }
    ];
    lines.push({ description: '', quantity: 1, unit: 'unité', unitPriceMinor: 0, discountPercent: 0, taxPercent: defaultTaxRate });
    this.state.editingDocument = { ...current, lines };
    this.renderProfile();
  }

  removeDraftLine(index) {
    const current = this.state.editingDocument || { payload: {}, lines: [] };
    const defaultTaxRate = window.crmPreferences.defaultTaxRate();
    const lines = current.lines?.length ? [...current.lines] : [
      { description: '', quantity: 1, unit: 'unité', unitPriceMinor: 0, discountPercent: 0, taxPercent: defaultTaxRate }
    ];
    if (lines.length <= 1) {
      lines[0] = { description: '', quantity: 1, unit: 'unité', unitPriceMinor: 0, discountPercent: 0, taxPercent: defaultTaxRate };
    } else {
      lines.splice(index, 1);
    }
    this.state.editingDocument = { ...current, lines };
    this.renderProfile();
  }

  defaultPaymentDueDate() {
    return window.crmPreferences.paymentDueDate();
  }

  async saveDocumentDraft() {
    const form = document.getElementById('draft-document-form');
    const title = document.getElementById('draft-title').value.trim();
    if (!title) {
      alert('Le titre du document est requis.');
      return;
    }
    let lines;
    try {
      lines = [...form.querySelectorAll('.draft-line')].map(row => {
        const priceText = row.querySelector('.draft-line-price').value.trim();
        const priceMatch = /^(\d+)(?:\.(\d{1,2}))?$/.exec(priceText || '0');
        if (!priceMatch) throw new Error('Le prix unitaire doit comporter au maximum deux décimales.');
        const whole = Number(priceMatch[1]);
        const cents = Number((priceMatch[2] || '').padEnd(2, '0'));
        const unitPriceMinor = whole * 100 + cents;
        if (!Number.isSafeInteger(unitPriceMinor)) throw new Error('Le prix unitaire est trop élevé.');
        return {
          description: row.querySelector('.draft-line-description').value.trim(),
          quantity: Number(row.querySelector('.draft-line-quantity').value),
          unit: row.querySelector('.draft-line-unit').value.trim() || 'unité',
          unitPriceMinor,
          discountPercent: Number(row.querySelector('.draft-line-discount').value || 0),
          taxPercent: Number(row.querySelector('.draft-line-tax').value || 0)
        };
      });
    } catch (error) {
      alert(error.message);
      return;
    }
    const payload = {
      type: document.getElementById('draft-document-type').value,
      clientId: this.state.activeClient,
      projectId: document.getElementById('draft-project').value || null,
      jurisdiction: document.getElementById('draft-jurisdiction').value.trim(),
      currency: document.getElementById('draft-currency').value.trim(),
      locale: window.crmPreferences.locale(),
      issueDate: document.getElementById('draft-issue-date').value || null,
      dueDate: document.getElementById('draft-due-date').value || null,
      payload: {
        ...(this.state.editingDocument?.payload || {}),
        title,
        notes: document.getElementById('draft-notes').value
      },
      lines,
      ...(this.state.editingDocument ? { expectedVersion: this.state.editingDocument.version } : {})
    };
    try {
      const editing = this.state.editingDocument;
      const response = await this.apiFetch(
        editing
          ? `${this.apiBase()}/api/documents/${encodeURIComponent(editing.id)}`
          : `${this.apiBase()}/api/documents`,
        {
          method: editing ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        }
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Impossible d’enregistrer le brouillon.');
      this.state.editingDocument = null;
      await this.reloadProfile('documents');
    } catch (error) {
      alert(error.message);
    }
  }

  // =============== MODIFICATION CLIENT EN LIGNE =================
  toggleEditMode(enable) {
    this.state.editMode = enable;
    this.renderProfile();
  }

  async saveInlineChanges(client) {
    const nom = document.getElementById('edit-nom')?.value.trim();
    const prenom = document.getElementById('edit-prenom')?.value.trim() || '';
    const mail = document.getElementById('edit-mail')?.value.trim() || '';
    const telephone = document.getElementById('edit-tel')?.value.trim() || '';
    const siret = document.getElementById('edit-siret')?.value.trim() || '';
    const adresse = document.getElementById('edit-adresse')?.value.trim() || '';
    
    if (!nom) {
      alert('Le nom est requis');
      document.getElementById('edit-nom')?.focus();
      return;
    }
    
    if (client.type === 'B2C' && !prenom) {
      alert('Le prénom est obligatoire pour un client particulier.');
      document.getElementById('edit-prenom')?.focus();
      return;
    }
    
    try {
      const res = await this.apiFetch(this.apiBase()+`/api/clients/${encodeURIComponent(client.UC_id)}`, {
        method: 'PUT',
        headers: {'Content-Type':'application/json'},
        body: JSON.stringify({ nom, prenom, mail, telephone, siret, adresse })
      });
      
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Erreur lors de la sauvegarde');
      }
      
      this.state.editMode = false;
      await this.reloadProfile();
      
      // Animation de succès
      const actionsBar = document.querySelector('.actions-bar');
      if (actionsBar) {
        actionsBar.style.backgroundColor = '#dcfce7';
        actionsBar.style.transition = 'background-color 0.3s ease';
        setTimeout(() => {
          actionsBar.style.backgroundColor = '';
        }, 1000);
      }
      
    } catch (e) {
      console.error('[CLIENT] Échec de sauvegarde client:', e.message);
      alert('Erreur : ' + e.message);
    }
  }

  // =============== MODIFICATION CLIENT (ANCIEN) =================
  showEditClientForm(client) {
    const existing = document.getElementById('edit-client-form');
    if (existing) { existing.remove(); return; }
    
    const profileContent = document.querySelector('.profile-content');
    const form = document.createElement('div');
    form.id = 'edit-client-form';
    form.className = 'create-client-form';
    form.innerHTML = `
      <h3>Modifier les informations du client</h3>
      <div class="form-row">
        <input id="edit-nom" value="${this.escapeHTML(client.nom || '')}" placeholder="Nom *" required />
        <input id="edit-prenom" value="${this.escapeHTML(client.prenom || '')}" placeholder="Prénom" />
      </div>
      <div class="form-row">
        <input id="edit-mail" value="${this.escapeHTML(client.mail || '')}" placeholder="Email" type="email" />
        <input id="edit-tel" value="${this.escapeHTML(client.telephone || '')}" placeholder="Téléphone" />
      </div>
      <div class="form-row">
        <input id="edit-siret" value="${this.escapeHTML(client.siret || '')}" placeholder="Identifiant d'entreprise" />
        <input id="edit-adresse" value="${this.escapeHTML(client.adresse || '')}" placeholder="Adresse" style="flex:2;" />
      </div>
      <div class="form-row">
        <button class="btn" id="save-client-btn">Enregistrer</button>
        <button class="btn outline" id="cancel-edit">Annuler</button>
      </div>
    `;
    
    profileContent.insertBefore(form, profileContent.firstChild);
    
    const saveBtn = document.getElementById('save-client-btn');
    const cancelBtn = document.getElementById('cancel-edit');
    
    saveBtn.addEventListener('click', ()=> this.saveClientChanges(client));
    cancelBtn.addEventListener('click', ()=> form.remove());
  }

  async saveClientChanges(client) {
    const nom = document.getElementById('edit-nom').value.trim();
    const prenom = document.getElementById('edit-prenom').value.trim();
    const mail = document.getElementById('edit-mail').value.trim();
    const telephone = document.getElementById('edit-tel').value.trim();
    const siret = document.getElementById('edit-siret').value.trim();
    const adresse = document.getElementById('edit-adresse').value.trim();
    
    if (!nom) { alert('Le nom est requis'); return; }
    if (client.type === 'B2C' && !prenom) { alert('Le prénom est obligatoire pour un client particulier.'); return; }
    
    try {
      const res = await this.apiFetch(this.apiBase()+`/api/clients/${encodeURIComponent(client.UC_id)}`, {
        method: 'PUT',
        headers: {'Content-Type':'application/json'},
        body: JSON.stringify({ nom, prenom, mail, telephone, siret, adresse })
      });
      
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Erreur lors de la sauvegarde');
      }
      
      document.getElementById('edit-client-form').remove();
      await this.reloadProfile();
      
    } catch (e) {
      console.error('[CLIENT] Échec de sauvegarde client:', e.message);
      alert('Erreur : ' + e.message);
    }
  }

  async addProject() {
    const name = document.getElementById('new-proj-name').value.trim();
    const devis = document.getElementById('new-proj-devis').value.trim();
    const contrat = document.getElementById('new-proj-contrat').value.trim();
    const tech = document.getElementById('new-proj-tech').value.trim();
    const status = document.getElementById('new-proj-status').value;
    if (!name) { alert('Le nom du projet est requis'); return; }
    if (!status) { alert('Sélectionnez un statut de projet'); return; }
    try {
      const res = await this.apiFetch(this.apiBase()+`/api/clients/${encodeURIComponent(this.state.activeClient)}/projects`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ projectName: name, techRef: tech, devisRef: devis, contratRef: contrat, status: Number(status) }) });
      if (!res.ok) throw new Error('Erreur création projet');
      await this.reloadProfile('projects');
    } catch (e) { alert(e.message); }
  }

  async addActivity() {
    const title = document.getElementById('new-activity-title').value.trim();
    if (!title) { alert('Le titre de l’activité est requis.'); return; }
    const payload = {
      clientId: this.state.activeClient,
      type: document.getElementById('new-activity-type').value,
      title,
      description: document.getElementById('new-activity-description').value.trim()
    };
    try {
      const response = await this.apiFetch(this.apiBase() + '/api/activities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!response.ok) throw new Error('Impossible d’enregistrer l’activité.');
      await this.reloadProfile('activity');
    } catch (error) {
      alert(error.message);
    }
  }

  async addContact() {
    const payload = {
      firstName: document.getElementById('contact-first-name').value.trim(),
      lastName: document.getElementById('contact-last-name').value.trim(),
      role: document.getElementById('contact-role').value.trim(),
      email: document.getElementById('contact-email').value.trim(),
      phone: document.getElementById('contact-phone').value.trim(),
      isPrimary: document.getElementById('contact-primary').checked
    };
    if (!payload.firstName && !payload.lastName) {
      alert('Renseignez le prénom ou le nom du contact.');
      return;
    }
    try {
      const response = await this.apiFetch(`${this.apiBase()}/api/clients/${encodeURIComponent(this.state.activeClient)}/contacts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!response.ok) throw new Error('Impossible d’ajouter le contact.');
      await this.reloadProfile('contacts');
    } catch (error) {
      alert(error.message);
    }
  }

  async deleteContact(id) {
    if (!confirm('Supprimer ce contact ?')) return;
    try {
      const response = await this.apiFetch(`${this.apiBase()}/api/clients/${encodeURIComponent(this.state.activeClient)}/contacts/${encodeURIComponent(id)}`, {
        method: 'DELETE'
      });
      if (!response.ok) throw new Error('Impossible de supprimer le contact.');
      await this.reloadProfile('contacts');
    } catch (error) {
      alert(error.message);
    }
  }

  async addAddress() {
    const payload = {
      label: document.getElementById('address-label').value.trim(),
      street: document.getElementById('address-street').value.trim(),
      postalCode: document.getElementById('address-postal-code').value.trim(),
      city: document.getElementById('address-city').value.trim(),
      countryCode: document.getElementById('address-country-code').value.trim(),
      isPrimary: document.getElementById('address-primary').checked
    };
    if (!payload.street) {
      alert('L’adresse est requise.');
      return;
    }
    try {
      const response = await this.apiFetch(`${this.apiBase()}/api/clients/${encodeURIComponent(this.state.activeClient)}/addresses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!response.ok) throw new Error('Impossible d’ajouter l’adresse.');
      await this.reloadProfile('contacts');
    } catch (error) {
      alert(error.message);
    }
  }

  async deleteAddress(id) {
    if (!confirm('Supprimer cette adresse ?')) return;
    try {
      const response = await this.apiFetch(`${this.apiBase()}/api/clients/${encodeURIComponent(this.state.activeClient)}/addresses/${encodeURIComponent(id)}`, {
        method: 'DELETE'
      });
      if (!response.ok) throw new Error('Impossible de supprimer l’adresse.');
      await this.reloadProfile('contacts');
    } catch (error) {
      alert(error.message);
    }
  }

  async addTask() {
    const title = document.getElementById('new-task-title').value.trim();
    if (!title) { alert('Le titre de la tâche est requis.'); return; }
    const dueValue = document.getElementById('new-task-due').value;
    const payload = {
      clientId: this.state.activeClient,
      title,
      priority: document.getElementById('new-task-priority').value,
      dueAt: dueValue ? new Date(dueValue).toISOString() : null
    };
    try {
      const response = await this.apiFetch(this.apiBase() + '/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!response.ok) throw new Error('Impossible d’enregistrer la tâche.');
      await this.reloadProfile('activity');
    } catch (error) {
      alert(error.message);
    }
  }

  async toggleTask(id, currentStatus) {
    const status = currentStatus === 'completed' ? 'open' : 'completed';
    try {
      const response = await this.apiFetch(`${this.apiBase()}/api/tasks/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });
      if (!response.ok) throw new Error('Impossible de modifier la tâche.');
      await this.reloadProfile('activity');
    } catch (error) {
      alert(error.message);
    }
  }

  async reloadProfile(tabStay) {
    await this.loadFullProfile(this.state.activeClient);
    if (tabStay) this.state.activeTab = tabStay;
    this.renderProfile();
  }

  // =============== GESTION PDF =================
  async viewPDF(ref) {
    if (!this.apiBase()) return;
    const pdfWindow = window.open('', '_blank', 'width=1200,height=800,scrollbars=yes,resizable=yes');
    if (!pdfWindow) {
      alert('La fenêtre d’aperçu n’a pas pu être ouverte. Autorisez les fenêtres contextuelles pour consulter le PDF.');
      return;
    }

    pdfWindow.document.title = 'Aperçu du document';
    pdfWindow.document.body.textContent = 'Chargement du PDF…';
    let objectUrl;
    try {
      const response = await this.apiFetch(`${this.apiBase()}/api/files/${encodeURIComponent(ref)}`);
      if (!response.ok) throw new Error(`Impossible de charger le PDF (HTTP ${response.status}).`);
      objectUrl = URL.createObjectURL(await response.blob());
      const frame = pdfWindow.document.createElement('iframe');
      frame.title = 'Aperçu PDF';
      frame.src = objectUrl;
      frame.style.cssText = 'width:100%;height:100vh;border:0';
      pdfWindow.document.body.replaceChildren(frame);
      pdfWindow.addEventListener('beforeunload', () => URL.revokeObjectURL(objectUrl), { once: true });
    } catch (error) {
      if (!pdfWindow.closed) pdfWindow.close();
      alert(error.message);
    }
  }

  async downloadPDF(ref, filename) {
    if (!this.apiBase()) return;
    let objectUrl;
    try {
      const response = await this.apiFetch(`${this.apiBase()}/api/files/${encodeURIComponent(ref)}`);
      if (!response.ok) throw new Error(`Impossible de télécharger le PDF (HTTP ${response.status}).`);
      objectUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = filename || 'document.pdf';
      link.click();
    } catch (error) {
      alert(error.message);
    } finally {
      if (objectUrl) setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    }
  }

  async uploadPDF() {
    const refEl = document.getElementById('new-pdf-ref');
    const fileEl = document.getElementById('new-pdf-file');
    if (!refEl.value.trim() || !fileEl.files.length) { alert('Référence et fichier requis'); return; }
    
    const file = fileEl.files[0];
    if (file.size > 8*1024*1024) { alert('La taille du fichier dépasse la limite de 8 Mo.'); return; }
    if (file.type !== 'application/pdf') { alert('Seuls les fichiers PDF sont acceptés.'); return; }
    
    try {
      const base64 = await this.readFileAsBase64(file);
      const res = await this.apiFetch(this.apiBase()+`/api/clients/${encodeURIComponent(this.state.activeClient)}/files`, {
        method: 'POST', headers: {'Content-Type':'application/json'},
        body: JSON.stringify({ ref: refEl.value.trim(), filename: file.name, mime: file.type, dataBase64: base64 })
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || 'Impossible d’importer le PDF.');
      }
      await res.json();
      refEl.value = '';
      fileEl.value = '';
      await this.reloadProfile('documents');
    } catch (error) {
      alert(error.message);
    }
  }
}

function initClientDatabaseModule() {
  window.clientDatabaseModule = new ClientDatabaseModule();
}

// Exposer pour usage dans page-main.js
window.initClientDatabaseModule = initClientDatabaseModule;
