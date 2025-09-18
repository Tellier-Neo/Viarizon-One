// ============================================
// MODULE FACTURE - SYSTÈME PROFESSIONNEL
// ============================================

const { ipcRenderer } = require('electron');
const path = require('path');
const os = require('os');
const fs = require('fs');

class FactureManager {
    constructor() {
        this.prestations = [];
        this.currentEditIndex = -1;
        this.factureData = {
            numero: '',
            type: 'ACMP', // ACMP, LVF, DSVP
            date: new Date().toLocaleDateString('fr-FR'),
            dateEcheance: this.calculateEcheance(),
            expediteur: {},
            destinataire: {},
            clientType: 'B2C', // B2C ou B2B
            prestations: [],
            total: 0,
            montantAPayer: 0,
            references: {
                devis: '',
                contrat: '',
                cahierCharges: ''
            },
            banque: {
                rib: '',
                nomBanque: '',
                titulaire: ''
            }
        };
        this.init();
    }

    // Génération du numéro de facture selon le type
    generateFactureNumber(type) {
        switch(type) {
            case 'ACMP':
                return 'FAC' + Math.floor(Math.random() * 10000000).toString().padStart(7, '0') + 'ACMP';
            case 'LVF':
                return 'FAC' + Math.floor(Math.random() * 10000000).toString().padStart(7, '0') + 'LVF';
            case 'DSVP':
                return 'FAC' + Math.floor(Math.random() * 100000).toString().padStart(5, '0') + 'DSVP';
            default:
                return 'FAC' + Math.floor(Math.random() * 10000000).toString().padStart(7, '0') + 'ACMP';
        }
    }

