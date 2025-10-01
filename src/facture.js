// ============================================
// MODULE FACTURE - VERSION DE BASE SIMPLE
// ============================================

class FactureManager {
    constructor() {
        this.prestations = [];
        this.currentEditIndex = -1;
        this.factureData = {
            numero: '',
            date: new Date().toLocaleDateString('fr-FR'),
            dateEcheance: this.calculateEcheance(),
            type: 'ACMP', // ACMP, LVF, DSVP
            clientType: 'B2C', // B2C ou B2B
            references: {
                devis: '',
                contrat: '',
                cahierCharges: ''
            },
            expediteur: {},
            destinataire: {},
            banque: {
                rib: '',
                nomBanque: '',
                titulaire: ''
            },
            prestations: [],
            total: 0,
            penaliteAnnulation: ''
        };
        this.factureData.numero = this.generateFactureNumber();
        this.init();
    }

    // Génération du numéro de facture selon le type
    generateFactureNumber() {
        const randomNum = Math.floor(Math.random() * 10000000).toString().padStart(7, '0');
        switch(this.factureData.type) {
            case 'ACMP':
                return 'FAC' + randomNum + 'ACMP';
            case 'LVF':
                return 'FAC' + randomNum + 'LVF';
            case 'DSVP':
                return 'FAC' + randomNum + 'DSVP';
            default:
                return 'FAC' + randomNum + 'ACMP';
        }
    }

    // Calcul de l'échéance (14 jours ouvrés)
    calculateEcheance() {
        const today = new Date();
        let workingDays = 0;
        let currentDate = new Date(today);
        
        // Jours fériés français 2025
        const holidays = [
            '2025-01-01', '2025-04-21', '2025-05-01', '2025-05-08',
            '2025-05-29', '2025-06-09', '2025-07-14', '2025-08-15',
            '2025-11-01', '2025-11-11', '2025-12-25'
        ];

        while (workingDays < 14) {
            currentDate.setDate(currentDate.getDate() + 1);
            const dayOfWeek = currentDate.getDay();
            const dateString = currentDate.toISOString().split('T')[0];
            
            // Si ce n'est ni samedi (6) ni dimanche (0) ni jour férié
            if (dayOfWeek !== 0 && dayOfWeek !== 6 && !holidays.includes(dateString)) {
                workingDays++;
            }
        }
        
        return currentDate.toLocaleDateString('fr-FR');
    }

    // Label du type de facture
    getTypeLabel() {
        switch(this.factureData.type) {
            case 'ACMP': return 'Acompte (30%)';
            case 'LVF': return 'Livraison finale';
            case 'DSVP': return 'Diverses prestations';
            default: return this.factureData.type;
        }
    }

    // Initialisation du module
    init() {
        // MARQUEUR: Rendre disponible globalement pour les boutons onclick
        if (typeof window !== 'undefined') {
            window.factureManager = this;
        }
        
        this.render();
    }

