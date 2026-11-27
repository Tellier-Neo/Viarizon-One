// ============================================
// MAIN.JS - GESTION DE LA PAGE PRINCIPALE
// ============================================

document.addEventListener('DOMContentLoaded', function() {
    initMainPage().catch(error => {
        console.error('[APP] Impossible de charger les préférences.', error.message);
        attachToolEvents();
        loadModule('dashboard');
    });
});

async function initMainPage() {
    const stored = await window.crmBridge.getAppPreferences();
    applyAppPreferences(stored.preferences);

    // Attacher les événements aux outils
    attachToolEvents();
    
    loadModule('dashboard');
}

function applyAppPreferences(preferences) {
    if (!preferences) return;
    window.crmAppPreferences = preferences;
    document.documentElement.dataset.theme = preferences.appearance?.theme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.density = preferences.appearance?.density === 'comfortable' ? 'comfortable' : 'compact';
    document.documentElement.lang = preferences.documents?.locale || 'fr-FR';
    const themeCSS = document.getElementById('crm-theme-css');
    if (themeCSS) document.head.appendChild(themeCSS);
}
window.applyAppPreferences = applyAppPreferences;

// Attacher les événements aux boutons d'outils
function attachToolEvents() {
    const toolItems = document.querySelectorAll('.tool-item');
    
    toolItems.forEach(item => {
        item.addEventListener('click', function() {
            // Retirer la classe active de tous les outils
            toolItems.forEach(tool => tool.classList.remove('active'));
            toolItems.forEach(tool => tool.setAttribute('aria-pressed', 'false'));
            
            // Ajouter la classe active à l'outil cliqué
            this.classList.add('active');
            this.setAttribute('aria-pressed', 'true');
            
            // Charger le module correspondant
            const toolId = this.id;
            loadModule(toolId);
        });
    });
}

// Charger un module spécifique
function loadModule(moduleName) {
    const contentArea = document.getElementById('content-area');
    const moduleStyles = {
        devis: 'devis',
        facture: 'facture',
        'info-client': 'devis',
        'storage-settings': 'storage-settings'
    };
    setActiveModuleStyles(moduleStyles[moduleName] || null);
    contentArea.replaceChildren();
    
    // Charger le CSS et initialiser le module
    switch(moduleName) {
        case 'devis':
            window.devisManager = new DevisManager();
            break;
        case 'facture':
            window.factureManager = new FactureManager();
            break;
        case 'contrat':
            window.contratModule = new ContratModule();
            break;
        case 'cahier-charges':
            window.cahierChargesManager = new CahierChargesManager();
            break;
        case 'info-client':
            showPanelLoading(contentArea, 'Chargement des clients et projets…');
            if (window.initClientDatabaseModule) {
                window.initClientDatabaseModule();
            } else {
                // Le script clientdatabase.js est déjà chargé dans le HTML
                // Mais on peut initialiser directement
                if (window.ClientDatabaseModule) {
                    window.clientDatabaseModule = new window.ClientDatabaseModule();
                }
            }
            break;
        case 'storage-settings':
            window.storageSettingsModule = new StorageSettingsModule();
            break;
        case 'dashboard':
            loadDashboard();
            break;
        default:
            showDefaultMessage();
    }
}

function showPanelLoading(contentArea, message) {
    const status = document.createElement('p');
    status.className = 'module-loading';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.textContent = message;
    contentArea.append(status);
}

async function loadDashboard() {
    const contentArea = document.getElementById('content-area');
    contentArea.replaceChildren();
    const dashboard = document.createElement('main');
    dashboard.className = 'crm-dashboard';
    const heading = document.createElement('header');
    const title = document.createElement('h2');
    title.textContent = 'Vue d’ensemble';
    const refresh = document.createElement('button');
    refresh.type = 'button';
    refresh.className = 'btn outline';
    refresh.textContent = 'Actualiser';
    refresh.addEventListener('click', loadDashboard);
    heading.append(title, refresh);
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.textContent = 'Chargement des indicateurs…';
    dashboard.append(heading, status);
    contentArea.append(dashboard);

    try {
        const config = await window.crmBridge.getServerConfig();
        if (!config || !config.port || !config.token) throw new Error('Le serveur local n’est pas disponible.');
        const response = await fetch(`http://127.0.0.1:${config.port}/api/dashboard`, {
            headers: { 'X-CRM-Token': config.token }
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Impossible de charger les indicateurs.');
        status.remove();

        const metrics = document.createElement('section');
        metrics.className = 'dashboard-metrics';
        metrics.setAttribute('aria-label', 'Indicateurs CRM');
        for (const [label, value] of [
            ['Clients', result.clients],
            ['Prospects', result.prospects],
            ['Projets en cours', result.activeProjects],
            ['Tâches ouvertes', result.openTasks],
            ['Tâches en retard', result.overdueTasks],
            ['Factures échues', result.overdueInvoices],
            ['Brouillons', result.draftDocuments]
        ]) {
            const card = document.createElement('article');
            card.className = 'dashboard-card';
            const metric = document.createElement('strong');
            metric.textContent = String(value);
            const caption = document.createElement('span');
            caption.textContent = label;
            card.append(metric, caption);
            metrics.append(card);
        }
        dashboard.append(metrics);
        appendTaskSection(dashboard, 'Tâches en retard', result.overdueTaskList);
        appendTaskSection(dashboard, 'Prochaines échéances', result.upcomingTasks);
    } catch (error) {
        status.textContent = error.message;
        status.className = 'dashboard-error';
    }
}

function appendTaskSection(container, title, tasks) {
    const section = document.createElement('section');
    section.className = 'dashboard-task-section';
    const heading = document.createElement('h3');
    heading.textContent = title;
    const list = document.createElement('ul');
    if (!tasks.length) {
        const empty = document.createElement('li');
        empty.textContent = 'Aucune tâche.';
        list.append(empty);
    } else {
        tasks.forEach(task => {
            const item = document.createElement('li');
            const label = document.createElement('strong');
            label.textContent = task.title;
            const details = document.createElement('span');
            const dueDate = task.dueAt ? new Date(task.dueAt).toLocaleString(window.crmPreferences.locale()) : 'Sans échéance';
            details.textContent = `${task.clientName ? `${task.clientName} · ` : ''}${dueDate}`;
            item.append(label, details);
            list.append(item);
        });
    }
    section.append(heading, list);
    container.append(section);
}

// Les feuilles sont déjà chargées par main.html : on active celle du panneau courant.
function setActiveModuleStyles(moduleName) {
    const stylesheets = document.querySelectorAll('[id^="module-css-"]');
    stylesheets.forEach(stylesheet => {
        stylesheet.media = stylesheet.id === `module-css-${moduleName}` ? 'all' : 'not all';
    });
}



// Afficher le message par défaut
function showDefaultMessage() {
    const contentArea = document.getElementById('content-area');
    contentArea.innerHTML = `
        <div class="default">
            <h1>Veuillez sélectionner un outil pour commencer</h1>
        </div>
    `;
}