    // Calcul de l'échéance (14 jours ouvrés)
    calculateEcheance() {
        const today = new Date();
        let workingDays = 0;
        let currentDate = new Date(today);
        
        // Jours fériés français 2025
        const holidays = [
            '2025-01-01', // Jour de l'An
            '2025-04-21', // Lundi de Pâques
            '2025-05-01', // Fête du Travail
            '2025-05-08', // Victoire 1945
            '2025-05-29', // Ascension
            '2025-06-09', // Lundi de Pentecôte
            '2025-07-14', // Fête Nationale
            '2025-08-15', // Assomption
            '2025-11-01', // Toussaint
            '2025-11-11', // Armistice
            '2025-12-25'  // Noël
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

    // Initialisation du module
    init() {
        this.render();
        this.attachEvents();
    }

    // Rendu du module facture
    render() {
        const contentArea = document.getElementById('content-area');
        contentArea.innerHTML = `
            <div class="facture-container">
                <div class="facture-header">
                    <h1>Créateur de Facture</h1>
                    <div class="facture-info">
                        <div class="info-item">
                            <label>Type de facture:</label>
                            <select id="facture-type">
                                <option value="ACMP">Facture d'acompte (30%)</option>
                                <option value="LVF">Facture de livraison finale</option>
                                <option value="DSVP">Facture diverse prestations</option>
                            </select>
                        </div>
                        <div class="info-item">
                            <span>N° ${this.factureData.numero || 'Généré automatiquement'}</span>
                        </div>
                        <div class="info-item">
                            <span>Date: ${this.factureData.date}</span>
                        </div>
                        <div class="info-item">
                            <span>Échéance: ${this.factureData.dateEcheance}</span>
                        </div>
                    </div>

                    <!-- Type de client -->
                    <div class="client-type-section">
                        <label>Type de client:</label>
                        <input type="radio" id="client-b2c" name="clientType" value="B2C" ${this.factureData.clientType === 'B2C' ? 'checked' : ''}>
                        <label for="client-b2c">Particulier (B2C)</label>
                        <input type="radio" id="client-b2b" name="clientType" value="B2B" ${this.factureData.clientType === 'B2B' ? 'checked' : ''}>
                        <label for="client-b2b">Entreprise (B2B)</label>
                    </div>
                </div>

                <div class="facture-form">
                    <!-- Références -->
                    <div class="form-section">
                        <h3>Références</h3>
                        <div class="form-grid">
                            <input type="text" id="ref-devis" placeholder="Numéro de devis" value="${this.factureData.references.devis || ''}">
                            <input type="text" id="ref-contrat" placeholder="Numéro de contrat" value="${this.factureData.references.contrat || ''}">
                            <input type="text" id="ref-cahier" placeholder="Identifiant cahier des charges" value="${this.factureData.references.cahierCharges || ''}">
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
                                <input type="email" id="dest-email" placeholder="Email (facultatif)" value="${this.factureData.destinataire.email || ''}">
                                <input type="text" id="dest-telephone" placeholder="Téléphone (facultatif)" value="${this.factureData.destinataire.telephone || ''}">
                            ` : `
                                <input type="text" id="dest-nom" placeholder="Nom Prénom" value="${this.factureData.destinataire.nom || ''}">
                                <input type="text" id="dest-adresse" placeholder="Adresse" value="${this.factureData.destinataire.adresse || ''}">
                                <input type="text" id="dest-telephone" placeholder="Téléphone" value="${this.factureData.destinataire.telephone || ''}">
                                <input type="email" id="dest-email" placeholder="Email" value="${this.factureData.destinataire.email || ''}">
                            `}
                        </div>
                    </div>

                    <!-- Coordonnées bancaires -->
                    <div class="form-section">
                        <h3>Coordonnées bancaires</h3>
                        <div class="form-grid">
                            <input type="text" id="banque-rib" placeholder="RIB (IBAN)" value="${this.factureData.banque.rib || ''}">
                            <input type="text" id="banque-nom" placeholder="Nom de la banque" value="${this.factureData.banque.nomBanque || ''}">
                            <input type="text" id="banque-titulaire" placeholder="Nom du titulaire du compte" value="${this.factureData.banque.titulaire || ''}">
                        </div>
                    </div>

                    <!-- Prestations -->
                    <div class="form-section">
                        <h3>Prestations</h3>
                        <div class="prestation-form">
                            <input type="text" id="prestation-nom" placeholder="Nom de la prestation">
                            <textarea id="prestation-desc" placeholder="Description détaillée"></textarea>
                            <input type="number" id="prestation-prix" placeholder="Prix (€)" step="0.01">
                            <div class="prestation-buttons">
                                <button id="add-prestation" class="btn-primary">
                                    ${this.currentEditIndex >= 0 ? 'Modifier la prestation' : 'Ajouter la prestation'}
                                </button>
                                <button id="cancel-edit" class="btn-secondary" style="display: ${this.currentEditIndex >= 0 ? 'inline-block' : 'none'}">
                                    Annuler l'édition
                                </button>
                            </div>
                        </div>

                        <!-- Liste des prestations -->
                        <div class="prestations-list">
                            ${this.renderPrestationsList()}
                        </div>

                        <!-- Total -->
                        <div class="total-section">
                            ${this.renderTotals()}
                        </div>
                    </div>

                    <!-- Actions -->
                    <div class="form-section">
                        <div class="action-buttons">
                            <button id="preview-facture" class="btn-secondary">Prévisualiser</button>
                            <button id="save-facture" class="btn-success">Sauvegarder PDF</button>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    // Rendu de la liste des prestations
    renderPrestationsList() {
        if (this.prestations.length === 0) {
            return '<p class="empty-list">Aucune prestation ajoutée</p>';
        }

        return this.prestations.map((prestation, index) => `
            <div class="prestation-item">
                <div class="prestation-content">
                    <h4>${prestation.nom}</h4>
                    <p>${prestation.description}</p>
                    <span class="prix">${prestation.prix}€</span>
                </div>
                <div class="prestation-actions">
                    <button onclick="factureManager.editPrestation(${index})" class="btn-edit">Modifier</button>
                    <button onclick="factureManager.deletePrestation(${index})" class="btn-delete">Supprimer</button>
                </div>
            </div>
        `).join('');
    }

    // Calcul du total
    calculateTotal() {
        return this.prestations.reduce((total, prestation) => total + parseFloat(prestation.prix || 0), 0).toFixed(2);
    }

    // Rendu des totaux selon le type de facture
    renderTotals() {
        const total = parseFloat(this.calculateTotal());
        
        if (total === 0) {
            return '<strong>Total: 0.00€</strong>';
        }

        switch(this.factureData.type) {
            case 'ACMP':
                const fraisFixes = 50; // Frais fixes d'acompte
                const acompte = total * 0.30;
                const totalAPayer = acompte + fraisFixes;
                return `
                    <div class="total-breakdown">
                        <div class="total-line">Total HT: ${total.toFixed(2)}€</div>
                        <div class="total-line">Acompte (30%): ${acompte.toFixed(2)}€</div>
                        <div class="total-line">Frais fixes: ${fraisFixes.toFixed(2)}€</div>
                        <div class="total-line final"><strong>Total à payer: ${totalAPayer.toFixed(2)}€</strong></div>
                    </div>
                `;

            case 'LVF':
                const accompteInitial = total * 0.30 + 50; // Supposé déjà payé
                const restant = total - accompteInitial;
                return `
                    <div class="total-breakdown">
                        <div class="total-line">Total HT: ${total.toFixed(2)}€</div>
                        <div class="total-line">Acompte déjà versé: -${accompteInitial.toFixed(2)}€</div>
                        <div class="total-line final"><strong>Solde à payer: ${restant.toFixed(2)}€</strong></div>
                    </div>
                `;

            case 'DSVP':
                return `
                    <div class="total-breakdown">
                        <div class="total-line">Total HT: ${total.toFixed(2)}€</div>
                        <div class="total-line final"><strong>Total à payer: ${total.toFixed(2)}€</strong></div>
                    </div>
                `;

            default:
                return `<strong>Total: ${total.toFixed(2)}€</strong>`;
        }
    }

    // Mettre à jour seulement la section des prestations
    updatePrestationsSection() {
        const prestationsContainer = document.querySelector('.prestations-list');
        if (prestationsContainer) {
            prestationsContainer.innerHTML = this.renderPrestationsList();
        }

        const totalSection = document.querySelector('.total-section');
        if (totalSection) {
            totalSection.innerHTML = this.renderTotals();
        }

        const addButton = document.getElementById('add-prestation');
        if (addButton) {
            addButton.textContent = this.currentEditIndex >= 0 ? 'Modifier la prestation' : 'Ajouter la prestation';
        }

        const cancelButton = document.getElementById('cancel-edit');
        if (cancelButton) {
            cancelButton.style.display = this.currentEditIndex >= 0 ? 'inline-block' : 'none';
        }
    }

    // Mettre à jour seulement la section destinataire
    updateDestinataireSection() {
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
                if (this.factureData.clientType === 'B2B') {
                    formGrid.innerHTML = `
                        <input type="text" id="dest-nom" placeholder="Nom de l'entreprise" value="${this.factureData.destinataire.nom || ''}">
                        <input type="text" id="dest-statut" placeholder="Statut légal (SARL, SAS, etc.)" value="${this.factureData.destinataire.statut || ''}">
                        <input type="text" id="dest-siret" placeholder="Numéro SIRET" value="${this.factureData.destinataire.siret || ''}">
                        <input type="text" id="dest-adresse" placeholder="Adresse de l'entreprise" value="${this.factureData.destinataire.adresse || ''}">
                        <input type="email" id="dest-email" placeholder="Email (facultatif)" value="${this.factureData.destinataire.email || ''}">
                        <input type="text" id="dest-telephone" placeholder="Téléphone (facultatif)" value="${this.factureData.destinataire.telephone || ''}">
                    `;
                } else {
                    formGrid.innerHTML = `
                        <input type="text" id="dest-nom" placeholder="Nom Prénom" value="${this.factureData.destinataire.nom || ''}">
                        <input type="text" id="dest-adresse" placeholder="Adresse" value="${this.factureData.destinataire.adresse || ''}">
                        <input type="text" id="dest-telephone" placeholder="Téléphone" value="${this.factureData.destinataire.telephone || ''}">
                        <input type="email" id="dest-email" placeholder="Email" value="${this.factureData.destinataire.email || ''}">
                    `;
                }
            }
        }
    }

