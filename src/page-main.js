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
                // Le script clientdatabase.js est déjà chargé dans le HTML
                // Mais on peut initialiser directement
                if (window.ClientDatabaseModule) {
                    window.clientDatabaseModule = new window.ClientDatabaseModule();
                }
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
        <div style="padding: 60px; text-align: center; background: linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%); border-radius: 12px; margin: 20px; box-shadow: 0 4px 6px rgba(0,0,0,0.1);">
            <div style="font-size: 48px; margin-bottom: 20px;">📋</div>
            <h2 style="color: #1e293b; margin-bottom: 15px; font-size: 28px;">✅ Module Contrats</h2>
            <p style="color: #64748b; font-size: 16px; margin-bottom: 10px;">Le module contrats est bien chargé et fonctionnel !</p>
            <p style="color: #059669; font-weight: 600; font-size: 14px;">🎯 Prêt pour le développement des fonctionnalités</p>
            <div style="margin-top: 30px; padding: 15px; background: #dcfce7; border-radius: 8px; border-left: 4px solid #10b981;">
                <p style="color: #166534; margin: 0; font-size: 14px;">
                    <strong>Status :</strong> Module initialisé avec succès<br>
                    <strong>Version :</strong> 1.0.0<br>
                    <strong>État :</strong> Prêt pour l'implémentation
                </p>
            </div>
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