    // Rendu du module facture - ÉTAPE 1 : Informations de base
    render() {
        const contentArea = document.getElementById('content-area');
        contentArea.innerHTML = `
            <div class="devis-container">
                <div class="devis-header">
                    <h1>Créateur de Facture</h1>
                    <div class="devis-info">
                        <span><strong>N° Facture:</strong> ${this.factureData.numero}</span>
                        <span><strong>Date:</strong> ${this.factureData.date}</span>
                        <span><strong>Échéance:</strong> ${this.factureData.dateEcheance}</span>
                        <span><strong>Type:</strong> ${this.getTypeLabel()}</span>
                    </div>
                </div>

                <div class="devis-form">
                    <!-- Type de facture -->
                    <div class="form-section">
                        <h3>Type de facture</h3>
                        <div class="client-type">
                            <label>
                                <input type="radio" name="factureType" value="ACMP" ${this.factureData.type === 'ACMP' ? 'checked' : ''}> 
                                Facture d'acompte (30%)
                            </label>
                            <label>
                                <input type="radio" name="factureType" value="LVF" ${this.factureData.type === 'LVF' ? 'checked' : ''}> 
                                Facture de livraison finale (solde)
                            </label>
                            <label>
                                <input type="radio" name="factureType" value="DSVP" ${this.factureData.type === 'DSVP' ? 'checked' : ''}> 
                                Facture diverses prestations
                            </label>
                        </div>
                    </div>

                    <!-- Type de client -->
                    <div class="form-section">
                        <h3>Type de client</h3>
                        <div class="client-type">
                            <label>
                                <input type="radio" name="clientType" value="B2C" ${this.factureData.clientType === 'B2C' ? 'checked' : ''}> 
                                Particulier (B2C)
                            </label>
                            <label>
                                <input type="radio" name="clientType" value="B2B" ${this.factureData.clientType === 'B2B' ? 'checked' : ''}> 
                                Entreprise (B2B)
                            </label>
                        </div>
                        <div style="margin-top: 15px; padding: 10px; background: #f8f9fa; border-radius: 5px; font-size: 0.9em; color: #666;">
                            ${this.factureData.clientType === 'B2C' ? 
                                '💡 <strong>Particulier (B2C) :</strong> TVA non applicable (Auto-entrepreneur), formulaires simplifiés' : 
                                '💼 <strong>Entreprise (B2B) :</strong> TVA non applicable (Auto-entrepreneur), SIRET requis, mentions B2B légales'
                            }
                        </div>
                    </div>

                    <!-- Références -->
                    <div class="form-section">
                        <h3>Références et Liaisons</h3>
                        <div class="form-grid">
                            <input type="text" id="ref-devis" placeholder="Numéro de devis lié (obligatoire)" value="${this.factureData.references.devis}" required>
                            <input type="text" id="ref-contrat" placeholder="Numéro de contrat lié (obligatoire)" value="${this.factureData.references.contrat}" required>
                            <input type="text" id="ref-cahier" placeholder="Référence cahier des charges (optionnel)" value="${this.factureData.references.cahierCharges}">
                        </div>
                        <div style="margin-top: 10px; padding: 10px; background: #e3f2fd; border-radius: 6px; font-size: 0.9em; color: #1565c0;">
                            🔗 <strong>Liaison obligatoire :</strong> Cette facture doit être liée à un devis et un contrat existants pour assurer la traçabilité légale.
                        </div>
                    </div>

                    <!-- Expéditeur -->
                    <div class="form-section">
                        <h3>Expéditeur (Auto-entrepreneur)</h3>
                        <div class="form-grid">
                            <input type="text" id="exp-nom" placeholder="Nom de l'entreprise / Raison sociale" value="${this.factureData.expediteur.nom || ''}">
                            <input type="text" id="exp-dirigeant" placeholder="Nom du dirigeant" value="${this.factureData.expediteur.dirigeant || ''}">
                            <input type="text" id="exp-adresse" placeholder="Adresse de l'entreprise" value="${this.factureData.expediteur.adresse || ''}">
                            <input type="text" id="exp-telephone" placeholder="Téléphone professionnel" value="${this.factureData.expediteur.telephone || ''}">
                            <input type="email" id="exp-email" placeholder="Email professionnel" value="${this.factureData.expediteur.email || ''}">
                            <input type="text" id="exp-siret" placeholder="Numéro SIRET" value="${this.factureData.expediteur.siret || ''}">
                        </div>
                    </div>

                    <!-- Destinataire -->
                    <div class="form-section">
                        <h3>Destinataire</h3>
                        <div class="form-grid">
                            ${this.factureData.clientType === 'B2B' ? `
                                <input type="text" id="dest-nom" placeholder="Nom de l'entreprise" value="${this.factureData.destinataire.nom || ''}">
                                <input type="text" id="dest-statut" placeholder="Statut légal (SARL, SAS, etc.)" value="${this.factureData.destinataire.statut || ''}">
                                <input type="text" id="dest-siret" placeholder="Numéro SIRET" value="${this.factureData.destinataire.siret || ''}">
                                <input type="text" id="dest-adresse" placeholder="Adresse de l'entreprise" value="${this.factureData.destinataire.adresse || ''}">
                                <input type="email" id="dest-email" placeholder="Email (optionnel)" value="${this.factureData.destinataire.email || ''}">
                                <input type="text" id="dest-telephone" placeholder="Téléphone (optionnel)" value="${this.factureData.destinataire.telephone || ''}">
                            ` : `
                                <input type="text" id="dest-nom" placeholder="Nom Prénom" value="${this.factureData.destinataire.nom || ''}">
                                <input type="text" id="dest-adresse" placeholder="Adresse" value="${this.factureData.destinataire.adresse || ''}">
                                <input type="text" id="dest-telephone" placeholder="Téléphone" value="${this.factureData.destinataire.telephone || ''}">
                                <input type="email" id="dest-email" placeholder="Email" value="${this.factureData.destinataire.email || ''}">
                            `}
                        </div>
                    </div>

                    <!-- Informations bancaires -->
                    <div class="form-section">
                        <h3>Informations Bancaires</h3>
                        <div class="form-grid">
                            <input type="text" id="banque-rib" placeholder="RIB/IBAN" value="${this.factureData.banque.rib}">
                            <input type="text" id="banque-nom" placeholder="Nom de la banque" value="${this.factureData.banque.nomBanque}">
                            <input type="text" id="banque-titulaire" placeholder="Titulaire du compte" value="${this.factureData.banque.titulaire}">
                        </div>
                    </div>

                    ${this.factureData.type === 'ACMP' ? `
                    <!-- Clause d'annulation pour acompte -->
                    <div class="form-section">
                        <h3>Clause d'Annulation (Facture d'Acompte)</h3>
                        <div class="form-grid">
                            <input type="number" id="penalite-montant" placeholder="Montant de l'amende d'annulation (€)" value="${this.factureData.penaliteAnnulation || ''}" step="0.01" min="0">
                        </div>
                        <div style="margin-top: 15px; padding: 15px; background: #fff3cd; border-left: 4px solid #ffc107; border-radius: 6px;">
                            <h4 style="color: #856404; margin-top: 0; margin-bottom: 10px;">⚠️ Clause Contractuelle Importante</h4>
                            <p style="margin: 5px 0; font-size: 0.9em; color: #856404; line-height: 1.4;">
                                <strong>En cas de non-paiement de cet acompte avant l'échéance (${this.factureData.dateEcheance}) :</strong>
                            </p>
                            <ul style="margin: 10px 0 10px 20px; font-size: 0.9em; color: #856404; line-height: 1.4;">
                                <li>Le contrat n° <strong>${this.factureData.references.contrat || '[N° CONTRAT]'}</strong> sera automatiquement annulé</li>
                                <li>Le client devra s'acquitter d'une amende d'annulation de <strong>${this.factureData.penaliteAnnulation || '[MONTANT]'}€</strong></li>
                                <li>Aucune prestation ne sera réalisée</li>
                                <li>Cette clause fait partie intégrante du contrat signé</li>
                            </ul>
                        </div>
                    </div>
                    ` : ''}

                    <!-- Prestations -->
                    <div class="form-section">
                        <h3>Prestations</h3>
                        <div class="add-prestation">
                            <input type="text" id="prestation-nom" placeholder="Nom de la prestation">
                            <select id="prestation-type">
                                <option value="pourcentage">Prestation normale (30% acompte / 70% solde)</option>
                                <option value="fixe">Frais fixe (payé intégralement avec l'acompte)</option>
                            </select>
                            <input type="number" id="prestation-prix" placeholder="Prix HT (€)" step="0.01" min="0">
                            <button id="add-prestation-btn">Ajouter</button>
                        </div>
                        <div id="prestations-list">
                            ${this.renderPrestations()}
                        </div>
                        <div class="devis-total">
                            ${this.renderTotal()}
                        </div>
                    </div>

                    <!-- Boutons d'action -->
                    <div class="devis-actions">
                        <button id="generate-pdf-btn" class="generate-btn">Générer PDF</button>
                        <button id="preview-btn" class="preview-btn">Aperçu</button>
                        <button id="reset-btn" class="reset-btn">Réinitialiser</button>
                    </div>


                </div>
            </div>
        `;