    // Attacher les événements
    attachEvents() {
        // Type de facture
        document.getElementById('facture-type').addEventListener('change', (e) => {
            this.saveFormData();
            this.factureData.type = e.target.value;
            this.factureData.numero = this.generateFactureNumber(e.target.value);
            
            // Mettre à jour l'affichage du numéro et des totaux
            const numeroDisplay = document.querySelector('.facture-info .info-item span');
            if (numeroDisplay && numeroDisplay.textContent.includes('N°')) {
                numeroDisplay.textContent = `N° ${this.factureData.numero}`;
            }
            
            this.updatePrestationsSection();
        });

        // Type de client
        document.querySelectorAll('input[name="clientType"]').forEach(radio => {
            radio.addEventListener('change', (e) => {
                this.saveFormData();
                this.factureData.clientType = e.target.value;
                this.updateDestinataireSection();
            });
        });

        // Gestion des prestations
        document.getElementById('add-prestation').addEventListener('click', () => this.addPrestation());

        const cancelBtn = document.getElementById('cancel-edit');
        if (cancelBtn) {
            cancelBtn.addEventListener('click', () => this.cancelEdit());
        }

        // Boutons d'action
        document.getElementById('preview-facture').addEventListener('click', () => this.previewFacture());
        document.getElementById('save-facture').addEventListener('click', () => this.saveFacturePDF());
    }

