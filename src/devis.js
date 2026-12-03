// ============================================
// MODULE DEVIS - SYSTÈME SIMPLIFIÉ SANS SAUVEGARDE
// ============================================

class DevisManager {
    constructor() {
        this.prestations = [];
        this.currentEditIndex = -1;
        const company = window.crmPreferences.company();
        this.devisData = {
            numero: '',
            date: new Date().toLocaleDateString(window.crmPreferences.locale()),
            dateValidite: this.getValidityDate(),
            expediteur: {
                nom: company.name || '',
                dirigeant: company.contactName || '',
                adresse: company.address || '',
                telephone: company.phone || '',
                email: company.email || '',
                siret: company.siret || '',
                vatNumber: company.vatNumber || ''
            },
            destinataire: {},
            type: '',
            prestations: [],
            total: 0
        };
        this.documentNumberClaimed = false;
        this.init();
    }

    // Date de validité (1 mois après)
    getValidityDate() {
        const date = new Date();
        const days = Number(window.crmAppPreferences?.documents?.quoteValidityDays) || 30;
        date.setDate(date.getDate() + days);
        return date.toLocaleDateString(window.crmPreferences.locale());
    }

    // Initialisation du module
    init() {
        this.render();
        this.attachEvents();
        window.crmDocumentAssociation.loadClients();
        this.loadCatalog();
    }

