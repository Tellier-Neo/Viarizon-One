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
            window.contratModule = new ContratModule();
            break;
        case 'cahier-charges':
            loadModuleCSS('cahiercharges');
            window.cahierChargesManager = new CahierChargesManager();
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
function loadCahierChargesModule() {
    const contentArea = document.getElementById('content-area');
    contentArea.innerHTML = `
        <div style="padding: 60px; text-align: center; background: linear-gradient(135deg, #fef3c7 0%, #fbbf24 100%); border-radius: 16px; margin: 20px; box-shadow: 0 8px 25px rgba(251, 191, 36, 0.25);">
            <div style="font-size: 64px; margin-bottom: 25px; animation: bounce 2s infinite;">📝</div>
            <h1 style="color: #92400e; margin-bottom: 20px; font-size: 32px; font-weight: 800;">✅ Créateur de Cahier des Charges</h1>
            <p style="color: #a16207; font-size: 18px; margin-bottom: 15px; font-weight: 500;">Module chargé avec succès !</p>
            <p style="color: #d97706; font-weight: 600; font-size: 16px; margin-bottom: 30px;">🚀 Interface prête pour le développement</p>
            
            <div style="display: flex; justify-content: center; gap: 20px; margin: 30px 0;">
                <div style="background: white; padding: 20px; border-radius: 12px; box-shadow: 0 4px 6px rgba(0,0,0,0.1); min-width: 200px;">
                    <div style="font-size: 32px; margin-bottom: 10px;">📋</div>
                    <h3 style="color: #92400e; margin: 0; font-size: 16px;">Spécifications</h3>
                    <p style="color: #a16207; margin: 5px 0 0 0; font-size: 14px;">Définition des besoins</p>
                </div>
                <div style="background: white; padding: 20px; border-radius: 12px; box-shadow: 0 4px 6px rgba(0,0,0,0.1); min-width: 200px;">
                    <div style="font-size: 32px; margin-bottom: 10px;">🎯</div>
                    <h3 style="color: #92400e; margin: 0; font-size: 16px;">Objectifs</h3>
                    <p style="color: #a16207; margin: 5px 0 0 0; font-size: 14px;">Définition des buts</p>
                </div>
                <div style="background: white; padding: 20px; border-radius: 12px; box-shadow: 0 4px 6px rgba(0,0,0,0.1); min-width: 200px;">
                    <div style="font-size: 32px; margin-bottom: 10px;">⚡</div>
                    <h3 style="color: #92400e; margin: 0; font-size: 16px;">Fonctionnalités</h3>
                    <p style="color: #a16207; margin: 5px 0 0 0; font-size: 14px;">Liste des features</p>
                </div>
            </div>
            
            <div style="margin-top: 40px; padding: 20px; background: rgba(255,255,255,0.9); border-radius: 12px; border-left: 6px solid #d97706;">
                <div style="display: flex; align-items: center; justify-content: center; gap: 15px; margin-bottom: 15px;">
                    <div style="font-size: 24px;">🔧</div>
                    <h3 style="color: #92400e; margin: 0; font-size: 20px;">État du Module</h3>
                </div>
                <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 20px; text-align: left;">
                    <div>
                        <strong style="color: #92400e;">Status :</strong><br>
                        <span style="color: #059669;">✅ Initialisé avec succès</span>
                    </div>
                    <div>
                        <strong style="color: #92400e;">Version :</strong><br>
                        <span style="color: #6366f1;">📦 v1.0.0</span>
                    </div>
                    <div>
                        <strong style="color: #92400e;">Prêt pour :</strong><br>
                        <span style="color: #7c3aed;">🚀 Développement complet</span>
                    </div>
                </div>
            </div>
        </div>
        
        <style>
            @keyframes bounce {
                0%, 20%, 50%, 80%, 100% { transform: translateY(0); }
                40% { transform: translateY(-10px); }
                60% { transform: translateY(-5px); }
            }
        </style>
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