    // Sauvegarder les données du formulaire
    saveFormData() {
        this.factureData.expediteur = {
            nom: document.getElementById('exp-nom')?.value || '',
            dirigeant: document.getElementById('exp-dirigeant')?.value || '',
            adresse: document.getElementById('exp-adresse')?.value || '',
            telephone: document.getElementById('exp-telephone')?.value || '',
            email: document.getElementById('exp-email')?.value || '',
            siret: document.getElementById('exp-siret')?.value || ''
        };

        this.factureData.destinataire = {
            nom: document.getElementById('dest-nom')?.value || '',
            adresse: document.getElementById('dest-adresse')?.value || '',
            telephone: document.getElementById('dest-telephone')?.value || '',
            email: document.getElementById('dest-email')?.value || ''
        };

        if (this.factureData.clientType === 'B2B') {
            const siretField = document.getElementById('dest-siret');
            const statutField = document.getElementById('dest-statut');
            if (siretField) {
                this.factureData.destinataire.siret = siretField.value;
            }
            if (statutField) {
                this.factureData.destinataire.statut = statutField.value;
            }
        }

        this.factureData.references = {
            devis: document.getElementById('ref-devis')?.value || '',
            contrat: document.getElementById('ref-contrat')?.value || '',
            cahierCharges: document.getElementById('ref-cahier')?.value || ''
        };

        this.factureData.banque = {
            rib: document.getElementById('banque-rib')?.value || '',
            nomBanque: document.getElementById('banque-nom')?.value || '',
            titulaire: document.getElementById('banque-titulaire')?.value || ''
        };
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

        this.saveFormData();
        const prestation = { nom, description, prix: parseFloat(prix) };

        if (this.currentEditIndex >= 0) {
            this.prestations[this.currentEditIndex] = prestation;
            this.currentEditIndex = -1;
        } else {
            this.prestations.push(prestation);
        }

        document.getElementById('prestation-nom').value = '';
        document.getElementById('prestation-desc').value = '';
        document.getElementById('prestation-prix').value = '';

        this.updatePrestationsSection();
    }

    // Modifier une prestation
    editPrestation(index) {
        this.saveFormData();
        
        const prestation = this.prestations[index];
        document.getElementById('prestation-nom').value = prestation.nom;
        document.getElementById('prestation-desc').value = prestation.description;
        document.getElementById('prestation-prix').value = prestation.prix;
        
        this.currentEditIndex = index;
        this.updatePrestationsSection();
    }

    // Supprimer une prestation
    deletePrestation(index) {
        if (confirm('Êtes-vous sûr de vouloir supprimer cette prestation ?')) {
            this.saveFormData();
            this.prestations.splice(index, 1);
            this.updatePrestationsSection();
        }
    }

    // Annuler l'édition
    cancelEdit() {
        this.currentEditIndex = -1;
        document.getElementById('prestation-nom').value = '';
        document.getElementById('prestation-desc').value = '';
        document.getElementById('prestation-prix').value = '';
        this.updatePrestationsSection();
    }

