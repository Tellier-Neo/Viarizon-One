// ============================================
// MODULE DE FACTURATION
// ============================================

class FactureManager {
    constructor() {
        this.prestations = [];
        this.currentEditIndex = -1;
        this.crmClientId = '';
        this.documentNumberClaimed = false;
        const company = window.crmPreferences.company();
        this.factureData = {
            numero: '',
            date: new Date().toLocaleDateString(window.crmPreferences.locale()),
            dateEcheance: window.crmPreferences.paymentDueDate(),
            type: '',
            clientType: '',
            references: {
                devis: '',
                contrat: '',
                cahierCharges: ''
            },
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
            banque: {
                rib: '',
                nomBanque: '',
                titulaire: ''
            },
            prestations: [],
            total: 0,
            mentionsComplementaires: ''
        };
        this.init();
    }

    // Label du type de facture
    getTypeLabel() {
        switch(this.factureData.type) {
            case 'ACMP': return 'Acompte';
            case 'LVF': return 'Livraison finale';
            case 'DSVP': return 'Diverses prestations';
            default: return 'Type à sélectionner';
        }
    }

    // Initialisation du module
    init() {
        // Exposer l'instance aux gestionnaires d'événements en ligne.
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
                        <span><strong>N° Facture:</strong> ${window.escapeHtml(this.factureData.numero || 'à saisir')}</span>
                        <span><strong>Date:</strong> ${window.escapeHtml(this.factureData.date)}</span>
                        ${this.factureData.dateEcheance ? `<span><strong>Échéance:</strong> ${window.escapeHtml(new Date(`${this.factureData.dateEcheance}T00:00:00`).toLocaleDateString(window.crmPreferences.locale()))}</span>` : ''}
                        <span><strong>Type:</strong> ${window.escapeHtml(this.getTypeLabel())}</span>
                    </div>
                </div>
                ${window.crmAppPreferences?.documents?.numbering?.invoice?.mode === 'manual' ? `<label class="manual-number-field" for="facture-numero-manuel">Numéro de facture<input type="text" id="facture-numero-manuel" maxlength="64" value="${window.escapeHtml(this.factureData.numero)}" placeholder="Saisir le numéro"></label>` : ''}

                <div class="devis-form">
                    <!-- Type de facture -->
                    <div class="form-section">
                        <h3>Type de facture</h3>
                        <div class="client-type">
                            <label>
                                <input type="radio" name="factureType" value="ACMP" ${this.factureData.type === 'ACMP' ? 'checked' : ''}> 
                                Facture d'acompte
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
                        <div class="notice-panel" style="margin-top: 15px; padding: 10px; border-radius: 5px; font-size: 0.9em;">
                            Les mentions fiscales et réglementaires dépendent de la situation de l'émetteur et du destinataire.
                        </div>
                    </div>

                    <div class="form-section">
                        <h3>Échéance</h3>
                        <input type="date" id="facture-echeance" value="${window.escapeHtml(this.factureData.dateEcheance)}">
                    </div>

                    <!-- Références -->
                    <div class="form-section">
                        <h3 class="invoice-references-heading">Références contractuelles <span class="optional-field-badge" style="display:inline-flex; align-items:center; margin-left:auto; padding:4px 9px; border:1px solid var(--outline-teal, #51a995); border-radius:999px; background:var(--surface-soft, #edf7f4); color:var(--outline-teal, #26715f); font-size:10px; font-weight:750; letter-spacing:.06em; line-height:1.2; white-space:nowrap;">FACULTATIF</span></h3>
                        <p class="preferences-description">Les références de devis et de contrat peuvent rester vides ; elles n’empêchent ni l’aperçu ni l’export de la facture.</p>
                        <div class="form-grid">
                            <input type="text" id="ref-devis" aria-label="Référence du devis, facultative" placeholder="Référence du devis (facultatif)" value="${window.escapeHtml(this.factureData.references.devis)}">
                            <input type="text" id="ref-contrat" aria-label="Référence du contrat, facultative" placeholder="Référence du contrat (facultatif)" value="${window.escapeHtml(this.factureData.references.contrat)}">
                            <input type="text" id="ref-cahier" aria-label="Référence du cahier des charges, facultative" placeholder="Référence du cahier des charges (facultatif)" value="${window.escapeHtml(this.factureData.references.cahierCharges)}">
                        </div>
                        <div class="notice-panel notice-info" style="margin-top: 10px; padding: 10px; border-radius: 6px; font-size: 0.9em;">
                            Ajoutez les références utiles à cette facture, le cas échéant.
                        </div>
                    </div>

                    <!-- Expéditeur -->
                    <div class="form-section">
                        <h3>Émetteur</h3>
                        <div class="form-grid">
                            <input type="text" id="exp-nom" placeholder="Nom de l'entreprise / Raison sociale" value="${window.escapeHtml(this.factureData.expediteur.nom || '')}">
                            <input type="text" id="exp-dirigeant" placeholder="Nom du dirigeant" value="${window.escapeHtml(this.factureData.expediteur.dirigeant || '')}">
                            <input type="text" id="exp-adresse" placeholder="Adresse de l'entreprise" value="${window.escapeHtml(this.factureData.expediteur.adresse || '')}">
                            <input type="text" id="exp-telephone" placeholder="Téléphone professionnel" value="${window.escapeHtml(this.factureData.expediteur.telephone || '')}">
                            <input type="email" id="exp-email" placeholder="Email professionnel" value="${window.escapeHtml(this.factureData.expediteur.email || '')}">
                            <input type="text" id="exp-siret" placeholder="Identifiant d'entreprise" value="${window.escapeHtml(this.factureData.expediteur.siret || '')}">
                            <input type="text" id="exp-tva" placeholder="Numéro de TVA (facultatif)" value="${window.escapeHtml(this.factureData.expediteur.vatNumber || '')}">
                        </div>
                    </div>

                    <!-- Destinataire -->
                    <div class="form-section">
                        <h3>Destinataire</h3>
                        <div class="form-grid">
                            ${this.factureData.clientType === 'B2B' ? `
                                <input type="text" id="dest-nom" placeholder="Nom de l'entreprise" value="${window.escapeHtml(this.factureData.destinataire.nom || '')}">
                                <input type="text" id="dest-statut" placeholder="Forme juridique" value="${window.escapeHtml(this.factureData.destinataire.statut || '')}">
                                <input type="text" id="dest-siret" placeholder="Identifiant d'entreprise" value="${window.escapeHtml(this.factureData.destinataire.siret || '')}">
                                <input type="text" id="dest-adresse" placeholder="Adresse de l'entreprise" value="${window.escapeHtml(this.factureData.destinataire.adresse || '')}">
                                <input type="email" id="dest-email" placeholder="Email (optionnel)" value="${window.escapeHtml(this.factureData.destinataire.email || '')}">
                                <input type="text" id="dest-telephone" placeholder="Téléphone (optionnel)" value="${window.escapeHtml(this.factureData.destinataire.telephone || '')}">
                            ` : `
                                <input type="text" id="dest-nom" placeholder="Nom Prénom" value="${window.escapeHtml(this.factureData.destinataire.nom || '')}">
                                <input type="text" id="dest-adresse" placeholder="Adresse" value="${window.escapeHtml(this.factureData.destinataire.adresse || '')}">
                                <input type="text" id="dest-telephone" placeholder="Téléphone" value="${window.escapeHtml(this.factureData.destinataire.telephone || '')}">
                                <input type="email" id="dest-email" placeholder="Email" value="${window.escapeHtml(this.factureData.destinataire.email || '')}">
                            `}
                        </div>
                    </div>

                    <!-- Informations bancaires -->
                    <div class="form-section">
                        <h3>Informations Bancaires</h3>
                        <div class="form-grid">
                            <input type="text" id="banque-rib" placeholder="RIB/IBAN" value="${window.escapeHtml(this.factureData.banque.rib)}">
                            <input type="text" id="banque-nom" placeholder="Nom de la banque" value="${window.escapeHtml(this.factureData.banque.nomBanque)}">
                            <input type="text" id="banque-titulaire" placeholder="Titulaire du compte" value="${window.escapeHtml(this.factureData.banque.titulaire)}">
                        </div>
                    </div>

                    <div class="form-section">
                        <h3>Mentions complémentaires</h3>
                        <textarea id="facture-mentions" placeholder="Mentions à ajouter, le cas échéant">${window.escapeHtml(this.factureData.mentionsComplementaires)}</textarea>
                    </div>

                    <!-- Prestations -->
                    <div class="form-section">
                        <h3>Prestations</h3>
                        <div class="catalog-picker">
                            <label for="invoice-catalog-select">Ajouter depuis le catalogue partagé</label>
                            <select id="invoice-catalog-select"><option value="">Chargement du catalogue…</option></select>
                        </div>
                        <div class="add-prestation">
                            <input type="text" id="prestation-nom" placeholder="Nom de la prestation">
                            <select id="prestation-type">
                                <option value="">Sélectionner un type</option>
                                <option value="prestation">Prestation</option>
                                <option value="frais">Frais complémentaires</option>
                            </select>
                            <input type="number" id="prestation-prix" placeholder="Prix HT (${window.crmPreferences.currency()})" step="0.01" min="0">
                            <button id="add-prestation-btn">Ajouter</button>
                        </div>
                        <div id="prestations-list">
                            ${this.renderPrestations()}
                        </div>
                        <div class="devis-total">
                            ${this.renderTotal()}
                        </div>
                    </div>

                    ${window.crmDocumentAssociation.pickerMarkup()}

                    <section class="form-section document-actions-section" aria-labelledby="invoice-actions-title">
                        <h3 id="invoice-actions-title">Actions du document</h3>
                        <div class="document-actions" role="group" aria-label="Actions sur la facture">
                            <button id="save-invoice-draft" class="btn-secondary">Enregistrer le brouillon CRM</button>
                            <button id="preview-btn" class="btn-secondary">Aperçu</button>
                            <button id="generate-pdf-btn" class="btn-primary">Générer le PDF</button>
                            <button id="reset-btn" class="reset-btn">Réinitialiser</button>
                        </div>
                    </section>

                </div>
            </div>
        `;

        // Attacher les événements pour les changements
        this.attachTypeEvents();
        this.attachFieldEvents();
        window.crmDocumentAssociation.loadClients(this.crmClientId, clientId => {
            this.crmClientId = clientId;
        });
        this.loadCatalog();
    }

    // Attacher les événements pour les changements
    attachTypeEvents() {
        // Type de facture
        const typeRadios = document.querySelectorAll('input[name="factureType"]');
        typeRadios.forEach(radio => {
            radio.addEventListener('change', (e) => {
                this.factureData.type = e.target.value;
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
            'exp-nom', 'exp-dirigeant', 'exp-adresse', 'exp-telephone', 'exp-email', 'exp-siret', 'exp-tva',
            'dest-nom', 'dest-statut', 'dest-siret', 'dest-adresse', 'dest-telephone', 'dest-email',
            'banque-rib', 'banque-nom', 'banque-titulaire', 'facture-mentions', 'facture-echeance', 'facture-numero-manuel'
        ];

        // Événement pour ajouter prestation
        const addBtn = document.getElementById('add-prestation-btn');
        if (addBtn) {
            addBtn.addEventListener('click', () => this.addPrestation());
        }
        document.getElementById('save-invoice-draft')?.addEventListener('click', () => this.saveCrmDraft());
        document.getElementById('invoice-catalog-select')?.addEventListener('change', event => this.applyCatalogItem(event.target.value));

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
        document.getElementById('facture-numero-manuel')?.addEventListener('input', event => {
            const numberLabel = document.querySelector('.devis-info span:first-child');
            this.factureData.numero = event.target.value.trim();
            this.documentNumberClaimed = false;
            if (numberLabel) numberLabel.innerHTML = `<strong>N° Facture:</strong> ${window.escapeHtml(event.target.value.trim() || 'à saisir')}`;
        });
    }

    async loadCatalog() {
        const select = document.getElementById('invoice-catalog-select');
        if (!select) return;
        try {
            const response = await window.crmPreferences.apiFetch('/api/catalog-items');
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || 'Catalogue indisponible.');
            this.catalogItems = result.items || [];
            select.replaceChildren(new Option('Choisir un produit ou une prestation…', ''), ...this.catalogItems.map(item => new Option(`${item.category} · ${item.name}`, item.id)));
        } catch { select.replaceChildren(new Option('Catalogue indisponible', '')); }
    }

    applyCatalogItem(id) {
        const item = this.catalogItems?.find(entry => entry.id === id);
        if (!item) return;
        document.getElementById('prestation-nom').value = item.name;
        document.getElementById('prestation-type').value = 'prestation';
        document.getElementById('prestation-prix').value = (item.priceMinor / 100).toFixed(2);
    }

    async saveCrmDraft() {
        try {
            const result = await window.crmDocumentAssociation.saveDraft('invoice', `Facture${this.factureData.destinataire.nom ? ` · ${this.factureData.destinataire.nom}` : ''}`, this.factureData,
                this.factureData.prestations.map(item => ({ description: item.nom, amount: item.prix })));
            alert(`Brouillon enregistré dans le CRM (ID ${result.id}).`);
        } catch (error) { alert(error.message); }
    }

    // Sauvegarder la valeur d'un champ
    saveFieldValue(fieldId, value) {
        if (fieldId === 'facture-numero-manuel') {
            this.factureData.numero = value.trim();
        } else if (fieldId.startsWith('ref-')) {
            const key = fieldId.replace('ref-', '');
            if (key === 'cahier') {
                this.factureData.references.cahierCharges = value;
            } else {
                this.factureData.references[key] = value;
            }
        } else if (fieldId.startsWith('exp-')) {
            const key = fieldId.replace('exp-', '');
            this.factureData.expediteur[key === 'tva' ? 'vatNumber' : key] = value;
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
        } else if (fieldId === 'facture-mentions') {
            this.factureData.mentionsComplementaires = value;
        } else if (fieldId === 'facture-echeance') {
            this.factureData.dateEcheance = value;
        }
    }

    // Rendu des prestations
    renderPrestations() {
        if (this.factureData.prestations.length === 0) {
            return '<div class="no-prestations">Aucune prestation ajoutée</div>';
        }

        return this.factureData.prestations.map((prestation, index) => {
            const typeLabel = prestation.type === 'frais' ? 'Frais complémentaire' : 'Prestation';

            return `
            <div class="prestation-item">
                <div class="prestation-details">
                    <strong>${window.escapeHtml(prestation.nom)}</strong>
                    <span class="prestation-type">${typeLabel}</span>
                    <span>Montant: ${window.escapeHtml(window.crmPreferences.formatCurrency(prestation.prix))}</span>
                </div>
                <div class="prestation-actions">
                    <button type="button" onclick="window.factureManager.editPrestation(${index})">Modifier</button>
                    <button type="button" onclick="window.factureManager.deletePrestation(${index})">Supprimer</button>
                </div>
            </div>
            `;
        }).join('');
    }

    // Rendu du total
    renderTotal() {
        const total = this.calculateTotal();
        return `
            <div class="total-container">
                <div class="total-final">
                    <span>Total à payer</span>
                    <span>${window.escapeHtml(window.crmPreferences.formatCurrency(total))}</span>
                </div>
                <div class="mentions-legales">
                    <p>Vérifiez les mentions réglementaires applicables avant émission.</p>
                    ${this.factureData.dateEcheance ? `<p><strong>Échéance :</strong> ${window.escapeHtml(new Date(`${this.factureData.dateEcheance}T00:00:00`).toLocaleDateString(window.crmPreferences.locale()))}</p>` : ''}
                </div>
            </div>
        `;
    }

    // Calcul du total
    calculateTotal() {
        return this.factureData.prestations.reduce((total, prestation) => total + prestation.prix, 0);
    }

    // Ajouter une prestation
    addPrestation() {
        const nom = document.getElementById('prestation-nom').value.trim();
        const type = document.getElementById('prestation-type').value;
        const prix = Number(document.getElementById('prestation-prix').value);

        if (!nom || !type || !Number.isFinite(prix) || prix <= 0) {
            alert('Renseignez le nom, le type et un montant supérieur à zéro.');
            return;
        }

        if (this.currentEditIndex >= 0) {
            this.factureData.prestations[this.currentEditIndex] = { nom, type, prix };
            this.currentEditIndex = -1;
        } else {
            this.factureData.prestations.push({ nom, type, prix });
        }

        // Vider les champs
        document.getElementById('prestation-nom').value = '';
        document.getElementById('prestation-type').value = '';
        document.getElementById('prestation-prix').value = '';

        this.updateTotal();
        this.updatePrestationDisplay();
    }

    // Modifier une prestation
    editPrestation(index) {
        const prestation = this.factureData.prestations[index];
        document.getElementById('prestation-nom').value = prestation.nom;
        document.getElementById('prestation-type').value = prestation.type || 'prestation';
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
        
        // Exposer l'instance aux gestionnaires d'événements en ligne.
        if (typeof window !== 'undefined') {
            window.factureManager = this;
        }
    }

    // Mettre à jour le total
    updateTotal() {
        this.factureData.total = this.calculateTotal();
    }

    async ensureDocumentNumber() {
        if (this.documentNumberClaimed && this.factureData.numero) return true;
        try {
            if (window.crmAppPreferences?.documents?.numbering?.invoice?.mode === 'manual') {
                this.factureData.numero = window.crmPreferences.formatManualDocumentNumber('invoice', document.getElementById('facture-numero-manuel')?.value);
                if (!this.factureData.numero) {
                    alert('Veuillez saisir le numéro de facture.');
                    return false;
                }
                await window.crmPreferences.claimDocumentNumber('invoice', this.factureData.numero);
            } else {
                this.factureData.numero = await window.crmPreferences.nextDocumentNumber('invoice', new Date());
            }
            this.documentNumberClaimed = true;
            const numberLabel = document.querySelector('.devis-info span:first-child');
            if (numberLabel) numberLabel.innerHTML = `<strong>N° Facture:</strong> ${window.escapeHtml(this.factureData.numero)}`;
            return true;
        } catch (error) {
            alert(error.message);
            return false;
        }
    }

    // Générer le PDF
    async generatePDF() {
        if (!this.factureData.type) {
            alert('Sélectionnez le type de facture.');
            return;
        }
        if (!await this.ensureDocumentNumber()) return;

        try {
            const factureHTML = this.generateFactureHTML();
            const fileName = `Facture_${this.factureData.numero}_${new Date().toISOString().split('T')[0]}.pdf`;

            const result = await window.crmBridge.savePdf({
                path: fileName,
                html: factureHTML,
                crmAssociation: window.crmDocumentAssociation.forExport('FACTURE', this.factureData.numero)
            });

            if (result.success) {
                alert(window.crmDocumentAssociation.exportMessage('Facture', result));
            } else if (result.cancelled) {
                return;
            } else {
                alert('Erreur lors de la génération du PDF');
            }
        } catch (error) {
            alert('Erreur lors de la génération du PDF : ' + error.message);
        }
    }

    // Générer le HTML de la facture pour PDF
    generateFactureHTML() {
        const total = this.calculateTotal();

        return `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <title>Facture ${window.escapeHtml(this.factureData.numero)}</title>
            <style>
                body { font-family: Arial, sans-serif; margin: 0; padding: 20px; color: #333; }
                .header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 30px; border-bottom: 2px solid #007cba; padding-bottom: 20px; }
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
                ${window.crmPreferences.documentTemplateCSS()}
            </style>
        </head>
        <body class="document-design-${window.crmPreferences.documentStyle('invoice')}">
            <div class="header">
                ${window.crmPreferences.documentLogo()}
                <div class="title">FACTURE</div>
            </div>

            <div class="facture-details">
                <div><strong>Numéro:</strong> ${window.escapeHtml(this.factureData.numero)}</div>
                <div><strong>Date:</strong> ${window.escapeHtml(this.factureData.date)}</div>
                ${this.factureData.dateEcheance ? `<div><strong>Échéance:</strong> ${window.escapeHtml(new Date(`${this.factureData.dateEcheance}T00:00:00`).toLocaleDateString(window.crmPreferences.locale()))}</div>` : ''}
                <div><strong>Type:</strong> ${window.escapeHtml(this.getTypeLabel())}</div>
            </div>

            ${this.hasReferences() ? `
            <div style="margin-bottom: 20px;">
                <strong>Références:</strong>
                ${this.factureData.references.devis ? `<div>Devis: ${window.escapeHtml(this.factureData.references.devis)}</div>` : ''}
                ${this.factureData.references.contrat ? `<div>Contrat: ${window.escapeHtml(this.factureData.references.contrat)}</div>` : ''}
                ${this.factureData.references.cahierCharges ? `<div>Cahier des charges: ${window.escapeHtml(this.factureData.references.cahierCharges)}</div>` : ''}
            </div>
            ` : ''}

            <div class="info-grid">
                <div class="info-section">
                    <h3>EXPÉDITEUR</h3>
                    <div>${window.escapeHtml(this.factureData.expediteur.nom || '')}</div>
                    <div>${window.escapeHtml(this.factureData.expediteur.adresse || '')}</div>
                    <div>${window.escapeHtml(this.factureData.expediteur.email || '')}</div>
                    <div>${window.escapeHtml(this.factureData.expediteur.telephone || '')}</div>
                    ${this.factureData.expediteur.siret ? `<div><strong>Identifiant d'entreprise :</strong> ${window.escapeHtml(this.factureData.expediteur.siret)}</div>` : ''}
                    ${this.factureData.expediteur.vatNumber ? `<div><strong>Numéro de TVA :</strong> ${window.escapeHtml(this.factureData.expediteur.vatNumber)}</div>` : ''}
                </div>
                <div class="info-section">
                    <h3>DESTINATAIRE</h3>
                    <div>${window.escapeHtml(this.factureData.destinataire.nom || '')}</div>
                    <div>${window.escapeHtml(this.factureData.destinataire.adresse || '')}</div>
                    <div>${window.escapeHtml(this.factureData.destinataire.email || '')}</div>
                    <div>${window.escapeHtml(this.factureData.destinataire.telephone || '')}</div>
                    ${this.factureData.destinataire.siret ? `<div><strong>Identifiant d'entreprise :</strong> ${window.escapeHtml(this.factureData.destinataire.siret)}</div>` : ''}
                </div>
            </div>

            <table class="prestations-table">
                <thead>
                    <tr>
                        <th style="text-align: left; padding: 12px; border-bottom: 2px solid #667eea;">Catégorie</th>
                        <th style="text-align: left; padding: 12px; border-bottom: 2px solid #667eea;">Description</th>
                        <th style="text-align: right; padding: 12px; border-bottom: 2px solid #667eea;">Montant</th>
                    </tr>
                </thead>
                <tbody>
                    ${this.factureData.prestations.map(p => `
                    <tr style="border-bottom: 1px solid #e5e7eb;">
                        <td style="padding: 12px;">${p.type === 'frais' ? 'Frais complémentaire' : 'Prestation'}</td>
                        <td style="padding: 12px;">${window.escapeHtml(p.nom)}</td>
                        <td style="padding: 12px; text-align: right;">${window.escapeHtml(window.crmPreferences.formatCurrency(p.prix))}</td>
                    </tr>
                    `).join('')}
                </tbody>
            </table>

            <div class="total-section">
                <div class="total-final">TOTAL À PAYER : ${window.escapeHtml(window.crmPreferences.formatCurrency(total))}</div>
            </div>

            ${this.factureData.banque.rib ? `
            <div class="info-section">
                <h3>INFORMATIONS BANCAIRES</h3>
                <div><strong>RIB/IBAN:</strong> ${window.escapeHtml(this.factureData.banque.rib)}</div>
                <div><strong>Banque:</strong> ${window.escapeHtml(this.factureData.banque.nomBanque)}</div>
                <div><strong>Titulaire:</strong> ${window.escapeHtml(this.factureData.banque.titulaire)}</div>
            </div>
            ` : ''}

            <div class="mentions-legales">
                <p><strong>Mentions complémentaires :</strong></p>
                <p>${window.escapeHtml(this.factureData.mentionsComplementaires || '')}</p>
                <p>Vérifiez les mentions réglementaires applicables avant émission.</p>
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
    async previewFacture() {
        if (!this.factureData.type) {
            alert('Sélectionnez le type de facture.');
            return;
        }
        if (!await this.ensureDocumentNumber()) return;
        const html = this.generateFactureHTML();
        const newWindow = window.open('', '_blank');
        newWindow.document.write(html);
        newWindow.document.close();
    }

    // Réinitialiser la facture
    resetFacture() {
        if (confirm('Êtes-vous sûr de vouloir réinitialiser la facture ? Toutes les données seront perdues.')) {
            this.factureData = {
                numero: '',
                date: new Date().toLocaleDateString(window.crmPreferences.locale()),
                dateEcheance: window.crmPreferences.paymentDueDate(),
                type: '',
                clientType: '',
                references: { devis: '', contrat: '', cahierCharges: '' },
                expediteur: {
                    nom: window.crmPreferences.company().name || '',
                    dirigeant: window.crmPreferences.company().contactName || '',
                    adresse: window.crmPreferences.company().address || '',
                    telephone: window.crmPreferences.company().phone || '',
                    email: window.crmPreferences.company().email || '',
                    siret: window.crmPreferences.company().siret || '',
                    vatNumber: window.crmPreferences.company().vatNumber || ''
                },
                destinataire: {},
                banque: { rib: '', nomBanque: '', titulaire: '' },
                prestations: [],
                total: 0,
                mentionsComplementaires: ''
            };
            this.documentNumberClaimed = false;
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
