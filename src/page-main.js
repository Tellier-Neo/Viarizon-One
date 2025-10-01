// ============================================
// MAIN.JS - GESTION DE LA PAGE PRINCIPALE
// ============================================

document.addEventListener('DOMContentLoaded', function() {
    initMainPage();
});

function initMainPage() {
    // Attacher les événements aux outils
    attachToolEvents();
    
    // Afficher le message par défaut
    showDefaultMessage();
}

// Attacher les événements aux boutons d'outils
function attachToolEvents() {
    const toolItems = document.querySelectorAll('.tool-item');
    
    toolItems.forEach(item => {
        item.addEventListener('click', function() {
            // Retirer la classe active de tous les outils
            toolItems.forEach(tool => tool.classList.remove('active'));
            
            // Ajouter la classe active à l'outil cliqué
            this.classList.add('active');
            
            // Charger le module correspondant
            const toolId = this.id;
            loadModule(toolId);
        });
    });
}

// Charger un module spécifique
function loadModule(moduleName) {
    // Vider complètement le contenu
    const contentArea = document.getElementById('content-area');
    contentArea.innerHTML = '';
    
    // Supprimer l'ancien CSS de module
    const existingModuleCSS = document.getElementById('module-css');
    if (existingModuleCSS) {
        existingModuleCSS.remove();
    }
    
    // Charger le CSS et initialiser le module
    switch(moduleName) {
        case 'devis':
            loadModuleCSS('devis');
            window.devisManager = new DevisManager();
            break;
        case 'facture':
            loadModuleCSS('facture');
            window.factureManager = new FactureManager();
            break;
        case 'contrat':
            loadContratModule();
            break;
        case 'info-client':
            loadModuleCSS('devis'); // réutiliser style de base
            if (window.initClientDatabaseModule) {
                window.initClientDatabaseModule();
            } else {
                // Chargement dynamique si script pas encore présent
                const script = document.createElement('script');
                script.src = 'clientdatabase.js';
                script.onload = () => window.initClientDatabaseModule && window.initClientDatabaseModule();
                document.body.appendChild(script);
            }
            break;
        default:
            showDefaultMessage();
    }
}

// Charger le CSS d'un module
function loadModuleCSS(moduleName) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = `${moduleName}.css`;
    link.id = 'module-css';
    document.head.appendChild(link);
}



// Modules non implémentés
function loadContratModule() {
    const contentArea = document.getElementById('content-area');
    contentArea.innerHTML = `
        <div style="padding: 40px; text-align: center;">
            <h2>Module Contrat</h2>
            <p>Ce module sera implémenté prochainement.</p>
        </div>
    `;
}

function loadInfoClientModule() {
    const contentArea = document.getElementById('content-area');
    contentArea.innerHTML = `
        <div style="padding: 40px; text-align: center;">
            <h2>Module Information Client</h2>
            <p>Ce module sera implémenté prochainement.</p>
        </div>
    `;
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