    // Validation du formulaire
    validateForm() {
        this.saveFormData();

        // Vérifications obligatoires
        if (!this.factureData.expediteur.nom) {
            alert('Veuillez renseigner le nom de l\'expéditeur');
            return false;
        }

        if (!this.factureData.destinataire.nom) {
            alert('Veuillez renseigner le nom du destinataire');
            return false;
        }

        if (!this.factureData.banque.rib) {
            alert('Veuillez renseigner le RIB');
            return false;
        }

        if (this.prestations.length === 0) {
            alert('Veuillez ajouter au moins une prestation');
            return false;
        }

        if (!this.factureData.references.devis) {
            alert('Veuillez renseigner le numéro de devis de référence');
            return false;
        }

        return true;
    }

    // Prévisualisation
    previewFacture() {
        if (!this.validateForm()) return;

        const previewWindow = window.open('', '_blank', 'width=800,height=600');
        previewWindow.document.write(this.generateFactureHTML());
        previewWindow.document.close();
    }

    // Sauvegarder en PDF
    async saveFacturePDF() {
        if (!this.validateForm()) return;

        try {
            // Générer le numéro si pas encore fait
            if (!this.factureData.numero) {
                this.factureData.numero = this.generateFactureNumber(this.factureData.type);
            }

            // Convention de nommage: CLIENT_DATE_NUMEROFACTURE
            const today = new Date();
            const dateStr = today.toISOString().split('T')[0].replace(/-/g, '');
            const clientName = this.factureData.destinataire.nom ? 
                this.factureData.destinataire.nom.replace(/[^a-zA-Z0-9]/g, '_').substring(0, 20) : 
                'Client';
            
            const filename = `${clientName}_${dateStr}_${this.factureData.numero}.pdf`;
            
            const desktopPath = path.join(os.homedir(), 'Desktop');
            const fullPath = path.join(desktopPath, filename);
            
            const result = await ipcRenderer.invoke('save-pdf', {
                path: fullPath,
                html: this.generateFactureHTML()
            });
            
            if (result.success) {
                alert(`✅ Facture sauvegardée avec succès !\n📁 ${result.path}`);
            } else {
                console.error('Erreur:', result.error);
                this.fallbackPrintDialog();
            }
            
        } catch (error) {
            console.error('Erreur lors de la génération du PDF:', error);
            this.fallbackPrintDialog();
        }
    }

    // Méthode fallback pour l'impression
    fallbackPrintDialog() {
        const printWindow = window.open('', '_blank', 'width=800,height=600');
        printWindow.document.write(this.generateFactureHTML());
        printWindow.document.close();
        
        printWindow.onload = () => {
            setTimeout(() => {
                printWindow.print();
                alert('⚠️ Veuillez utiliser "Enregistrer au format PDF" dans la boîte de dialogue d\'impression.');
            }, 500);
        };
    }