        // Attacher les événements pour les changements
        this.attachTypeEvents();
        this.attachFieldEvents();
    }

    // Attacher les événements pour les changements
    attachTypeEvents() {
        // Type de facture
        const typeRadios = document.querySelectorAll('input[name="factureType"]');
        typeRadios.forEach(radio => {
            radio.addEventListener('change', (e) => {
                this.factureData.type = e.target.value;
                // Regénérer le numéro si le type change
                this.factureData.numero = this.generateFactureNumber();
                this.render(); // Re-render pour mettre à jour l'affichage
            });
        });

        // Type de client
        const clientRadios = document.querySelectorAll('input[name="clientType"]');
        clientRadios.forEach(radio => {
            radio.addEventListener('change', (e) => {
                this.factureData.clientType = e.target.value;
                this.render(); // Re-render pour mettre à jour l'affichage conditionnel
            });
        });
    }

    // Attacher les événements pour la sauvegarde automatique des champs
    attachFieldEvents() {
        const fields = [
            'ref-devis', 'ref-contrat', 'ref-cahier',
            'exp-nom', 'exp-dirigeant', 'exp-adresse', 'exp-telephone', 'exp-email', 'exp-siret',
            'dest-nom', 'dest-statut', 'dest-siret', 'dest-adresse', 'dest-telephone', 'dest-email',
            'banque-rib', 'banque-nom', 'banque-titulaire', 'penalite-montant'
        ];

        // Événement pour ajouter prestation
        const addBtn = document.getElementById('add-prestation-btn');
        if (addBtn) {
            addBtn.addEventListener('click', () => this.addPrestation());
        }

        // Événements pour les boutons d'actions
        const generateBtn = document.getElementById('generate-pdf-btn');
        if (generateBtn) {
            generateBtn.addEventListener('click', () => this.generatePDF());
        }

        const previewBtn = document.getElementById('preview-btn');
        if (previewBtn) {
            previewBtn.addEventListener('click', () => this.previewFacture());
        }

        const resetBtn = document.getElementById('reset-btn');
        if (resetBtn) {
            resetBtn.addEventListener('click', () => this.resetFacture());
        }

        fields.forEach(fieldId => {
            const field = document.getElementById(fieldId);
            if (field) {
                field.addEventListener('input', (e) => {
                    this.saveFieldValue(fieldId, e.target.value);
                });
            }
        });
    }

    // Sauvegarder la valeur d'un champ
    saveFieldValue(fieldId, value) {
        if (fieldId.startsWith('ref-')) {
            const key = fieldId.replace('ref-', '');
            if (key === 'cahier') {
                this.factureData.references.cahierCharges = value;
            } else {
                this.factureData.references[key] = value;
            }
        } else if (fieldId.startsWith('exp-')) {
            const key = fieldId.replace('exp-', '');
            this.factureData.expediteur[key] = value;
        } else if (fieldId.startsWith('dest-')) {
            const key = fieldId.replace('dest-', '');
            this.factureData.destinataire[key] = value;
        } else if (fieldId.startsWith('banque-')) {
            const key = fieldId.replace('banque-', '');
            if (key === 'nom') {
                this.factureData.banque.nomBanque = value;
            } else {
                this.factureData.banque[key] = value;
            }
        } else if (fieldId === 'penalite-montant') {
            this.factureData.penaliteAnnulation = value;
        }
    }

    // Rendu des prestations
    renderPrestations() {
        if (this.factureData.prestations.length === 0) {
            return '<div class="no-prestations">Aucune prestation ajoutée</div>';
        }

        return this.factureData.prestations.map((prestation, index) => {
            let displayTotal = prestation.prix;
            let typeLabel = '';
            
            // MARQUEUR CALCUL: FIXE ou VARIABLE
            if (prestation.type === 'pourcentage') { // VARIABLE - soumis à acompte 30%
                if (this.factureData.type === 'ACMP') {
                    displayTotal = prestation.prix * 0.30;
                    typeLabel = '(Acompte 30%)';
                } else {
                    displayTotal = prestation.prix * 0.70;
                    typeLabel = '(Solde 70%)';
                }
            } else if (prestation.type === 'fixe') { // FIXE - montant complet avec acompte
                if (this.factureData.type === 'ACMP') {
                    displayTotal = prestation.prix;
                    typeLabel = '(Frais fixe - payé avec acompte)';
                } else {
                    displayTotal = 0;
                    typeLabel = '(Frais fixe - déjà payé)';
                }
            }
            
            return `
            <div class="prestation-item">
                <div class="prestation-details">
                    <strong>${prestation.nom}</strong>
                    <span class="prestation-type">${typeLabel}</span>
                    <span>Prix total: ${prestation.prix}€</span>
                    <span>Total facturé: ${displayTotal.toFixed(2)}€</span>
                </div>
                <div class="prestation-actions">
                    <button type="button" onclick="window.factureManager.editPrestation(${index})">Modifier</button>
                    <button type="button" onclick="window.factureManager.deletePrestation(${index})">Supprimer</button>
                </div>
            </div>
            `;
        }).join('');
    }

    // Rendu du total avec mentions légales complètes
    renderTotal() {
        const total = this.calculateTotal();
        
        const totalLabel = this.factureData.type === 'ACMP' ? 'Total à payer:' : 'Solde restant à payer:';
        
        return `
            <div class="total-container">
                <div class="total-final">
                    <span>${totalLabel}</span>
                    <span>${total.toFixed(2)}€</span>
                </div>
                <div class="mentions-legales">
                    <p><strong>TVA non applicable, art. 293 B du CGI</strong> (Auto-entrepreneur)</p>
                    <p><strong>Échéance :</strong> ${this.factureData.dateEcheance}</p>
                    ${this.factureData.type !== 'ACMP' ? `
                    <p><strong>Pénalités de retard :</strong> 3 fois le taux d'intérêt légal + 40€ de frais</p>
                    ` : ''}
                </div>
            </div>
        `;
    }

    // Calcul du total
    calculateTotal() {
        let totalVariable = 0; // MARQUEUR: Prestations variables (30%/70%)
        let totalFixe = 0;     // MARQUEUR: Frais fixes (complet/0)
        
        this.factureData.prestations.forEach(prestation => {
            if (prestation.type === 'pourcentage') { // VARIABLE
                totalVariable += prestation.prix;
            } else if (prestation.type === 'fixe') { // FIXE
                totalFixe += prestation.prix;
            }
        });
        
        let finalTotal = 0;
        
        if (this.factureData.type === 'ACMP') {
            // ACOMPTE: 30% du variable + 100% du fixe
            finalTotal = (totalVariable * 0.30) + totalFixe;
        } else {
            // FINAL: 70% du variable + 0% du fixe (frais déjà payés avec l'acompte)
            finalTotal = (totalVariable * 0.70) + 0;
        }
        
        // DEBUG: Console pour vérification
        console.log(`[${this.factureData.type}] Variable: ${totalVariable}€, Fixe: ${totalFixe}€, Total: ${finalTotal}€`);
        
        return finalTotal;
    }

    // Ajouter une prestation
    addPrestation() {
        const nom = document.getElementById('prestation-nom').value.trim();
        const type = document.getElementById('prestation-type').value;
        const prix = parseFloat(document.getElementById('prestation-prix').value) || 0;

        if (!nom || prix <= 0) {
            alert('Veuillez remplir tous les champs correctement');
            return;
        }

        // MARQUEUR: Stockage du prix et type, calcul fait dans calculateTotal()
        let total = prix; // Stockage du prix de base

        if (this.currentEditIndex >= 0) {
            this.factureData.prestations[this.currentEditIndex] = { nom, type, prix };
            this.currentEditIndex = -1;
        } else {
            this.factureData.prestations.push({ nom, type, prix });
        }

        // Vider les champs
        document.getElementById('prestation-nom').value = '';
        document.getElementById('prestation-type').value = 'pourcentage';
        document.getElementById('prestation-prix').value = '';

        this.updateTotal();
        this.updatePrestationDisplay();
    }

    // Modifier une prestation
    editPrestation(index) {
        const prestation = this.factureData.prestations[index];
        document.getElementById('prestation-nom').value = prestation.nom;
        document.getElementById('prestation-type').value = prestation.type || 'pourcentage';
        document.getElementById('prestation-prix').value = prestation.prix;
        this.currentEditIndex = index;
    }

    // Supprimer une prestation
    deletePrestation(index) {
        if (confirm('Êtes-vous sûr de vouloir supprimer cette prestation ?')) {
            this.factureData.prestations.splice(index, 1);
            this.updateTotal();
            this.updatePrestationDisplay();
        }
    }

    // Mettre à jour l'affichage des prestations
    updatePrestationDisplay() {
        const listContainer = document.getElementById('prestations-list');
        const totalContainer = document.querySelector('.devis-total');
        
        if (listContainer) {
            listContainer.innerHTML = this.renderPrestations();
        }
        if (totalContainer) {
            totalContainer.innerHTML = this.renderTotal();
        }
        
        // MARQUEUR: Assurer que factureManager est disponible globalement
        if (typeof window !== 'undefined') {
            window.factureManager = this;
        }
    }

    // Mettre à jour le total
    updateTotal() {
        this.factureData.total = this.calculateTotal();
    }

    // Générer le PDF
    async generatePDF() {
        const { ipcRenderer } = require('electron');
        const path = require('path');
        const os = require('os');
        const fs = require('fs');
        
        try {
            const factureHTML = this.generateFactureHTML();
            
            // Créer le dossier Factures sur le bureau
            const desktopPath = path.join(os.homedir(), 'Desktop');
            const facturesDir = path.join(desktopPath, 'Factures');
            
            if (!fs.existsSync(facturesDir)) {
                fs.mkdirSync(facturesDir, { recursive: true });
            }

            const fileName = `Facture_${this.factureData.numero}_${new Date().toISOString().split('T')[0]}.pdf`;
            const filePath = path.join(facturesDir, fileName);

            const result = await ipcRenderer.invoke('save-pdf', {
                path: filePath,
                html: factureHTML
            });

            if (result.success) {
                alert(`Facture générée avec succès !\nSauvegardée dans : ${filePath}`);
            } else {
                alert('Erreur lors de la génération du PDF');
            }
        } catch (error) {
            alert('Erreur lors de la génération du PDF : ' + error.message);
        }
    }

    // Générer le HTML de la facture pour PDF
    generateFactureHTML() {
        const finalTotal = this.calculateTotal(); // Le calcul est déjà correct dans calculateTotal()
        
        // MARQUEUR: Calcul du total brut pour affichage (somme de tous les prix de base)
        const totalBrut = this.factureData.prestations.reduce((sum, p) => sum + p.prix, 0);

        // Logo simple (même que devis)
        const logoBase64 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

        return `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <title>Facture ${this.factureData.numero}</title>
            <style>
                body { font-family: Arial, sans-serif; margin: 0; padding: 20px; color: #333; }
                .header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 30px; border-bottom: 2px solid #007cba; padding-bottom: 20px; }
                .logo { max-width: 150px; max-height: 80px; }
                .title { color: #007cba; font-size: 28px; font-weight: bold; }
                .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 30px; margin-bottom: 30px; }
                .info-section h3 { color: #007cba; border-bottom: 1px solid #007cba; padding-bottom: 5px; }
                .facture-details { text-align: right; margin-bottom: 30px; }
                .facture-details div { margin-bottom: 5px; }
                .prestations-table { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
                .prestations-table th, .prestations-table td { border: 1px solid #ddd; padding: 10px; text-align: left; }
                .prestations-table th { background-color: #007cba; color: white; }
                .total-section { text-align: right; margin-bottom: 30px; }
                .total-line { margin-bottom: 5px; font-size: 14px; }
                .total-final { font-weight: bold; font-size: 18px; color: #007cba; border-top: 2px solid #007cba; padding-top: 10px; }
                .mentions-legales { font-size: 10px; color: #666; margin-top: 30px; border-top: 1px solid #ddd; padding-top: 15px; }
                .prestation-type { font-size: 0.9em; color: #666; font-style: italic; }
            </style>
        </head>
        <body>
            <div class="header">
                <img src="${logoBase64}" alt="Logo" class="logo">
                <div class="title">FACTURE</div>
            </div>

            <div class="facture-details">
                <div><strong>Numéro:</strong> ${this.factureData.numero}</div>
                <div><strong>Date:</strong> ${this.factureData.date}</div>
                <div><strong>Échéance:</strong> ${this.factureData.dateEcheance}</div>
                <div><strong>Type:</strong> ${this.getTypeLabel()}</div>
            </div>

            ${this.hasReferences() ? `
            <div style="margin-bottom: 20px;">
                <strong>Références:</strong>
                ${this.factureData.references.devis ? `<div>Devis: ${this.factureData.references.devis}</div>` : ''}
                ${this.factureData.references.contrat ? `<div>Contrat: ${this.factureData.references.contrat}</div>` : ''}
                ${this.factureData.references.cahierCharges ? `<div>Cahier des charges: ${this.factureData.references.cahierCharges}</div>` : ''}
            </div>
            ` : ''}

            <div class="info-grid">
                <div class="info-section">
                    <h3>EXPÉDITEUR</h3>
                    <div>${this.factureData.expediteur.nom || ''}</div>
                    <div>${this.factureData.expediteur.adresse || ''}</div>
                    <div>${this.factureData.expediteur.email || ''}</div>
                    <div>${this.factureData.expediteur.telephone || ''}</div>
                    ${this.factureData.expediteur.siret ? `<div><strong>SIRET:</strong> ${this.factureData.expediteur.siret}</div>` : ''}
                </div>
                <div class="info-section">
                    <h3>DESTINATAIRE</h3>
                    <div>${this.factureData.destinataire.nom || ''}</div>
                    <div>${this.factureData.destinataire.adresse || ''}</div>
                    <div>${this.factureData.destinataire.email || ''}</div>
                    <div>${this.factureData.destinataire.telephone || ''}</div>
                    ${this.factureData.destinataire.siret ? `<div><strong>SIRET:</strong> ${this.factureData.destinataire.siret}</div>` : ''}
                </div>
            </div>

            <table class="prestations-table">
                <thead>
                    ${this.factureData.type === 'ACMP' ? `
                    <tr>
                        <th style="text-align: left; padding: 12px; border-bottom: 2px solid #667eea; width: 60%;">Description</th>
                        <th style="text-align: right; padding: 12px; border-bottom: 2px solid #667eea; width: 20%;">Prix de base</th>
                        <th style="text-align: right; padding: 12px; border-bottom: 2px solid #667eea; width: 20%;">Montant facturé</th>
                    </tr>
                    ` : `
                    <tr>
                        <th style="text-align: left; padding: 12px; border-bottom: 2px solid #667eea; width: 50%;">Nom de la prestation</th>
                        <th style="text-align: right; padding: 12px; border-bottom: 2px solid #667eea; width: 25%;">Montant total</th>
                        <th style="text-align: right; padding: 12px; border-bottom: 2px solid #667eea; width: 25%;">Acompte versé</th>
                    </tr>
                    `}
                </thead>
                <tbody>
                    ${this.factureData.prestations.map(p => {
                        let description = p.nom;
                        let displayTotal = p.prix;
                        let acompteVerse = 0;
                        
                        if (this.factureData.type === 'ACMP') {
                            // FACTURE D'ACOMPTE
                            if (p.type === 'pourcentage') { // VARIABLE
                                displayTotal = p.prix * 0.30;
                                description += ' <span style="color: #667eea; font-size: 0.9em;">(Acompte 30%)</span>';
                            } else if (p.type === 'fixe') { // FIXE
                                displayTotal = p.prix;
                                description += ' <span style="color: #10b981; font-size: 0.9em;">(Frais fixe)</span>';
                            }
                            
                            return `
                            <tr style="border-bottom: 1px solid #e5e7eb;">
                                <td style="padding: 12px; vertical-align: top;">${description}</td>
                                <td style="padding: 12px; text-align: right; color: #6b7280;">${p.prix.toFixed(2)} €</td>
                                <td style="padding: 12px; text-align: right; font-weight: bold; color: #111827;">${displayTotal.toFixed(2)} €</td>
                            </tr>
                            `;
                        } else {
                            // FACTURE FINALE - Affichage Nom | Montant total | Acompte
                            if (p.type === 'pourcentage') { // VARIABLE
                                acompteVerse = p.prix * 0.30;
                            } else if (p.type === 'fixe') { // FIXE
                                acompteVerse = p.prix;
                            }
                            
                            return `
                            <tr style="border-bottom: 1px solid #e5e7eb;">
                                <td style="padding: 12px; vertical-align: top;">${description}</td>
                                <td style="padding: 12px; text-align: right; font-weight: bold; color: #111827;">${p.prix.toFixed(2)} €</td>
                                <td style="padding: 12px; text-align: right; color: #10b981; font-weight: bold;">${acompteVerse.toFixed(2)} €</td>
                            </tr>
                            `;
                        }
                    }).join('')}
                </tbody>
            </table>

            <div class="total-section">
                ${this.factureData.type === 'ACMP' ? `
                <div class="total-line">Total HT des prestations: ${totalBrut.toFixed(2)}€</div>
                <div class="total-final">TOTAL À PAYER (ACOMPTE): ${finalTotal.toFixed(2)}€</div>
                ` : `
                <div class="total-line">Total HT des prestations: ${totalBrut.toFixed(2)}€</div>
                <div class="total-line">Acompte déjà versé: ${(totalBrut - finalTotal).toFixed(2)}€</div>
                <div class="total-final">SOLDE RESTANT À PAYER: ${finalTotal.toFixed(2)}€</div>
                `}
            </div>

            ${this.factureData.banque.rib ? `
            <div class="info-section">
                <h3>INFORMATIONS BANCAIRES</h3>
                <div><strong>RIB/IBAN:</strong> ${this.factureData.banque.rib}</div>
                <div><strong>Banque:</strong> ${this.factureData.banque.nomBanque}</div>
                <div><strong>Titulaire:</strong> ${this.factureData.banque.titulaire}</div>
            </div>
            ` : ''}

            <div class="mentions-legales">
                <p><strong>MENTIONS LÉGALES OBLIGATOIRES:</strong></p>
                <p><strong>TVA non applicable, art. 293 B du CGI</strong> (Auto-entrepreneur)</p>
                <p><strong>Conditions de règlement:</strong> Paiement à réception de facture, net sans escompte.</p>
                ${this.factureData.type !== 'ACMP' ? `
                <p><strong>Pénalités de retard:</strong> En cas de retard de paiement, des pénalités de retard au taux de 3 fois le taux d'intérêt légal seront appliquées, ainsi qu'une indemnité forfaitaire pour frais de recouvrement de 40€ (articles L441-3 et L441-6 du Code de commerce).</p>
                ` : ''}
                ${this.factureData.type === 'ACMP' && this.factureData.penaliteAnnulation ? `
                <p><strong>CLAUSE D'ANNULATION POUR ACOMPTE:</strong> En cas de non-paiement avant l'échéance (${this.factureData.dateEcheance}), le contrat n° ${this.factureData.references.contrat} sera automatiquement annulé et le client devra s'acquitter d'une amende d'annulation de ${this.factureData.penaliteAnnulation}€ conformément aux conditions contractuelles.</p>
                ` : ''}
                <p><strong>Escompte:</strong> Aucun escompte ne sera accordé en cas de paiement anticipé.</p>
                <p>Dispensé d'immatriculation au registre du commerce et des sociétés (RCS) et au répertoire des métiers (RM).</p>
            </div>
        </body>
        </html>
        `;
    }

    // Helper functions
    hasReferences() {
        return this.factureData.references.devis || 
               this.factureData.references.contrat || 
               this.factureData.references.cahierCharges;
    }

    // Aperçu de la facture
    previewFacture() {
        const html = this.generateFactureHTML();
        const newWindow = window.open('', '_blank');
        newWindow.document.write(html);
        newWindow.document.close();
    }

    // Réinitialiser la facture
    resetFacture() {
        if (confirm('Êtes-vous sûr de vouloir réinitialiser la facture ? Toutes les données seront perdues.')) {
            this.factureData = {
                numero: this.generateFactureNumber(),
                date: new Date().toLocaleDateString('fr-FR'),
                dateEcheance: this.calculateEcheance(),
                type: 'ACMP',
                clientType: 'B2C',
                references: { devis: '', contrat: '', cahierCharges: '' },
                expediteur: {},
                destinataire: {},
                banque: { rib: '', nomBanque: '', titulaire: '' },
                prestations: [],
                total: 0,
                penaliteAnnulation: ''
            };
            this.prestations = [];
            this.currentEditIndex = -1;
            this.render();
        }
    }
}

// Instance globale pour les onclick
let factureManager;

// Exposer la classe globalement
window.FactureManager = FactureManager;