    // Rendu du module devis
    render() {
        const contentArea = document.getElementById('content-area');
        contentArea.innerHTML = `
            <div class="devis-container">
                <div class="devis-header">
                    <h1>Créateur de Devis</h1>
                    <div class="devis-info">
                        <span><strong>N° Devis:</strong> ${window.escapeHtml(this.devisData.numero || 'à saisir')}</span>
                        <span><strong>Date:</strong> ${window.escapeHtml(this.devisData.date)}</span>
                        <span><strong>Valide jusqu'au:</strong> ${window.escapeHtml(this.devisData.dateValidite)}</span>
                    </div>
                </div>

                ${window.crmAppPreferences?.documents?.numbering?.quote?.mode === 'manual' ? `<label class="manual-number-field" for="devis-number-manual">Numéro de devis<input id="devis-number-manual" maxlength="64" value="${window.escapeHtml(this.devisData.numero)}" placeholder="Saisir le numéro"></label>` : ''}

                <div class="devis-form">
                    <!-- Type de client -->
                    <div class="form-section">
                        <h3>Type de client</h3>
                        <div class="client-type">
                            <label><input type="radio" name="clientType" value="B2C" ${this.devisData.type === 'B2C' ? 'checked' : ''}> Particulier (B2C)</label>
                            <label><input type="radio" name="clientType" value="B2B" ${this.devisData.type === 'B2B' ? 'checked' : ''}> Entreprise (B2B)</label>
                        </div>
                    </div>

                    <!-- Expéditeur -->
                    <div class="form-section">
                        <h3>Expéditeur</h3>
                        <div class="form-grid">
                            <input type="text" id="exp-nom" placeholder="Nom de l'entreprise / Raison sociale" value="${window.escapeHtml(this.devisData.expediteur.nom || '')}">
                            <input type="text" id="exp-dirigeant" placeholder="Nom du dirigeant" value="${window.escapeHtml(this.devisData.expediteur.dirigeant || '')}">
                            <input type="text" id="exp-adresse" placeholder="Adresse de l'entreprise" value="${window.escapeHtml(this.devisData.expediteur.adresse || '')}">
                            <input type="text" id="exp-telephone" placeholder="Téléphone professionnel" value="${window.escapeHtml(this.devisData.expediteur.telephone || '')}">
                            <input type="email" id="exp-email" placeholder="Email professionnel" value="${window.escapeHtml(this.devisData.expediteur.email || '')}">
                            <input type="text" id="exp-siret" placeholder="Identifiant d'entreprise" value="${window.escapeHtml(this.devisData.expediteur.siret || '')}">
                            <input type="text" id="exp-tva" placeholder="Numéro de TVA (facultatif)" value="${window.escapeHtml(this.devisData.expediteur.vatNumber || '')}">
                        </div>
                    </div>

                    <!-- Destinataire -->
                    <div class="form-section">
                        <h3>Destinataire</h3>
                        <div class="form-grid">
                            ${this.devisData.type === 'B2B' ? `
                                <input type="text" id="dest-nom" placeholder="Nom de l'entreprise" value="${window.escapeHtml(this.devisData.destinataire.nom || '')}">
                                <input type="text" id="dest-statut" placeholder="Forme juridique" value="${window.escapeHtml(this.devisData.destinataire.statut || '')}">
                                <input type="text" id="dest-siret" placeholder="Identifiant d'entreprise" value="${window.escapeHtml(this.devisData.destinataire.siret || '')}">
                                <input type="text" id="dest-adresse" placeholder="Adresse de l'entreprise" value="${window.escapeHtml(this.devisData.destinataire.adresse || '')}">
                                <input type="email" id="dest-email" placeholder="Email (facultatif)" value="${window.escapeHtml(this.devisData.destinataire.email || '')}">
                                <input type="text" id="dest-telephone" placeholder="Téléphone (facultatif)" value="${window.escapeHtml(this.devisData.destinataire.telephone || '')}">
                            ` : `
                                <input type="text" id="dest-nom" placeholder="Nom Prénom" value="${window.escapeHtml(this.devisData.destinataire.nom || '')}">
                                <input type="text" id="dest-adresse" placeholder="Adresse" value="${window.escapeHtml(this.devisData.destinataire.adresse || '')}">
                                <input type="text" id="dest-telephone" placeholder="Téléphone" value="${window.escapeHtml(this.devisData.destinataire.telephone || '')}">
                                <input type="email" id="dest-email" placeholder="Email" value="${window.escapeHtml(this.devisData.destinataire.email || '')}">
                            `}
                        </div>
                    </div>

                    <!-- Prestations -->
                    <div class="form-section">
                        <h3>Prestations</h3>
                        <div class="catalog-picker">
                            <label for="quote-catalog-select">Ajouter depuis le catalogue partagé</label>
                            <select id="quote-catalog-select"><option value="">Chargement du catalogue…</option></select>
                        </div>
                        <div class="prestation-form">
                            <input type="text" id="prestation-nom" placeholder="Nom de la prestation">
                            <textarea id="prestation-desc" placeholder="Description détaillée"></textarea>
                            <input type="number" id="prestation-prix" placeholder="Prix (${window.crmPreferences.currency()})" step="0.01">
                            <div class="prestation-buttons">
                                <button id="add-prestation" class="btn-primary">
                                    ${this.currentEditIndex >= 0 ? 'Modifier' : 'Ajouter'} Prestation
                                </button>
                                ${this.currentEditIndex >= 0 ? '<button id="cancel-edit" class="btn-secondary">Annuler</button>' : ''}
                            </div>
                        </div>

                        <!-- Liste des prestations -->
                        <div class="prestations-list">
                            ${this.renderPrestationsList()}
                        </div>

                        <!-- Total -->
                        <div class="total-section">
                            <strong>Total HT: ${window.crmPreferences.formatCurrency(this.calculateTotal())}</strong>
                            <p class="tva-info">Précisez le régime de TVA applicable à l'émetteur.</p>
                        </div>
                    </div>

                    ${window.crmDocumentAssociation.pickerMarkup()}

                    <section class="form-section document-actions-section" aria-labelledby="quote-actions-title">
                        <h3 id="quote-actions-title">Actions du document</h3>
                        <div class="document-actions" role="group" aria-label="Actions sur le devis">
                            <button id="save-devis-draft" class="btn-secondary">Enregistrer le brouillon CRM</button>
                            <button id="preview-devis" class="btn-secondary">Aperçu</button>
                            <button id="save-devis" class="btn-primary">Générer le PDF</button>
                        </div>
                    </section>
                </div>
            </div>
        `;
    }
    