    // Générer le HTML de la facture
    generateFactureHTML() {
        // Convertir le logo en base64
        let logoBase64 = '';
        try {
            const logoPath = path.join(process.cwd(), 'src', 'assets', 'logo.png');
            const logoBuffer = fs.readFileSync(logoPath);
            logoBase64 = `data:image/png;base64,${logoBuffer.toString('base64')}`;
        } catch (error) {
            console.error('Erreur chargement logo:', error);
            logoBase64 = '';
        }

        // Générer le numéro si pas encore fait
        if (!this.factureData.numero) {
            this.factureData.numero = this.generateFactureNumber(this.factureData.type);
        }

        const mentionsLegales = `
        <strong>MENTIONS LÉGALES :</strong><br><br>
        
        <strong>TVA :</strong> TVA non applicable, art. 293 B du CGI<br><br>
        
        <strong>IMMATRICULATION :</strong> Dispensé d'immatriculation au registre du commerce et des sociétés (RCS) et au répertoire des métiers (RM)<br><br>
        
        <strong>CONDITIONS DE RÈGLEMENT :</strong><br>
        • Paiement par virement bancaire sous 14 jours ouvrés<br>
        • Escompte pour paiement anticipé : néant<br>
        • Pénalités de retard : 3 fois le taux d'intérêt légal<br><br>
        
        <strong>PÉNALITÉS DE RETARD :</strong><br>
        En cas de retard de paiement, un courrier de rappel sera envoyé. En cas de non-respect persistant des échéances, des poursuites judiciaires seront engagées pour non-respect du contrat et défaut de paiement.<br><br>
        
        <strong>JURIDICTION :</strong><br>
        En cas de litige, seuls les tribunaux d'Amiens dans la Somme (80) en France seront compétents.
        `;

        return `
            <!DOCTYPE html>
            <html>
            <head>
                <meta charset="utf-8">
                <title>Facture ${this.factureData.numero}</title>
                <style>
                    body { font-family: Arial, sans-serif; margin: 20px; color: #333; }
                    .header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 30px; border-bottom: 2px solid #ddd; padding-bottom: 20px; }
                    .logo { width: 60px; height: 60px; }
                    .company { text-align: right; }
                    .company h2 { margin: 0; color: #667eea; }
                    .facture-info { text-align: center; margin: 20px 0; }
                    .facture-type { background-color: #667eea; color: white; padding: 10px; border-radius: 5px; display: inline-block; margin-bottom: 10px; }
                    .parties { display: flex; justify-content: space-between; margin: 30px 0; }
                    .partie { width: 45%; font-size: 12px; }
                    .partie h3 { color: #667eea; border-bottom: 1px solid #ddd; padding-bottom: 5px; font-size: 14px; }
                    .partie p { margin: 3px 0; }
                    .references { margin: 20px 0; padding: 15px; background-color: #f5f5f5; border-radius: 5px; }
                    .prestations { margin: 30px 0; }
                    .prestations table { width: 100%; border-collapse: collapse; }
                    .prestations th, .prestations td { border: 1px solid #ddd; padding: 10px; text-align: left; }
                    .prestations th { background-color: #f5f5f5; }
                    .total-section { text-align: right; margin: 20px 0; font-size: 16px; }
                    .total-breakdown { border: 2px solid #667eea; padding: 15px; background-color: #f9f9f9; }
                    .total-line { margin: 5px 0; }
                    .total-line.final { font-size: 20px; font-weight: bold; color: #667eea; border-top: 1px solid #667eea; padding-top: 10px; margin-top: 10px; }
                    .banque-info { margin: 30px 0; padding: 15px; border: 1px solid #ddd; background-color: #f9f9f9; }
                    .mentions { margin-top: 40px; font-size: 12px; color: #444; border-top: 2px solid #667eea; padding-top: 20px; line-height: 1.5; page-break-before: always; }
                    .mentions strong { color: #333; }
                    @media print { 
                        body { margin: 0; } 
                        .mentions { font-size: 11px; page-break-before: always; }
                        .partie { font-size: 11px; }
                    }
                </style>
            </head>
            <body>
                <div class="header">
                    <img src="${logoBase64}" alt="Logo" class="logo">
                    <div class="company">
                        <h2>Blume Horizon</h2>
                    </div>
                </div>

                <div class="facture-info">
                    <div class="facture-type">
                        ${this.factureData.type === 'ACMP' ? 'FACTURE D\'ACOMPTE' : 
                          this.factureData.type === 'LVF' ? 'FACTURE DE LIVRAISON FINALE' : 
                          'FACTURE PRESTATIONS DIVERSES'}
                    </div>
                    <h1>FACTURE N° ${this.factureData.numero}</h1>
                    <p><strong>Date:</strong> ${this.factureData.date} | <strong>Échéance:</strong> ${this.factureData.dateEcheance}</p>
                </div>

                <div class="references">
                    <h3>Références</h3>
                    <p><strong>Devis:</strong> ${this.factureData.references.devis}</p>
                    <p><strong>Contrat:</strong> ${this.factureData.references.contrat}</p>
                    <p><strong>Cahier des charges:</strong> ${this.factureData.references.cahierCharges}</p>
                </div>

                <div class="parties">
                    <div class="partie">
                        <h3>Expéditeur</h3>
                        <p><strong>${this.factureData.expediteur.nom}</strong></p>
                        <p>Dirigeant: ${this.factureData.expediteur.dirigeant}</p>
                        <p>${this.factureData.expediteur.adresse}</p>
                        <p>Tél: ${this.factureData.expediteur.telephone}</p>
                        <p>Email: ${this.factureData.expediteur.email}</p>
                        ${this.factureData.expediteur.siret ? '<p>SIRET: ' + this.factureData.expediteur.siret + '</p>' : ''}
                        <p><em>Auto-entrepreneur</em></p>
                    </div>
                    <div class="partie">
                        <h3>Destinataire</h3>
                        <p><strong>${this.factureData.destinataire.nom}</strong></p>
                        ${this.factureData.clientType === 'B2B' && this.factureData.destinataire.statut ? '<p>Statut légal: ' + this.factureData.destinataire.statut + '</p>' : ''}
                        <p>${this.factureData.destinataire.adresse}</p>
                        ${this.factureData.destinataire.telephone ? '<p>Tél: ' + this.factureData.destinataire.telephone + '</p>' : ''}
                        ${this.factureData.destinataire.email ? '<p>Email: ' + this.factureData.destinataire.email + '</p>' : ''}
                        ${this.factureData.clientType === 'B2B' && this.factureData.destinataire.siret ? '<p>SIRET: ' + this.factureData.destinataire.siret + '</p>' : ''}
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
                                    <td><strong>${p.nom}</strong></td>
                                    <td>${p.description}</td>
                                    <td>${p.prix}€</td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>

                <div class="total-section">
                    ${this.renderTotalsForPDF()}
                </div>

                <div class="banque-info">
                    <h3>Coordonnées bancaires pour virement</h3>
                    <p><strong>RIB (IBAN):</strong> ${this.factureData.banque.rib}</p>
                    <p><strong>Banque:</strong> ${this.factureData.banque.nomBanque}</p>
                    <p><strong>Titulaire:</strong> ${this.factureData.banque.titulaire}</p>
                </div>

                <div class="mentions">
                    <p>${mentionsLegales}</p>
                </div>
            </body>
            </html>
        `;
    }

