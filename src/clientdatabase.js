// Module Client Database v3.0 - Version complète avec PDF et vues
class ClientDatabaseModule {
  constructor() {
    console.log('[ClientDatabaseModule] v3.0.0 module chargé (création clients + PDF + vues)');
    this.state = {
      clients: [], filtered: [], loading: false, error: null,
      filters: { q: '', type: 'ALL', isClient: 'ALL', sort: 'alpha' },
      serverPort: null, view: 'list', // list | profile | projects
      activeClient: null, activeTab: 'infos',
      profile: { client: null, documents: [], projects: [], files: [] },
      projectsList: [],
      editMode: false // Mode édition du profil
    };
    this.audioContext = null;
    this.initAudio();
    this.init();
  }

  // =============== SYSTÈME AUDIO =================
  initAudio() {
    try {
      this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) {
      console.log('[AUDIO] Web Audio API non disponible:', e.message);
    }
  }

  playClickSound(type = 'default') {
    if (!this.audioContext) return;
    
    try {
      const oscillator = this.audioContext.createOscillator();
      const gainNode = this.audioContext.createGain();
      
      oscillator.connect(gainNode);
      gainNode.connect(this.audioContext.destination);
      
      // Configuration selon le type de bouton
      switch (type) {
        case 'success':
          oscillator.frequency.setValueAtTime(800, this.audioContext.currentTime);
          oscillator.frequency.exponentialRampToValueAtTime(1200, this.audioContext.currentTime + 0.1);
          break;
        case 'warning':
          oscillator.frequency.setValueAtTime(600, this.audioContext.currentTime);
          oscillator.frequency.exponentialRampToValueAtTime(400, this.audioContext.currentTime + 0.15);
          break;
        case 'danger':
          oscillator.frequency.setValueAtTime(300, this.audioContext.currentTime);
          oscillator.frequency.exponentialRampToValueAtTime(200, this.audioContext.currentTime + 0.2);
          break;
        case 'navigation':
          oscillator.frequency.setValueAtTime(500, this.audioContext.currentTime);
          oscillator.frequency.exponentialRampToValueAtTime(700, this.audioContext.currentTime + 0.08);
          break;
        default:
          oscillator.frequency.setValueAtTime(600, this.audioContext.currentTime);
          oscillator.frequency.exponentialRampToValueAtTime(800, this.audioContext.currentTime + 0.1);
      }
      
      oscillator.type = 'sine';
      
      gainNode.gain.setValueAtTime(0.1, this.audioContext.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.2);
      
      oscillator.start(this.audioContext.currentTime);
      oscillator.stop(this.audioContext.currentTime + 0.2);
      
    } catch (e) {
      console.log('[AUDIO] Erreur lecture son:', e.message);
    }
  }

  addSoundToButton(button, soundType = 'default') {
    if (!button) return;
    button.addEventListener('click', (e) => {
      this.playClickSound(soundType);
    });
  }

  async init() {
    await this.resolveServerPort();
    this.renderListLayout();
    this.loadClients();
  }

  async resolveServerPort() {
    try {
      if (window.require) {
        const { ipcRenderer } = window.require('electron');
        this.state.serverPort = await ipcRenderer.invoke('get-server-port');
      }
    } catch (e) { console.warn('Port serveur introuvable:', e.message); }
  }

  apiBase() { return this.state.serverPort ? `http://127.0.0.1:${this.state.serverPort}` : null; }
  setLoading(v) { this.state.loading = v; const l = document.getElementById('clientdb-loader'); if (l) l.style.display = v ? 'block':'none'; }