    renderPrestationsList() {
        if (this.prestations.length === 0) {
            return '<p class="empty-list">Aucune prestation ajoutée</p>';
        }

        return this.prestations.map((prestation, index) => `
            <div class="prestation-item">
                <div class="prestation-content">
                    <h4>${window.escapeHtml(prestation.nom)}</h4>
                    <p>${window.escapeHtml(prestation.description)}</p>
                    <span class="prix">${window.escapeHtml(window.crmPreferences.formatCurrency(prestation.prix))}</span>
                </div>
                <div class="prestation-actions">
                    <button onclick="devisManager.editPrestation(${index})" class="btn-edit">Modifier</button>
                    <button onclick="devisManager.deletePrestation(${index})" class="btn-delete">Supprimer</button>
                </div>
            </div>
        `).join('');
    }

    // Calcul du total
    calculateTotal() {
        return this.prestations.reduce((total, prestation) => total + parseFloat(prestation.prix || 0), 0).toFixed(2);
    }

    // Attacher les événements
    attachEvents() {
        // Type de client
        document.querySelectorAll('input[name="clientType"]').forEach(radio => {
            radio.addEventListener('change', (e) => {
                // Sauvegarder les données avant le changement
                this.saveFormData();
                this.devisData.type = e.target.value;
                
                // Ne recharger que la section destinataire
                this.updateDestinataireSection();
            });
        });

        // Gestion des prestations
        document.getElementById('add-prestation').addEventListener('click', () => this.addPrestation());
        document.getElementById('quote-catalog-select').addEventListener('change', event => this.applyCatalogItem(event.target.value));

        // Bouton annuler édition
        const cancelBtn = document.getElementById('cancel-edit');
        if (cancelBtn) {
            cancelBtn.addEventListener('click', () => this.cancelEdit());
        }

        // Boutons d'action
        document.getElementById('preview-devis').addEventListener('click', () => this.previewDevis());
        document.getElementById('save-devis').addEventListener('click', () => this.saveDevisPDF());
        document.getElementById('save-devis-draft').addEventListener('click', () => this.saveCrmDraft());
        document.getElementById('devis-number-manual')?.addEventListener('input', event => {
            this.devisData.numero = event.target.value.trim();
            this.documentNumberClaimed = false;
            const numberLabel = document.querySelector('.devis-info span:first-child');
            if (numberLabel) numberLabel.innerHTML = `<strong>N° Devis:</strong> ${window.escapeHtml(this.devisData.numero || 'à saisir')}`;
        });
    }

    async saveCrmDraft() {
        try {
            this.saveFormData();
            const title = `Devis${this.devisData.destinataire.nom ? ` · ${this.devisData.destinataire.nom}` : ''}`;
            const result = await window.crmDocumentAssociation.saveDraft('quote', title, this.devisData,
                this.prestations.map(item => ({ description: [item.nom, item.description].filter(Boolean).join(' — '), amount: item.prix })));
            alert(`Brouillon enregistré dans le CRM (ID ${result.id}).`);
        } catch (error) { alert(error.message); }
    }