    // Rendu des totaux pour PDF
    renderTotalsForPDF() {
        const total = parseFloat(this.calculateTotal());
        
        switch(this.factureData.type) {
            case 'ACMP':
                const fraisFixes = 50;
                const acompte = total * 0.30;
                const totalAPayer = acompte + fraisFixes;
                return `
                    <div class="total-breakdown">
                        <div class="total-line">Total HT: ${total.toFixed(2)}€</div>
                        <div class="total-line">Acompte (30%): ${acompte.toFixed(2)}€</div>
                        <div class="total-line">Frais fixes: ${fraisFixes.toFixed(2)}€</div>
                        <div class="total-line final">Total à payer: ${totalAPayer.toFixed(2)}€</div>
                        <p style="font-size: 12px; margin-top: 10px;"><em>Prestations exemptes de TVA (Auto-entrepreneur)</em></p>
                    </div>
                `;

            case 'LVF':
                const accompteInitial = total * 0.30 + 50;
                const restant = total - accompteInitial;
                return `
                    <div class="total-breakdown">
                        <div class="total-line">Total HT: ${total.toFixed(2)}€</div>
                        <div class="total-line">Acompte déjà versé: -${accompteInitial.toFixed(2)}€</div>
                        <div class="total-line final">Solde à payer: ${restant.toFixed(2)}€</div>
                        <p style="font-size: 12px; margin-top: 10px;"><em>Prestations exemptes de TVA (Auto-entrepreneur)</em></p>
                    </div>
                `;

            case 'DSVP':
                return `
                    <div class="total-breakdown">
                        <div class="total-line">Total HT: ${total.toFixed(2)}€</div>
                        <div class="total-line final">Total à payer: ${total.toFixed(2)}€</div>
                        <p style="font-size: 12px; margin-top: 10px;"><em>Prestations exemptes de TVA (Auto-entrepreneur)</em></p>
                    </div>
                `;

            default:
                return `<div class="total-breakdown"><div class="total-line final">Total: ${total.toFixed(2)}€</div></div>`;
        }
    }
}

// Instance globale pour les onclick
let factureManager;

// Exposer la classe globalement pour le chargement dynamique
window.FactureManager = FactureManager;