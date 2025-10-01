// Module Client Database
class ClientDatabaseModule {
	constructor() {
		this.state = {
			clients: [],
			filtered: [],
			loading: false,
			error: null,
			filters: { q: '', type: 'ALL', statut: 'ALL', sort: 'alpha' },
			serverPort: null
		};
		this.init();
	}

	async init() {
		await this.resolveServerPort();
		this.renderSkeleton();
		this.loadClients();
	}

	async resolveServerPort() {
		try {
			if (window.require) {
				const { ipcRenderer } = window.require('electron');
				this.state.serverPort = await ipcRenderer.invoke('get-server-port');
			}
		} catch (e) {
			console.warn('Impossible de récupérer le port serveur:', e.message);
		}
	}

	apiBase() {
		return this.state.serverPort ? `http://127.0.0.1:${this.state.serverPort}` : null;
	}

	setLoading(v) {
		this.state.loading = v;
		const loader = document.getElementById('clientdb-loader');
		if (loader) loader.style.display = v ? 'block' : 'none';
	}

	async loadClients() {
		if (!this.apiBase()) {
			this.state.error = 'Serveur interne non disponible';
			this.renderMessage();
			return;
		}
		this.setLoading(true);
		try {
			const url = new URL(this.apiBase() + '/api/clients');
			const { q, type, statut } = this.state.filters;
			if (q) url.searchParams.set('q', q);
			if (type !== 'ALL') url.searchParams.set('type', type);
			if (statut !== 'ALL') url.searchParams.set('statut', statut);
			const res = await fetch(url.toString());
			const data = await res.json();
			this.state.clients = data.clients || [];
			this.applyFilters();
		} catch (e) {
			this.state.error = e.message;
			this.renderMessage();
		} finally {
			this.setLoading(false);
		}
	}

	applyFilters() {
		let rows = [...this.state.clients];
		const { sort } = this.state.filters;
		if (sort === 'alpha') rows.sort((a,b) => a.nom.localeCompare(b.nom));
		if (sort === 'recent') rows.sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt));
		this.state.filtered = rows;
		this.renderTableBody();
	}

	renderSkeleton() {
		const area = document.getElementById('content-area');
		area.innerHTML = `
			<div class="clientdb-container">
				<h2>Base Clients</h2>
				<div class="clientdb-filters">
					<input id="clientdb-search" placeholder="Recherche nom..." />
					<select id="clientdb-type">
						<option value="ALL">Tous types</option>
						<option value="Entreprise">Entreprises</option>
						<option value="Particulier">Particuliers</option>
					</select>
					<select id="clientdb-statut">
						<option value="ALL">Tous statuts</option>
						<option value="Prospect">Prospects</option>
						<option value="Client">Clients</option>
					</select>
					<select id="clientdb-sort">
						<option value="alpha">Tri A→Z</option>
						<option value="recent">Plus récents</option>
					</select>
					<button id="clientdb-refresh">Rafraîchir</button>
				</div>
				<div id="clientdb-loader" style="display:none;margin:10px 0;">Chargement...</div>
				<div id="clientdb-message" class="clientdb-message"></div>
				<div class="clientdb-table-wrapper">
					<table class="clientdb-table">
						<thead>
							<tr>
								<th>Nom</th>
								<th>Type</th>
								<th>Statut</th>
								<th>Devis</th>
								<th>Contrats</th>
								<th>Factures</th>
								<th>Email</th>
								<th>Téléphone</th>
								<th>Créé le</th>
							</tr>
						</thead>
						<tbody id="clientdb-tbody"></tbody>
					</table>
				</div>
			</div>
			<style>
				.clientdb-container { padding:20px; }
				.clientdb-filters { display:flex; gap:10px; flex-wrap:wrap; margin-bottom:15px; }
				.clientdb-filters input, .clientdb-filters select { padding:8px 10px; border:1px solid #cbd5e1; border-radius:6px; }
				.clientdb-filters button { background:#667eea; color:#fff; border:none; padding:8px 16px; border-radius:6px; cursor:pointer; }
				.clientdb-filters button:hover { background:#5a67d8; }
				.clientdb-table-wrapper { overflow:auto; border:1px solid #e2e8f0; border-radius:8px; }
				.clientdb-table { width:100%; border-collapse:collapse; font-size:14px; }
				.clientdb-table th { background:#f1f5f9; text-align:left; padding:8px; position:sticky; top:0; }
				.clientdb-table td { padding:8px; border-top:1px solid #e2e8f0; }
				.clientdb-table tbody tr:hover { background:#f8fafc; }
				.clientdb-message { margin:10px 0; color:#dc2626; font-weight:500; }
			</style>
		`;
		this.bindFilterEvents();
	}

	renderMessage() {
		const box = document.getElementById('clientdb-message');
			if (!box) return;
			if (this.state.error) {
				box.textContent = this.state.error;
				box.style.color = '#dc2626';
			} else if (this.state.filtered.length === 0) {
				box.textContent = 'Aucun client pour le moment. Ajoutez des données dans la base MySQL.';
				box.style.color = '#64748b';
			} else {
				box.textContent = '';
			}
	}

	renderTableBody() {
		const tbody = document.getElementById('clientdb-tbody');
		if (!tbody) return;
		tbody.innerHTML = this.state.filtered.map(c => `
			<tr>
				<td>${c.nom}</td>
				<td>${c.type}</td>
				<td>${c.statut}</td>
				<td>${c.devis.length ? c.devis.join('<br>') : '-'}</td>
				<td>${c.contrats.length ? c.contrats.join('<br>') : '-'}</td>
				<td>${c.factures.length ? c.factures.join('<br>') : '-'}</td>
				<td>${c.email}</td>
				<td>${c.telephone}</td>
				<td>${c.createdAt}</td>
			</tr>
		`).join('');
		this.renderMessage();
	}

	bindFilterEvents() {
		const search = document.getElementById('clientdb-search');
		const type = document.getElementById('clientdb-type');
		const statut = document.getElementById('clientdb-statut');
		const sort = document.getElementById('clientdb-sort');
		const refresh = document.getElementById('clientdb-refresh');

		search.addEventListener('input', () => { this.state.filters.q = search.value; this.loadClients(); });
		type.addEventListener('change', () => { this.state.filters.type = type.value; this.loadClients(); });
		statut.addEventListener('change', () => { this.state.filters.statut = statut.value; this.loadClients(); });
		sort.addEventListener('change', () => { this.state.filters.sort = sort.value; this.applyFilters(); });
		refresh.addEventListener('click', () => this.loadClients());
	}
}

function initClientDatabaseModule() {
	window.clientDatabaseModule = new ClientDatabaseModule();
}

// Exposer pour usage dans page-main.js si besoin futur
window.initClientDatabaseModule = initClientDatabaseModule;