    async loadCatalog() {
        const select = document.getElementById('quote-catalog-select');
        try {
            const response = await window.crmPreferences.apiFetch('/api/catalog-items');
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || 'Catalogue indisponible.');
            this.catalogItems = result.items || [];
            select.replaceChildren(new Option('Choisir un produit ou une prestation…', ''), ...this.catalogItems.map(item => new Option(`${item.category} · ${item.name}`, item.id)));
        } catch {
            select.replaceChildren(new Option('Catalogue indisponible', ''));
        }
    }

    applyCatalogItem(id) {
        const item = this.catalogItems?.find(entry => entry.id === id);
        if (!item) return;
        document.getElementById('prestation-nom').value = item.name;
        document.getElementById('prestation-desc').value = item.description || item.name;
        document.getElementById('prestation-prix').value = (item.priceMinor / 100).toFixed(2);
    }

    // Sauvegarder les données du formulaire
    saveFormData() {
        const manualNumber = document.getElementById('devis-number-manual');
        if (manualNumber) this.devisData.numero = window.crmPreferences.formatManualDocumentNumber('quote', manualNumber.value);
        this.devisData.expediteur = {
            nom: document.getElementById('exp-nom').value,
            dirigeant: document.getElementById('exp-dirigeant').value,
            adresse: document.getElementById('exp-adresse').value,
            telephone: document.getElementById('exp-telephone').value,
            email: document.getElementById('exp-email').value,
            siret: document.getElementById('exp-siret').value,
            vatNumber: document.getElementById('exp-tva').value
        };

        this.devisData.destinataire = {
            nom: document.getElementById('dest-nom').value,
            adresse: document.getElementById('dest-adresse').value,
            telephone: document.getElementById('dest-telephone').value,
            email: document.getElementById('dest-email').value
        };

        if (this.devisData.type === 'B2B') {
            const siretField = document.getElementById('dest-siret');
            const statutField = document.getElementById('dest-statut');
            if (siretField) {
                this.devisData.destinataire.siret = siretField.value;
            }
            if (statutField) {
                this.devisData.destinataire.statut = statutField.value;
            }
        }
    }

    // Ajouter une prestation
    addPrestation() {
        const nom = document.getElementById('prestation-nom').value;
        const description = document.getElementById('prestation-desc').value;
        const prix = document.getElementById('prestation-prix').value;

        if (!nom || !description || !prix) {
            alert('Veuillez remplir tous les champs de la prestation');
            return;
        }
        const numericPrice = Number(prix);
        if (!Number.isFinite(numericPrice) || numericPrice < 0) {
            alert('Le montant de la prestation doit être un nombre positif ou nul.');
            return;
        }

        // Sauvegarder les données du formulaire avant d'ajouter
        this.saveFormData();

        if (!this.devisData.numero) {
            alert('Veuillez saisir le numéro du devis.');
            return false;
        }

        const prestation = { nom, description, prix: numericPrice };

        if (this.currentEditIndex >= 0) {
            this.prestations[this.currentEditIndex] = prestation;
            this.currentEditIndex = -1;
        } else {
            this.prestations.push(prestation);
        }

        // Vider les champs de prestation
        document.getElementById('prestation-nom').value = '';
        document.getElementById('prestation-desc').value = '';
        document.getElementById('prestation-prix').value = '';

        // Mettre à jour seulement la section des prestations
        this.updatePrestationsSection();
    }

    // Modifier une prestation
    editPrestation(index) {
        // Sauvegarder les données du formulaire avant d'éditer
        this.saveFormData();
        
        const prestation = this.prestations[index];
        document.getElementById('prestation-nom').value = prestation.nom;
        document.getElementById('prestation-desc').value = prestation.description;
        document.getElementById('prestation-prix').value = prestation.prix;
        
        this.currentEditIndex = index;
        
        // Mettre à jour seulement la section des prestations
        this.updatePrestationsSection();
    }

    // Supprimer une prestation
    deletePrestation(index) {
        if (confirm('Êtes-vous sûr de vouloir supprimer cette prestation ?')) {
            // Sauvegarder les données du formulaire avant de supprimer
            this.saveFormData();
            
            this.prestations.splice(index, 1);
            
            // Mettre à jour seulement la section des prestations
            this.updatePrestationsSection();
        }
    }

    // Annuler l'édition
    cancelEdit() {
        this.currentEditIndex = -1;
        document.getElementById('prestation-nom').value = '';
        document.getElementById('prestation-desc').value = '';
        document.getElementById('prestation-prix').value = '';
        
        // Mettre à jour seulement la section des prestations
        this.updatePrestationsSection();
    }

    // Mettre à jour seulement la section des prestations
    updatePrestationsSection() {
        // Mettre à jour la liste des prestations
        const prestationsContainer = document.querySelector('.prestations-list');
        if (prestationsContainer) {
            prestationsContainer.innerHTML = this.renderPrestationsList();
        }

        // Mettre à jour la section des totaux
        const totalSection = document.querySelector('.total-section');
        if (totalSection) {
            const total = this.calculateTotal();
            totalSection.innerHTML = `
                <strong>Total HT: ${window.crmPreferences.formatCurrency(total)}</strong>
                <p class="tva-info">Précisez le régime de TVA applicable à l'émetteur.</p>
            `;
        }

        // Mettre à jour le bouton d'édition/ajout
        const addButton = document.getElementById('add-prestation');
        if (addButton) {
            addButton.textContent = this.currentEditIndex >= 0 ? 'Modifier la prestation' : 'Ajouter la prestation';
        }

        // Mettre à jour le bouton annuler (afficher/masquer)
        const cancelButton = document.getElementById('cancel-edit');
        if (cancelButton) {
            cancelButton.style.display = this.currentEditIndex >= 0 ? 'inline-block' : 'none';
        }
    }

    // Mettre à jour seulement la section destinataire
    updateDestinataireSection() {
        // Trouver la section destinataire plus précisément
        const sections = document.querySelectorAll('.form-section');
        let destinataireSection = null;
        
        sections.forEach(section => {
            const h3 = section.querySelector('h3');
            if (h3 && h3.textContent.trim() === 'Destinataire') {
                destinataireSection = section;
            }
        });
        
        if (destinataireSection) {
            const formGrid = destinataireSection.querySelector('.form-grid');
            
            if (formGrid) {
                if (this.devisData.type === 'B2B') {
                    // Champs pour B2B : entreprise
                    formGrid.innerHTML = `
                        <input type="text" id="dest-nom" placeholder="Nom de l'entreprise" value="${window.escapeHtml(this.devisData.destinataire.nom || '')}">
                        <input type="text" id="dest-statut" placeholder="Forme juridique" value="${window.escapeHtml(this.devisData.destinataire.statut || '')}">
                        <input type="text" id="dest-siret" placeholder="Identifiant d'entreprise" value="${window.escapeHtml(this.devisData.destinataire.siret || '')}">
                        <input type="text" id="dest-adresse" placeholder="Adresse de l'entreprise" value="${window.escapeHtml(this.devisData.destinataire.adresse || '')}">
                        <input type="email" id="dest-email" placeholder="Email (facultatif)" value="${window.escapeHtml(this.devisData.destinataire.email || '')}">
                        <input type="text" id="dest-telephone" placeholder="Téléphone (facultatif)" value="${window.escapeHtml(this.devisData.destinataire.telephone || '')}">
                    `;
                } else {
                    // Champs pour B2C : particulier
                    formGrid.innerHTML = `
                        <input type="text" id="dest-nom" placeholder="Nom Prénom" value="${window.escapeHtml(this.devisData.destinataire.nom || '')}">
                        <input type="text" id="dest-adresse" placeholder="Adresse" value="${window.escapeHtml(this.devisData.destinataire.adresse || '')}">
                        <input type="text" id="dest-telephone" placeholder="Téléphone" value="${window.escapeHtml(this.devisData.destinataire.telephone || '')}">
                        <input type="email" id="dest-email" placeholder="Email" value="${window.escapeHtml(this.devisData.destinataire.email || '')}">
                    `;
                }
            }
        }
    }

    // Validation du formulaire
    validateForm() {
        this.saveFormData();

        if (!this.devisData.type) {
            alert('Veuillez sélectionner le type de client');
            return false;
        }
        
        if (!this.devisData.expediteur.nom || !this.devisData.expediteur.email || !this.devisData.expediteur.dirigeant) {
            alert('Veuillez remplir les informations obligatoires de l\'expéditeur (Nom entreprise, Dirigeant, Email)');
            return false;
        }

        if (!this.devisData.destinataire.nom || !this.devisData.destinataire.email) {
            alert('Veuillez remplir les informations du destinataire');
            return false;
        }

        if (this.prestations.length === 0) {
            alert('Veuillez ajouter au moins une prestation');
            return false;
        }

        return true;
    }

    // Prévisualisation du devis
    async ensureDocumentNumber() {
        if (this.documentNumberClaimed && this.devisData.numero) return true;
        try {
            if (window.crmAppPreferences?.documents?.numbering?.quote?.mode === 'manual') {
                this.devisData.numero = window.crmPreferences.formatManualDocumentNumber('quote', document.getElementById('devis-number-manual')?.value);
                if (!this.devisData.numero) {
                    alert('Veuillez saisir un numéro de devis.');
                    return false;
                }
                await window.crmPreferences.claimDocumentNumber('quote', this.devisData.numero);
            } else {
                this.devisData.numero = await window.crmPreferences.nextDocumentNumber('quote', new Date());
            }
            this.documentNumberClaimed = true;
            const numberLabel = document.querySelector('.devis-info span:first-child');
            if (numberLabel) numberLabel.innerHTML = `<strong>N° Devis:</strong> ${window.escapeHtml(this.devisData.numero)}`;
            return true;
        } catch (error) {
            alert(error.message);
            return false;
        }
    }

    async previewDevis() {
        if (!this.validateForm()) return;
        if (!await this.ensureDocumentNumber()) return;

        const previewWindow = window.open('', '_blank', 'width=800,height=600');
        if (!previewWindow) {
          alert('La fenêtre d’aperçu n’a pas pu être ouverte.');
          return;
        }
        previewWindow.document.write(this.generateDevisHTML());
        previewWindow.document.close();
    }

    // Sauvegarder en PDF
    async saveDevisPDF() {
        if (!this.validateForm()) return;
        if (!await this.ensureDocumentNumber()) return;

        try {
            const today = new Date();
            const dateStr = today.toISOString().split('T')[0].replace(/-/g, '');
            const filename = `Devis_${this.devisData.numero}_${dateStr}.pdf`;
            const result = await window.crmBridge.savePdf({
                path: filename,
                html: this.generateDevisHTML(),
                crmAssociation: window.crmDocumentAssociation.forExport('DEVIS', this.devisData.numero)
            });
            
            if (result.success) {
                alert(window.crmDocumentAssociation.exportMessage('Devis', result));
            } else if (result.cancelled) {
                return;
            } else {
                console.error('Erreur:', result.error);
                // Fallback: ouvrir la boîte de dialogue d'impression
                this.fallbackPrintDialog();
            }
            
        } catch (error) {
            console.error('Erreur lors de la génération du PDF:', error);
            // Fallback: ouvrir la boîte de dialogue d'impression
            this.fallbackPrintDialog();
        }
    }

    // Méthode fallback pour l'impression
    fallbackPrintDialog() {
        const printWindow = window.open('', '_blank', 'width=800,height=600');
        printWindow.document.write(this.generateDevisHTML());
        printWindow.document.close();
        
        printWindow.onload = () => {
            setTimeout(() => {
                printWindow.print();
                alert('Veuillez utiliser « Enregistrer au format PDF » dans la boîte de dialogue d’impression.');
            }, 500);
        };
    }

    // Générer le HTML du devis
    generateDevisHTML() {
        const conditions = `
        Les conditions applicables à la prestation, notamment les modalités de paiement, les délais, les garanties et la propriété intellectuelle, doivent être précisées et validées par les parties avant l'émission du devis.
        `;

        return `
            <!DOCTYPE html>
            <html>
            <head>
                <meta charset="utf-8">
                <title>Devis ${window.escapeHtml(this.devisData.numero)}</title>
                <style>
                    body { font-family: Arial, sans-serif; margin: 20px; color: #333; }
                    .header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 30px; border-bottom: 2px solid #ddd; padding-bottom: 20px; }
                    .company { text-align: right; }
                    .company h2 { margin: 0; color: #667eea; }
                    .devis-info { text-align: center; margin: 20px 0; }
                    .parties { display: flex; justify-content: space-between; margin: 30px 0; }
                    .partie { width: 45%; font-size: 12px; }
                    .partie h3 { color: #667eea; border-bottom: 1px solid #ddd; padding-bottom: 5px; font-size: 14px; }
                    .partie p { margin: 3px 0; }
                    .prestations { margin: 30px 0; }
                    .prestations table { width: 100%; border-collapse: collapse; }
                    .prestations th, .prestations td { border: 1px solid #ddd; padding: 10px; text-align: left; }
                    .prestations th { background-color: #f5f5f5; }
                    .total { text-align: right; margin: 20px 0; font-size: 18px; font-weight: bold; }
                    .conditions { margin-top: 40px; font-size: 12px; color: #444; border-top: 2px solid #667eea; padding-top: 20px; line-height: 1.5; page-break-before: always; }
                    .conditions strong { color: #333; }
                    .conditions br { margin-bottom: 8px; }
                    @media print { 
                        body { margin: 0; } 
                        .conditions { font-size: 11px; page-break-before: always; }
                        .partie { font-size: 11px; }
                    }
                    ${window.crmPreferences.documentTemplateCSS()}
                </style>
            </head>
            <body class="document-design-${window.crmPreferences.documentStyle('quote')}">
                <div class="header">
                    ${window.crmPreferences.documentLogo()}
                    <div class="company">
                        <h2>Expéditeur</h2>
                    </div>
                </div>

                <div class="devis-info">
                    <h1>DEVIS N° ${window.escapeHtml(this.devisData.numero)}</h1>
                    <p><strong>Date:</strong> ${window.escapeHtml(this.devisData.date)} | <strong>Valide jusqu'au:</strong> ${window.escapeHtml(this.devisData.dateValidite)}</p>
                </div>

                <div class="parties">
                    <div class="partie">
                        <h3>Expéditeur</h3>
                        <p><strong>${window.escapeHtml(this.devisData.expediteur.nom)}</strong></p>
                        <p>Dirigeant: ${window.escapeHtml(this.devisData.expediteur.dirigeant)}</p>
                        <p>${window.escapeHtml(this.devisData.expediteur.adresse)}</p>
                        <p>Tél: ${window.escapeHtml(this.devisData.expediteur.telephone)}</p>
                        <p>Email: ${window.escapeHtml(this.devisData.expediteur.email)}</p>
                        ${this.devisData.expediteur.siret ? '<p>Identifiant d’entreprise : ' + window.escapeHtml(this.devisData.expediteur.siret) + '</p>' : ''}
                        ${this.devisData.expediteur.vatNumber ? '<p>Numéro de TVA : ' + window.escapeHtml(this.devisData.expediteur.vatNumber) + '</p>' : ''}
                    </div>
                    <div class="partie">
                        <h3>Destinataire</h3>
                        <p><strong>${window.escapeHtml(this.devisData.destinataire.nom)}</strong></p>
                        ${this.devisData.type === 'B2B' && this.devisData.destinataire.statut ? '<p>Statut légal: ' + window.escapeHtml(this.devisData.destinataire.statut) + '</p>' : ''}
                        <p>${window.escapeHtml(this.devisData.destinataire.adresse)}</p>
                        ${this.devisData.destinataire.telephone ? '<p>Tél: ' + window.escapeHtml(this.devisData.destinataire.telephone) + '</p>' : ''}
                        ${this.devisData.destinataire.email ? '<p>Email: ' + window.escapeHtml(this.devisData.destinataire.email) + '</p>' : ''}
                        ${this.devisData.type === 'B2B' && this.devisData.destinataire.siret ? '<p>Identifiant d’entreprise : ' + window.escapeHtml(this.devisData.destinataire.siret) + '</p>' : ''}
                    </div>
                </div>

                <div class="prestations">
                    <h3>Prestations</h3>
                    <table>
                        <thead>
                            <tr>
                                <th>Prestation</th>
                                <th>Description</th>
                                <th>Montant HT</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${this.prestations.map(p => `
                                <tr>
                                    <td><strong>${window.escapeHtml(p.nom)}</strong></td>
                                    <td>${window.escapeHtml(p.description)}</td>
                                    <td>${window.escapeHtml(window.crmPreferences.formatCurrency(p.prix))}</td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>

                <div class="total">
                    <p>Total HT: ${window.escapeHtml(window.crmPreferences.formatCurrency(this.calculateTotal()))}</p>
                    <p style="font-size: 14px; font-weight: normal;">Régime de TVA à préciser par l'émetteur.</p>
                    <p style="font-size: 12px; font-weight: normal; color: #667eea; margin-top: 10px;"><em>* Devis gratuit et sans engagement</em></p>
                </div>

                <div class="conditions">
                    
                    <p>${conditions}</p>
                </div>
            </body>
            </html>
        `;
    }
}

// Fonction d'initialisation du module devis
function initDevis() {
    window.devisManager = new DevisManager();
}

// Exposer la classe globalement pour le chargement dynamique
window.DevisManager = DevisManager;

// Export pour utilisation
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { initDevis };
}
