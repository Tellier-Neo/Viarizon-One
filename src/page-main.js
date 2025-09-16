// ============================================
// MAIN.JS - GESTION DE LA PAGE PRINCIPALE
// ============================================

document.addEventListener('DOMContentLoaded', function() {
    initMainPage();
});

function initMainPage() {
    // Charger le CSS du module actif
    loadModuleCSS();
    
    // Attacher les événements aux outils
    attachToolEvents();
    
    // Afficher le message par défaut
    showDefaultMessage();
}

// Charger le CSS d'un module
function loadModuleCSS(moduleName = null) {
    // Supprimer l'ancien CSS de module s'il existe
    const existingModuleCSS = document.getElementById('module-css');
    if (existingModuleCSS) {
        existingModuleCSS.remove();
    }
    
    // Charger le nouveau CSS si nécessaire
    if (moduleName) {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = `${moduleName}.css`;
        link.id = 'module-css';
        document.head.appendChild(link);
    }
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
    // Charger le CSS du module
    loadModuleCSS(moduleName);
    
    // Charger le script du module et l'initialiser
    switch(moduleName) {
        case 'devis':
            loadDevisModule();
            break;
        case 'contrat':
            loadContratModule();
            break;
        case 'facture':
            loadFactureModule();
            break;
        case 'info-client':
            loadInfoClientModule();
            break;
        default:
            showDefaultMessage();
    }
}

// Chargement du module devis
function loadDevisModule() {
    // Charger le script devis.js s'il n'est pas déjà chargé
    if (!window.DevisManager) {
        const script = document.createElement('script');
        script.src = 'devis.js';
        script.onload = function() {
            // Une fois le script chargé, initialiser le module
            initDevis();
        };
        document.head.appendChild(script);
    } else {
        // Si déjà chargé, initialiser directement
        initDevis();
    }
}

// Chargement du module contrat (à implémenter)
function loadContratModule() {
    const contentArea = document.getElementById('content-area');
    contentArea.innerHTML = `
        <div style="padding: 40px; text-align: center;">
            <h2>Module Contrat</h2>
            <p>Ce module sera implémenté prochainement.</p>
        </div>
    `;
}

// Chargement du module facture (à implémenter)
function loadFactureModule() {
    const contentArea = document.getElementById('content-area');
    contentArea.innerHTML = `
        <div style="padding: 40px; text-align: center;">
            <h2>Module Facture</h2>
            <p>Ce module sera implémenté prochainement.</p>
        </div>
    `;
}

// Chargement du module info client (à implémenter)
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