  async loadClients() {
    if (!this.apiBase()) { this.state.error='Serveur interne non disponible'; this.renderMessage(); return; }
    this.setLoading(true);
    try {
      const url = new URL(this.apiBase()+ '/api/clients');
      const { q, type, isClient } = this.state.filters;
      if (q) url.searchParams.set('q', q);
      if (type !== 'ALL') url.searchParams.set('type', type);
      if (isClient !== 'ALL') url.searchParams.set('isClient', isClient);
      const res = await fetch(url.toString());
      const data = await res.json();
      this.state.clients = data.clients || [];
      this.applyFilters();
    } catch (e) { this.state.error = e.message; this.renderMessage(); }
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
          <h2>Gestion Clients & Projets</h2>
          <div class="action-bar">
            <button class="btn" id="btn-new-client">+ Nouveau Client</button>
            <button class="btn" id="btn-upload-pdf">+ Ajouter PDF</button>
            <button class="btn outline" id="btn-view-projects">Voir les projets</button>
            <button class="btn outline" id="btn-view-documents">Voir les documents</button>
            <button class="btn outline" id="btn-all-clients">Voir tous les clients</button>
            <button class="btn outline" id="btn-view-b2b">Voir les clients B2B</button>
            <button class="btn outline" id="btn-view-b2c">Voir les clients B2C</button>
            <button class="btn outline" id="btn-only-prospects">Voir les prospects</button>
            <button class="btn outline" id="btn-test-db" style="background:#dc2626;color:#fff;">🔧 Test DB</button>
          </div>
        </div>
        <div class="clientdb-filters">
          <input id="clientdb-search" placeholder="Recherche nom ou UC_id..." />
          <select id="clientdb-type">
            <option value="ALL">Tous types</option>
            <option value="B2B">B2B</option>
            <option value="B2C">B2C</option>
          </select>
          <select id="clientdb-isClient">
            <option value="ALL">Prospects & Clients</option>
            <option value="1">Clients</option>
            <option value="0">Prospects</option>
          </select>
          <select id="clientdb-sort">
            <option value="alpha">Tri A→Z</option>
          </select>
          <button id="clientdb-refresh">Rafraîchir</button>
        </div>
        <div id="clientdb-loader" style="display:none;margin:10px 0;">Chargement...</div>
        <div id="clientdb-message" class="clientdb-message"></div>
        <div class="clientdb-table-wrapper">
          <table class="clientdb-table">
            <thead>
              <tr>
                <th>Nom</th><th>Type</th><th>Statut</th><th>Email</th><th>Téléphone</th><th>UC_id</th>
              </tr>
            </thead>
            <tbody id="clientdb-tbody"></tbody>
          </table>
        </div>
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
        
        #btn-test-db {
          background: linear-gradient(135deg, #dc2626 0%, #b91c1c 100%) !important;
          color: #fff !important;
          border: none !important;
          animation: pulse 2s infinite;
        }
        
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.8; }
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
          content: '✏️ Mode Édition';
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
      box.innerHTML = this.state.clients.length === 0 ? 
        'Aucun client. <button class="btn" onclick="window.clientDatabaseModule.showCreateClientForm()">Créer le premier client</button>' : 
        'Aucun résultat pour ces filtres.'; 
      box.style.color='#64748b'; 
    } else { 
      box.textContent=''; 
    } 
  }

  renderTableBody() {
    const tbody = document.getElementById('clientdb-tbody'); if (!tbody) return;
    tbody.innerHTML = this.state.filtered.map(c => {
      const badge = c.isClient ? '<span class="status-badge status-client">Client</span>' : '<span class="status-badge status-prospect">Prospect</span>';
      return `<tr data-ucid="${c.UC_id}">
                <td>${c.nom}${c.prenom ? ' ' + c.prenom : ''}</td>
                <td>${c.type}</td>
                <td>${badge}</td>
                <td>${c.mail || '-'}</td>
                <td>${c.telephone || '-'}</td>
                <td>${c.UC_id}</td>
                <td><button class="btn danger" onclick="window.clientDatabaseModule.deleteClient('${c.UC_id}')">SUPPRIMER</button></td>
              </tr>`;
    }).join('');
    this.renderMessage();
  }

  bindListEvents() {
    const search = document.getElementById('clientdb-search');
    const type = document.getElementById('clientdb-type');
    const isClient = document.getElementById('clientdb-isClient');
    const sort = document.getElementById('clientdb-sort');
    const refresh = document.getElementById('clientdb-refresh');
    search.addEventListener('input', ()=> { this.state.filters.q = search.value; this.loadClients(); });
    type.addEventListener('change', ()=> { this.state.filters.type = type.value; this.loadClients(); });
    isClient.addEventListener('change', ()=> { this.state.filters.isClient = isClient.value; this.loadClients(); });
    sort.addEventListener('change', ()=> { this.state.filters.sort = sort.value; this.applyFilters(); });
    refresh.addEventListener('click', ()=> this.loadClients());
    
    // Actions rapides avec sons
    const newClient = document.getElementById('btn-new-client');
    const uploadPdf = document.getElementById('btn-upload-pdf');
    const viewProjects = document.getElementById('btn-view-projects');
    const viewDocuments = document.getElementById('btn-view-documents');
    const allClients = document.getElementById('btn-all-clients');
    const viewB2B = document.getElementById('btn-view-b2b');
    const viewB2C = document.getElementById('btn-view-b2c');
    const onlyProspects = document.getElementById('btn-only-prospects');
    const testDb = document.getElementById('btn-test-db');
    
    if (newClient) {
      this.addSoundToButton(newClient, 'success');
      newClient.addEventListener('click', ()=> this.showCreateClientForm());
    }
    if (uploadPdf) {
      this.addSoundToButton(uploadPdf, 'success');
      uploadPdf.addEventListener('click', ()=> this.showGlobalPdfUploadForm());
    }
    if (viewProjects) {
      this.addSoundToButton(viewProjects, 'navigation');
      viewProjects.addEventListener('click', ()=> this.showProjectsView());
    }
    if (viewDocuments) {
      this.addSoundToButton(viewDocuments, 'navigation');
      viewDocuments.addEventListener('click', ()=> this.showFilesView());
    }
    if (allClients) {
      this.addSoundToButton(allClients, 'navigation');
      allClients.addEventListener('click', ()=> { this.state.filters={q:'',type:'ALL',isClient:'ALL',sort:'alpha'}; this.loadClients(); });
    }
    if (viewB2B) {
      this.addSoundToButton(viewB2B, 'navigation');
      viewB2B.addEventListener('click', ()=> { this.state.filters={q:'',type:'B2B',isClient:'ALL',sort:'alpha'}; this.loadClients(); });
    }
    if (viewB2C) {
      this.addSoundToButton(viewB2C, 'navigation');
      viewB2C.addEventListener('click', ()=> { this.state.filters={q:'',type:'B2C',isClient:'ALL',sort:'alpha'}; this.loadClients(); });
    }
    if (onlyProspects) {
      this.addSoundToButton(onlyProspects, 'navigation');
      onlyProspects.addEventListener('click', ()=> { this.state.filters={q:'',type:'ALL',isClient:'0',sort:'alpha'}; this.loadClients(); });
    }
    if (testDb) {
      this.addSoundToButton(testDb, 'warning');
      testDb.addEventListener('click', ()=> this.testDatabaseConnection());
    }
    
    const tbody = document.getElementById('clientdb-tbody');
    if (tbody) tbody.addEventListener('click', (e)=> {
      const tr = e.target.closest('tr'); if (!tr) return; const ucid = tr.getAttribute('data-ucid'); this.openProfile(ucid);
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
          <option value="B2B">Entreprise (B2B)</option>
          <option value="B2C">Particulier (B2C)</option>
        </select>
        <input id="client-ucid" placeholder="UC_id (auto si vide)" />
        <button class="btn outline" id="gen-ucid">Générer</button>
      </div>
      <div class="form-row">
        <input id="client-nom" placeholder="Nom *" required />
        <input id="client-prenom" placeholder="Prénom (B2C)" />
        <input id="client-siret" placeholder="SIRET (B2B)" />
      </div>
      <div class="form-row">
        <input id="client-mail" placeholder="Email" type="email" />
        <input id="client-tel" placeholder="Téléphone" />
      </div>
      <div class="form-row">
        <input id="client-adresse" placeholder="Adresse" style="flex:2;" />
        <select id="client-status">
          <option value="0">Prospect</option>
          <option value="1">Client</option>
        </select>
      </div>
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
    
    this.addSoundToButton(cancelBtn, 'navigation');
    this.addSoundToButton(createBtn, 'success');
    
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
    const isClient = Number(document.getElementById('client-status').value);
    
    if (!nom) { alert('Nom requis'); return; }
    if (type === 'B2B' && !siret) { alert('SIRET requis pour B2B'); return; }
    if (type === 'B2C' && !prenom) { alert('Prénom requis pour B2C'); return; }
    
    try {
      const res = await fetch(this.apiBase()+'/api/clients', {
        method: 'POST', headers: {'Content-Type':'application/json'},
        body: JSON.stringify({ type, UC_id, nom, prenom, siret, telephone, mail, adresse, isClient })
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
      <h3>Ajouter un fichier PDF</h3>
      <p style="color:#6b7280;font-size:14px;">Vous pouvez uploader un PDF et l'associer à un client existant ou le laisser sans client.</p>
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
        <input id="global-pdf-ucid" placeholder="UC_id client (optionnel)" />
        <button class="btn outline" id="list-ucids">Lister clients</button>
      </div>
      <div class="form-row">
        <button class="btn" id="upload-global-pdf">Uploader PDF</button>
        <button class="btn outline" id="cancel-global-pdf">Annuler</button>
      </div>
      <div id="clients-dropdown" style="display:none;max-height:150px;overflow-y:auto;border:1px solid #cbd5e1;border-radius:6px;margin-top:10px;background:#fff;">
      </div>
    `;
    container.insertBefore(form, container.children[1]);
    
    const cancelPdfBtn = document.getElementById('cancel-global-pdf');
    const uploadBtn = document.getElementById('upload-global-pdf');
    const listBtn = document.getElementById('list-ucids');
    
    this.addSoundToButton(cancelPdfBtn, 'navigation');
    this.addSoundToButton(uploadBtn, 'success');
    this.addSoundToButton(listBtn, 'default');
    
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
    
    dropdown.innerHTML = this.state.clients.map(c => 
      `<div style="padding:8px;cursor:pointer;border-bottom:1px solid #f3f4f6;" 
            onclick="document.getElementById('global-pdf-ucid').value='${c.UC_id}';document.getElementById('clients-dropdown').style.display='none';">
         <strong>${c.UC_id}</strong> - ${c.nom}${c.prenom ? ' ' + c.prenom : ''} (${c.type})
       </div>`
    ).join('') || '<div style="padding:8px;color:#6b7280;">Aucun client trouvé</div>';
    
    dropdown.style.display = 'block';
  }

  async uploadGlobalPDF() {
    console.log('[CLIENT] 🚀 Début upload PDF global');
    const refEl = document.getElementById('global-pdf-ref');
    const typeEl = document.getElementById('global-pdf-type');
    const fileEl = document.getElementById('global-pdf-file');
    const ucidEl = document.getElementById('global-pdf-ucid');
    
    if (!refEl.value.trim() || !typeEl.value || !fileEl.files.length) { 
      console.log('[CLIENT] ❌ Validation échouée: champs manquants');
      alert('Référence, type de document et fichier requis'); 
      return; 
    }
    
    const file = fileEl.files[0];
    console.log('[CLIENT] 📁 Fichier sélectionné:', {
      name: file.name,
      size: file.size,
      type: file.type
    });
    
    if (file.size > 8*1024*1024) { 
      console.log('[CLIENT] ❌ Fichier trop volumineux:', file.size);
      alert('Fichier trop volumineux (max 8Mo)'); 
      return; 
    }
    if (file.type !== 'application/pdf') { 
      console.log('[CLIENT] ❌ Type de fichier invalide:', file.type);
      alert('Seuls les PDF sont acceptés'); 
      return; 
    }
    
    const ucid = ucidEl.value.trim() || 'GLOBAL';
    console.log('[CLIENT] 🎯 UC_id cible:', ucid);
    
    try {
      console.log('[CLIENT] 📖 Lecture du fichier en base64...');
      const reader = new FileReader();
      reader.onload = async (e) => {
        try {
          const base64 = e.target.result.split(',')[1];
          const endpoint = ucid === 'GLOBAL' ? '/api/files/global' : `/api/clients/${ucid}/files`;
          const fullUrl = this.apiBase() + endpoint;
          
          console.log('[CLIENT] 📡 Envoi vers:', fullUrl);
          console.log('[CLIENT] 📦 Données:', {
            ref: refEl.value.trim(),
            documentType: typeEl.value,
            filename: file.name,
            mime: file.type,
            base64Size: base64.length
          });
          
          const res = await fetch(fullUrl, {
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
          
          console.log('[CLIENT] 📨 Réponse reçue:', res.status, res.statusText);
          
          if (!res.ok) { 
            const err = await res.json(); 
            console.log('[CLIENT] ❌ Erreur serveur:', err);
            throw new Error(err.error); 
          }
          
          const result = await res.json();
          console.log('[CLIENT] ✅ Succès:', result);
          
          document.getElementById('global-pdf-form').remove();
          alert('PDF uploadé avec succès !');
          
          // Rafraîchir si on est dans la vue fichiers
          if (this.state.view === 'files') {
            await this.showFilesView();
          }
        } catch (fetchError) {
          console.log('[CLIENT] ❌ Erreur durant l\'envoi:', fetchError);
          alert('Erreur: ' + fetchError.message);
        }
      };
      reader.onerror = (error) => {
        console.log('[CLIENT] ❌ Erreur lecture fichier:', error);
        alert('Erreur de lecture du fichier');
      };
      reader.readAsDataURL(file);
    } catch (e) { 
      console.log('[CLIENT] ❌ Erreur générale:', e);
      alert(e.message); 
    }
  }

  // =============== TEST BASE DE DONNÉES =================
  async testDatabaseConnection() {
    console.log('[CLIENT] 🔧 Test connexion base de données...');
    if (!this.apiBase()) {
      alert('❌ Serveur non disponible');
      return;
    }
    
    try {
      const res = await fetch(this.apiBase() + '/api/health');
      const health = await res.json();
      
      console.log('[CLIENT] 📊 Résultat health check:', health);
      
      let message = '🔍 DIAGNOSTIC BASE DE DONNÉES\n\n';
      message += `🌐 Serveur: ${res.ok ? '✅ OK' : '❌ Erreur'}\n`;
      message += `🗄️  MySQL2 Module: ${health.database.mysql2Available ? '✅ Disponible' : '❌ Manquant'}\n`;
      message += `🔌 Connexion DB: ${health.database.connected ? '✅ Connectée' : '❌ Déconnectée'}\n`;
      
      if (health.database.testQuery) {
        message += `📋 Test requête: ${health.database.testQuery === 'success' ? '✅ OK' : '❌ Échec'}\n`;
      }
      
      if (health.database.error) {
        message += `\n❌ Erreur: ${health.database.error}\n`;
      }
      
      if (!health.database.connected) {
        message += '\n💡 SOLUTIONS POSSIBLES:\n';
        message += '• Vérifiez que XAMPP/MySQL est démarré\n';
        message += '• Créez la base "info_client" dans phpMyAdmin\n';
        message += '• Vérifiez les identifiants MySQL dans server.js\n';
        message += '• Exécutez les scripts SQL des tables\n';
      }
      
      alert(message);
      
    } catch (e) {
      console.log('[CLIENT] ❌ Erreur test DB:', e);
      alert('❌ Impossible de tester la base de données:\n' + e.message);
    }
  }

  // =============== VUE PROJETS =================
  async showProjectsView() {
    this.state.view = 'projects';
    try {
      const res = await fetch(this.apiBase()+'/api/projects');
      const data = res.ok ? await res.json() : { projects: [] };
      this.state.projectsList = data.projects || [];
    } catch (e) { this.state.projectsList = []; }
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
            <button class="btn" id="refresh-projects">Rafraîchir</button>
          </div>
        </div>
        ${this.state.projectsList.length > 0 ? `
        <div class="projects-table-wrapper">
          <table class="projects-table">
            <thead>
              <tr><th>Projet</th><th>Client</th><th>Type</th><th>Statut</th><th>Devis</th><th>Contrat</th><th>Tech</th><th>Fini le</th></tr>
            </thead>
            <tbody>
              ${this.state.projectsList.map(p=> `
                <tr data-ucid="${p.UC_id}">
                  <td><strong>${p.projectName}</strong></td>
                  <td>${p.clientName || p.UC_id}</td>
                  <td>${p.clientType}</td>
                  <td><span class="status-badge ${p.status===1?'status-client':'status-prospect'}">${p.statusLabel}</span></td>
                  <td>${p.devisRef || '-'}</td>
                  <td>${p.contratRef || '-'}</td>
                  <td>${p.techRef || '-'}</td>
                  <td>${p.finishedDate ? new Date(p.finishedDate).toLocaleDateString('fr-FR') : '-'}</td>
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
    const tbody = document.querySelector('.clientdb-table tbody');
    if (tbody) tbody.addEventListener('click', (e)=> {
      const tr = e.target.closest('tr[data-ucid]');
      if (tr) this.openProfile(tr.getAttribute('data-ucid'));
    });
  }

  // =============== VUE DOCUMENTS GLOBALE =================
  async showDocumentsView() {
    this.state.view = 'documents';
    try {
      const res = await fetch(this.apiBase()+'/api/documents/all');
      const data = res.ok ? await res.json() : { documents: [] };
      this.state.documentsList = data.documents || [];
    } catch (e) { this.state.documentsList = []; }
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
              <tr><th>Type</th><th>Référence</th><th>Client</th><th>UC_id</th><th>Actions</th></tr>
            </thead>
            <tbody>
              ${this.state.documentsList.map(d=> `
                <tr data-ucid="${d.UC_id}" data-docid="${d.id}">
                  <td><span class="doc-type-badge doc-${d.type.toLowerCase()}">${d.type}</span></td>
                  <td><strong>${d.ref}</strong></td>
                  <td>${d.clientName || 'Client introuvable'}</td>
                  <td>${d.UC_id}</td>
                  <td>
                    <button class="btn outline" onclick="window.clientDatabaseModule.openProfile('${d.UC_id}')">Voir Client</button>
                    <button class="btn outline" onclick="window.clientDatabaseModule.deleteDocument(${d.id})">Supprimer</button>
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
  }

  // =============== VUE FICHIERS PDF GLOBALE =================
  async showFilesView() {
    console.log('[CLIENT] 📂 Chargement vue documents complets...');
    this.state.view = 'files';
    try {
      // Charger les PDFs stockés
      const filesRes = await fetch(this.apiBase()+'/api/files/all');
      console.log('[CLIENT] 📡 Réponse serveur files:', {
        url: this.apiBase()+'/api/files/all',
        status: filesRes.status, 
        statusText: filesRes.statusText,
        ok: filesRes.ok,
        headers: Object.fromEntries(filesRes.headers.entries())
      });
      
      const rawText = await filesRes.text();
      console.log('[CLIENT] 📄 Réponse brute (text):', rawText);
      
      let filesData;
      try {
        filesData = JSON.parse(rawText);
        console.log('[CLIENT] 📊 JSON parsé avec succès:', filesData);
      } catch (e) {
        console.log('[CLIENT] ❌ Erreur parsing JSON:', e.message);
        filesData = { files: [] };
      }
      
      console.log('[CLIENT] � Fichiers finaux à afficher:', {
        type: typeof filesData.files,
        isArray: Array.isArray(filesData.files),
        length: filesData.files?.length || 0,
        data: filesData.files
      });
      
      // Charger les références documents (optionnel)
      let docsData = { documents: [] };
      try {
        const docsRes = await fetch(this.apiBase()+'/api/documents/all');
        console.log('[CLIENT] 📡 Réponse serveur docs:', docsRes.status, docsRes.statusText);
        docsData = docsRes.ok ? await docsRes.json() : { documents: [] };
        console.log('[CLIENT] 📊 Références documents reçues:', docsData.documents?.length || 0, docsData.documents);
      } catch (e) {
        console.log('[CLIENT] ⚠️ Erreur chargement références documents (ignorée):', e);
      }
      
      this.state.filesList = filesData.files || [];
      this.state.documentsList = docsData.documents || [];
    } catch (e) { 
      console.log('[CLIENT] ❌ Erreur chargement documents:', e);
      this.state.filesList = []; 
      this.state.documentsList = [];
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
          <h2>Tous les Documents PDF (${this.state.filesList.length})</h2>
          <div class="files-actions">
            <button class="btn outline" id="back-clients">← Retour Clients</button>
            <button class="btn" id="refresh-files">Rafraîchir</button>
          </div>
        </div>
        
        <h3 style="margin:20px 0 10px 0;color:#374151;">📁 Fichiers PDF Stockés (${this.state.filesList.length})</h3>
        ${this.state.filesList.length > 0 ? `
        <div class="files-table-wrapper">
          <table class="files-table">
            <thead>
              <tr><th>Type</th><th>Référence</th><th>Nom fichier</th><th>Client</th><th>Taille</th><th>Date</th><th>Actions</th></tr>
            </thead>
            <tbody>
              ${this.state.filesList.map(f=> `
                <tr data-ucid="${f.UC_id}" data-fileref="${f.ref}">
                  <td><span class="doc-type-badge doc-${(f.document_type || 'pdf').toLowerCase().replace('_', '-')}">${f.document_type || 'PDF'}</span></td>
                  <td><strong>${f.ref}</strong></td>
                  <td>${f.filename}</td>
                  <td>${f.clientName || f.UC_id}</td>
                  <td class="file-size">${(f.size/1024).toFixed(1)} Ko</td>
                  <td>${new Date(f.createdAt).toLocaleDateString('fr-FR')}</td>
                  <td>
                    <button class="btn outline" onclick="event.preventDefault(); event.stopPropagation(); window.clientDatabaseModule.viewPDF('${f.ref}'); return false;">📄 Voir PDF</button>
                    <button class="btn outline" onclick="event.preventDefault(); window.clientDatabaseModule.downloadPDF('${f.ref}', '${f.filename}'); return false;">⬇️ Télécharger</button>
                    <button class="btn outline" onclick="event.preventDefault(); window.clientDatabaseModule.openProfile('${f.UC_id}'); return false;">👤 Voir Client</button>
                    <button class="btn outline" onclick="event.preventDefault(); if(confirm('Supprimer ce fichier ?')) window.clientDatabaseModule.deleteFile('${f.ref}'); return false;">🗑️ Supprimer</button>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        ` : `
        <div class="files-empty">
          <h3>Aucun fichier PDF trouvé</h3>
          <p>Utilisez le bouton "+ Ajouter PDF" pour uploader vos premiers documents.</p>
        </div>
        `}
      </div>
    `;
    document.getElementById('back-clients').addEventListener('click', ()=> { this.state.view='list'; this.renderListLayout(); this.loadClients(); });
    document.getElementById('refresh-files').addEventListener('click', ()=> this.showFilesView());
  }

  // =============== FONCTIONS DE SUPPRESSION =================
  async deleteDocument(docId) {
    if (!confirm('Supprimer cette référence document ?')) return;
    try {
      const res = await fetch(this.apiBase()+`/api/documents/${docId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Erreur suppression document');
      await this.showDocumentsView(); // Refresh
    } catch (e) { alert(e.message); }
  }

  async deleteFile(fileRef) {
    if (!confirm('Supprimer ce fichier PDF définitivement ?')) return;
    try {
      const res = await fetch(this.apiBase()+`/api/files/${fileRef}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Erreur suppression fichier');
      await this.showFilesView(); // Refresh
    } catch (e) { alert(e.message); }
  }

  async deleteClient(ucid) {
    if (!confirm('Êtes-vous sûr de vouloir supprimer ce client ?')) return;
    try {
      const res = await fetch(this.apiBase() + `/api/clients/${ucid}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Erreur lors de la suppression du client');
      alert('Client supprimé avec succès');
      await this.loadClients();
    } catch (e) {
      alert(`Erreur: ${e.message}`);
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
    try {
      const res = await fetch(this.apiBase()+`/api/clients/${ucId}/full`);
      if (!res.ok) throw new Error('Impossible de charger le profil');
      const data = await res.json();
      // Charger aussi les fichiers PDF
      const filesRes = await fetch(this.apiBase()+`/api/clients/${ucId}/files`);
      const filesData = filesRes.ok ? await filesRes.json() : { files: [] };
      this.state.profile = { ...data, files: filesData.files || [] };
    } catch (e) { this.state.error = e.message; }
  }

  renderProfile() {
    const area = document.getElementById('content-area');
    const { client, documents, projects, files } = this.state.profile;
    if (!client) { area.innerHTML = '<div style="padding:20px;">Client introuvable ou erreur.</div>'; return; }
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
          <button class="btn" id="back-list">← Retour à la liste</button>
        </div>
        
        <div class="profile-card">
          <div class="profile-header">
            <div class="profile-title">
              <h1>${client.nom}${client.prenom?' '+client.prenom:''}</h1>
              <span class="status-badge ${client.isClient ? 'client' : 'prospect'}">${client.isClient ? '✓ Client' : '⏳ Prospect'}</span>
            </div>
            <div class="profile-meta">
              <span>📋 UC_id: ${client.UC_id}</span>
              <span>🏢 Type: ${client.type}</span>
              <span>📊 ${documents.length} docs • ${projects.length} projets • ${files.length} fichiers</span>
            </div>
          </div>
          
          <div class="tabs">
            ${this.tabButton('infos','📋 Informations')}
            ${this.tabButton('documents','📄 Documents')}
            ${this.tabButton('projects','🚀 Projets')}
            ${this.tabButton('full','📊 Vue Complète')}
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
    const { client, documents, projects, files } = this.state.profile;
    let html = '';
    if (this.state.activeTab === 'infos') {
      html = `
        <div class="section">
          <h3>Informations du ${client.type === 'B2B' ? 'client entreprise' : 'client particulier'}</h3>
          
          <div class="info-grid ${this.state.editMode ? 'edit-mode' : ''}">
            <div class="info-item">
              <label>Nom${client.type === 'B2B' ? ' de l\'entreprise' : ''}</label>
              ${this.state.editMode ? 
                `<input type="text" id="edit-nom" value="${client.nom || ''}" class="edit-field" required />` :
                `<value>${client.nom}</value>`
             
              }
            </div>
            
            ${client.type === 'B2C' || this.state.editMode ? `
            <div class="info-item">
              <label>Prénom</label>
              ${this.state.editMode ? 
                `<input type="text" id="edit-prenom" value="${client.prenom || ''}" class="edit-field" ${client.type === 'B2C' ? 'required' : ''} />` :
                `<value>${client.prenom || 'Non renseigné'}</value>`
              }
            </div>
            ` : ''}
            
            ${client.type === 'B2B' || this.state.editMode ? `
            <div class="info-item">
              <label>SIRET</label>
              ${this.state.editMode ? 
                `<input type="text" id="edit-siret" value="${client.siret || ''}" class="edit-field" ${client.type === 'B2B' ? 'required' : ''} />` :
                `<value>${client.siret || 'Non renseigné'}</value>`
              }
            </div>
            ` : ''}
            
            <div class="info-item">
              <label>Téléphone</label>
              ${this.state.editMode ? 
                `<input type="tel" id="edit-tel" value="${client.telephone || ''}" class="edit-field" />` :
                `<value>${client.telephone || 'Non renseigné'}</value>`
              }
            </div>
            
            <div class="info-item">
              <label>Email</label>
              ${this.state.editMode ? 
                `<input type="email" id="edit-mail" value="${client.mail || ''}" class="edit-field" />` :
                `<value>${client.mail || 'Non renseigné'}</value>`
              }
            </div>
            
            <div class="info-item" style="grid-column: 1 / -1;">
              <label>Adresse</label>
              ${this.state.editMode ? 
                `<textarea id="edit-adresse" class="edit-field edit-textarea" rows="2" placeholder="Adresse complète">${client.adresse || ''}</textarea>` :
                `<value>${client.adresse || 'Non renseignée'}</value>`
              }
            </div>
          </div>

          <div class="actions-bar">
            ${!this.state.editMode ? `
              <button class="btn outline" id="toggle-status">
                ${client.isClient ? '⏳ Passer en Prospect' : '✅ Marquer comme Client'}
              </button>
              <button class="btn" id="refresh-profile">🔄 Actualiser les données</button>
              <button class="btn outline" id="edit-client">✏️ Modifier les informations</button>
            ` : `
              <button class="btn" id="save-changes">💾 Appliquer les modifications</button>
              <button class="btn outline" id="cancel-edit">❌ Annuler les modifications</button>
            `}
          </div>
        </div>`;
    } else if (this.state.activeTab === 'documents') {
      html = `
        <div class="section">
          <h3>📄 Références Documents (${documents.length})</h3>
          <div class="doc-list">
            ${documents.length? documents.map(d=> `
              <div class="doc-item">
                <div>
                  <span class="doc-type-badge doc-${d.type.toLowerCase()}">${d.type}</span>
                  <strong>${d.ref}</strong>
                </div>
              </div>
            `).join('') : '<div class="empty">📝 Aucune référence de document<br><small>Ajoutez des références pour organiser vos documents</small></div>'}
          </div>
          
          <div class="inline-form" id="doc-form">
            <select id="new-doc-type">
              <option value="">Sélectionner le type</option>
              <option value="DEVIS">📋 Devis</option>
              <option value="CONTRAT">📄 Contrat</option>
              <option value="FACTURE">🧾 Facture</option>
              <option value="TECH">🔧 Document technique</option>
              <option value="AUTRE">📁 Autre</option>
            </select>
            <input id="new-doc-ref" placeholder="Référence du document (ex: DEV-2024-001)" />
            <button class="btn" id="add-doc">➕ Ajouter la référence</button>
          </div>
          
          <h3 style="margin-top:30px;">💾 Fichiers PDF Stockés (${files.length})</h3>
          <div class="doc-list">
            ${files.length ? files.map(f=> `
              <div class="file-item">
                <div class="file-info">
                  <div><strong>📄 ${f.ref}</strong> - ${f.filename}</div>
                  <small>💽 ${(f.size/1024).toFixed(1)} Ko • 📅 ${new Date(f.createdAt).toLocaleDateString('fr-FR')}</small>
                </div>
                <div class="file-actions">
                  <button class="btn outline" onclick="event.preventDefault(); window.clientDatabaseModule.viewPDF('${f.ref}');">👁️ Voir</button>
                  <button class="btn outline" onclick="event.preventDefault(); window.clientDatabaseModule.downloadPDF('${f.ref}', '${f.filename}');">⬇️ Télécharger</button>
                </div>
              </div>
            `).join('') : '<div class="empty">📁 Aucun fichier PDF stocké<br><small>Uploadez des PDFs pour les consulter directement</small></div>'}
          </div>
          
          <div class="inline-form" id="pdf-form">
            <input id="new-pdf-ref" placeholder="Référence (ex: FAC-2024-001)" />
            <input type="file" id="new-pdf-file" accept=".pdf" />
            <button class="btn" id="upload-pdf">📤 Uploader le PDF</button>
          </div>
        </div>`;
    } else if (this.state.activeTab === 'projects') {
      html = `
        <div class="section">
          <h3>🚀 Projets (${projects.length})</h3>
          <div class="proj-list">
            ${projects.length? projects.map(p=> `
              <div class="proj-item">
                <div>
                  <div><strong>🎯 ${p.projectName}</strong></div>
                  <div style="margin-top:8px;">
                    <span class="status-badge ${p.status===1?'status-client':(p.status===2?'status-prospect':'status-progress')}">${p.statusLabel}</span>
                  </div>
                  <small style="display:block;margin-top:8px;color:#6b7280;">
                    📋 Devis: ${p.devisRef||'Non défini'} • 
                    📄 Contrat: ${p.contratRef||'Non défini'} • 
                    🔧 Tech: ${p.techRef||'Non défini'}
                    ${p.finishedDate ? ` • ✅ Terminé le ${new Date(p.finishedDate).toLocaleDateString('fr-FR')}` : ''}
                  </small>
                </div>
              </div>
            `).join('') : '<div class="empty">🚀 Aucun projet en cours<br><small>Créez votre premier projet pour ce client</small></div>'}
          </div>
          
          <div class="inline-form" id="proj-form">
            <input id="new-proj-name" placeholder="Nom du projet (ex: Site vitrine e-commerce)" style="flex: 2;" />
            <input id="new-proj-devis" placeholder="Référence devis" />
            <input id="new-proj-contrat" placeholder="Référence contrat" />
            <input id="new-proj-tech" placeholder="Référence doc technique" />
            <select id="new-proj-status">
              <option value="0">🔄 En cours</option>
              <option value="1">✅ Terminé</option>
              <option value="2">⏸️ Suspendu</option>
            </select>
            <button class="btn" id="add-proj">🚀 Créer le projet</button>
          </div>
        </div>`;
    } else if (this.state.activeTab === 'full') {
      html = `
        <div class="section">
          <h3>📊 Vue d'ensemble complète</h3>
          
          <div class="info-grid" style="margin-bottom:30px;">
            <div class="info-item">
              <label>Statut</label>
              <value>${client.isClient? '✅ Client actif':'⏳ Prospect'}</value>
            </div>
            <div class="info-item">
              <label>Type</label>
              <value>${client.type === 'B2B' ? '🏢 Entreprise' : '🏠 Particulier'}</value>
            </div>
            <div class="info-item">
              <label>Références documents</label>
              <value>📋 ${documents.length} références</value>
            </div>
            <div class="info-item">
              <label>Fichiers PDF</label>
              <value>💾 ${files.length} fichiers</value>
            </div>
            <div class="info-item">
              <label>Projets</label>
              <value>🚀 ${projects.length} projets</value>
            </div>
            <div class="info-item">
              <label>Projets terminés</label>
              <value>✅ ${projects.filter(p => p.status === 1).length} terminés</value>
            </div>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:20px;">
            <div>
              <h4 style="color:#1f2937;margin-bottom:15px;">📄 Documents</h4>
              <div class="doc-list">
                ${documents.length? documents.map(d=> `
                  <div class="doc-item">
                    <span class="doc-type-badge doc-${d.type.toLowerCase()}">${d.type}</span>
                    ${d.ref}
                  </div>
                `).join('') : '<div class="empty">Aucune référence</div>'}
              </div>
            </div>
            
            <div>
              <h4 style="color:#1f2937;margin-bottom:15px;">🚀 Projets</h4>
              <div class="proj-list">
                ${projects.length? projects.map(p=> `
                  <div class="proj-item">
                    <div><strong>${p.projectName}</strong></div>
                    <span class="status-badge ${p.status===1?'status-client':(p.status===2?'status-prospect':'status-progress')}">${p.statusLabel}</span>
                  </div>
                `).join('') : '<div class="empty">Aucun projet</div>'}
              </div>
            </div>
            
            <div>
              <h4 style="color:#1f2937;margin-bottom:15px;">💾 Fichiers PDF</h4>
              <div class="doc-list">
                ${files.length? files.map(f=> `
                  <div class="doc-item">
                    <div>
                      <strong>${f.ref}</strong><br>
                      <small>${f.filename} • ${(f.size/1024).toFixed(1)} Ko</small>
                    </div>
                  </div>
                `).join('') : '<div class="empty">Aucun fichier</div>'}
              </div>
            </div>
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
      if (!this.state.editMode) {
        // Mode lecture
        const toggle = document.getElementById('toggle-status');
        const refresh = document.getElementById('refresh-profile');
        const editClient = document.getElementById('edit-client');
        
        if (toggle) {
          this.addSoundToButton(toggle, 'default');
          toggle.addEventListener('click', ()=> this.toggleStatus(client));
        }
        if (refresh) {
          this.addSoundToButton(refresh, 'navigation');
          refresh.addEventListener('click', ()=> this.reloadProfile());
        }
        if (editClient) {
          this.addSoundToButton(editClient, 'default');
          editClient.addEventListener('click', ()=> this.toggleEditMode(true));
        }
      } else {
        // Mode édition
        const saveBtn = document.getElementById('save-changes');
        const cancelBtn = document.getElementById('cancel-edit');
        
        if (saveBtn) {
          this.addSoundToButton(saveBtn, 'success');
          saveBtn.addEventListener('click', ()=> this.saveInlineChanges(client));
        }
        if (cancelBtn) {
          this.addSoundToButton(cancelBtn, 'navigation');
          cancelBtn.addEventListener('click', ()=> this.toggleEditMode(false));
        }
      }
    }
    if (this.state.activeTab === 'documents') {
      const addDoc = document.getElementById('add-doc');
      const uploadPdf = document.getElementById('upload-pdf');
      if (addDoc) addDoc.addEventListener('click', ()=> this.addDocument());
      if (uploadPdf) uploadPdf.addEventListener('click', ()=> this.uploadPDF());
    }
    if (this.state.activeTab === 'projects') {
      const addProj = document.getElementById('add-proj');
      if (addProj) addProj.addEventListener('click', ()=> this.addProject());
    }
  }

  async toggleStatus(client) {
    try {
      const newVal = client.isClient ? 0 : 1;
      const res = await fetch(this.apiBase()+`/api/clients/${client.UC_id}/status`, { method:'PATCH', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ isClient: newVal }) });
      if (!res.ok) throw new Error('Échec mise à jour statut');
      await this.reloadProfile();
    } catch (e) { alert(e.message); }
  }

  async addDocument() {
    const typeEl = document.getElementById('new-doc-type');
    const refEl = document.getElementById('new-doc-ref');
    if (!refEl.value.trim()) { alert('Référence requise'); return; }
    try {
      const res = await fetch(this.apiBase()+`/api/clients/${this.state.activeClient}/documents`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ type: typeEl.value, ref: refEl.value.trim() }) });
      if (!res.ok) throw new Error('Erreur ajout document');
      refEl.value='';
      await this.reloadProfile('documents');
    } catch (e) { alert(e.message); }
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
      alert('Le prénom est requis pour un client B2C');
      document.getElementById('edit-prenom')?.focus();
      return;
    }
    
    if (client.type === 'B2B' && !siret) {
      alert('Le SIRET est requis pour un client B2B');
      document.getElementById('edit-siret')?.focus();
      return;
    }
    
    try {
      console.log('[CLIENT] Sauvegarde modifications en ligne:', {
        nom, prenom, mail, telephone, siret, adresse
      });
      
      const res = await fetch(this.apiBase()+`/api/clients/${client.UC_id}`, {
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
      this.playClickSound('success');
      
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
      console.error('[CLIENT] Erreur sauvegarde en ligne:', e);
      alert('Erreur: ' + e.message);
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
      <h3>✏️ Modifier les informations client</h3>
      <div class="form-row">
        <input id="edit-nom" value="${client.nom || ''}" placeholder="Nom *" required />
        <input id="edit-prenom" value="${client.prenom || ''}" placeholder="Prénom" />
      </div>
      <div class="form-row">
        <input id="edit-mail" value="${client.mail || ''}" placeholder="Email" type="email" />
        <input id="edit-tel" value="${client.telephone || ''}" placeholder="Téléphone" />
      </div>
      <div class="form-row">
        <input id="edit-siret" value="${client.siret || ''}" placeholder="SIRET (B2B)" />
        <input id="edit-adresse" value="${client.adresse || ''}" placeholder="Adresse" style="flex:2;" />
      </div>
      <div class="form-row">
        <button class="btn" id="save-client-btn">💾 Sauvegarder</button>
        <button class="btn outline" id="cancel-edit">❌ Annuler</button>
      </div>
    `;
    
    profileContent.insertBefore(form, profileContent.firstChild);
    
    const saveBtn = document.getElementById('save-client-btn');
    const cancelBtn = document.getElementById('cancel-edit');
    
    this.addSoundToButton(saveBtn, 'success');
    this.addSoundToButton(cancelBtn, 'navigation');
    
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
    if (client.type === 'B2C' && !prenom) { alert('Le prénom est requis pour un client B2C'); return; }
    if (client.type === 'B2B' && !siret) { alert('Le SIRET est requis pour un client B2B'); return; }
    
    try {
      const res = await fetch(this.apiBase()+`/api/clients/${client.UC_id}`, {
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
      this.playClickSound('success');
      
    } catch (e) {
      console.error('[CLIENT] Erreur sauvegarde:', e);
      alert('Erreur: ' + e.message);
    }
  }

  async addProject() {
    const name = document.getElementById('new-proj-name').value.trim();
    const devis = document.getElementById('new-proj-devis').value.trim();
    const contrat = document.getElementById('new-proj-contrat').value.trim();
    const tech = document.getElementById('new-proj-tech').value.trim();
    const status = document.getElementById('new-proj-status').value;
    if (!name || !devis || !contrat || !tech) { alert('Champs projet incomplets'); return; }
    try {
      const res = await fetch(this.apiBase()+`/api/clients/${this.state.activeClient}/projects`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ projectName: name, techRef: tech, devisRef: devis, contratRef: contrat, status: Number(status) }) });
      if (!res.ok) throw new Error('Erreur création projet');
      await this.reloadProfile('projects');
    } catch (e) { alert(e.message); }
  }

  async reloadProfile(tabStay) {
    await this.loadFullProfile(this.state.activeClient);
    if (tabStay) this.state.activeTab = tabStay;
    this.renderProfile();
  }

  // =============== GESTION PDF =================
  viewPDF(ref) {
    if (!this.apiBase()) return;
    console.log('[CLIENT] 🔍 Ouverture PDF:', ref);
    
    // Créer une nouvelle fenêtre popup
    const pdfUrl = `${this.apiBase()}/api/files/${ref}`;
    const windowFeatures = 'width=1200,height=800,scrollbars=yes,resizable=yes,menubar=no,toolbar=no,location=no,status=no';
    const pdfWindow = window.open('', '_blank', windowFeatures);
    
    if (pdfWindow) {
      pdfWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>Visualiseur PDF - ${ref}</title>
          <style>
            body { margin: 0; padding: 0; background: #2c3e50; font-family: Arial, sans-serif; }
            .header { background: #34495e; color: white; padding: 10px 20px; display: flex; justify-content: space-between; align-items: center; }
            .header h1 { margin: 0; font-size: 18px; }
            .close-btn { background: #e74c3c; color: white; border: none; padding: 8px 16px; border-radius: 4px; cursor: pointer; font-weight: bold; }
            .close-btn:hover { background: #c0392b; }
            .pdf-container { width: 100%; height: calc(100vh - 60px); }
            .pdf-frame { width: 100%; height: 100%; border: none; background: white; }
            .loading { text-align: center; color: white; padding: 20px; }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>📄 ${ref}</h1>
            <button class="close-btn" onclick="window.close()">✕ Fermer</button>
          </div>
          <div class="pdf-container">
            <div class="loading">Chargement du PDF...</div>
            <iframe class="pdf-frame" src="${pdfUrl}" onload="document.querySelector('.loading').style.display='none'"></iframe>
          </div>
        </body>
        </html>
      `);
      pdfWindow.document.close();
      pdfWindow.focus();
    } else {
      // Fallback si popup bloquée
      alert('Popup bloquée ! Veuillez autoriser les popups ou ouvrir manuellement :\\n' + pdfUrl);
    }
  }

  downloadPDF(ref, filename) {
    if (!this.apiBase()) return;
    const a = document.createElement('a');
    a.href = this.apiBase()+'/api/files/'+ref;
    a.download = filename;
    a.click();
  }

  async uploadPDF() {
    const refEl = document.getElementById('new-pdf-ref');
    const fileEl = document.getElementById('new-pdf-file');
    if (!refEl.value.trim() || !fileEl.files.length) { alert('Référence et fichier requis'); return; }
    
    const file = fileEl.files[0];
    if (file.size > 8*1024*1024) { alert('Fichier trop volumineux (max 8Mo)'); return; }
    if (file.type !== 'application/pdf') { alert('Seuls les PDF sont acceptés'); return; }
    
    try {
      const reader = new FileReader();
      reader.onload = async (e) => {
        const base64 = e.target.result.split(',')[1];
        const res = await fetch(this.apiBase()+`/api/clients/${this.state.activeClient}/files`, {
          method: 'POST', headers: {'Content-Type':'application/json'},
          body: JSON.stringify({ ref: refEl.value.trim(), filename: file.name, mime: file.type, dataBase64: base64 })
        });
        if (!res.ok) { const err = await res.json(); throw new Error(err.error); }
        refEl.value = ''; fileEl.value = '';
        await this.reloadProfile('documents');
      };
      reader.readAsDataURL(file);
    } catch (e) { alert(e.message); }
  }
}

function initClientDatabaseModule() {
  window.clientDatabaseModule = new ClientDatabaseModule();
}

// Exposer pour usage dans page-main.js
window.initClientDatabaseModule = initClientDatabaseModule;