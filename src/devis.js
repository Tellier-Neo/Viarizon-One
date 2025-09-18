// ============================================
// MODULE DEVIS - SYSTÈME SIMPLIFIÉ SANS SAUVEGARDE
// ============================================

const { ipcRenderer } = require('electron');
const path = require('path');
const os = require('os');
const fs = require('fs');

class DevisManager {
    constructor() {
        this.prestations = [];
        this.currentEditIndex = -1;
        this.devisData = {
            numero: this.generateDevisNumber(),
            date: new Date().toLocaleDateString('fr-FR'),
            dateValidite: this.getValidityDate(),
            expediteur: {},
            destinataire: {},
            type: 'B2C', // B2C ou B2B
            prestations: [],
            total: 0
        };
        this.init();
    }

    // Génération du numéro de devis
    generateDevisNumber() {
        const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        const randomLetter = letters[Math.floor(Math.random() * letters.length)];
        return 'DVS' + Math.floor(Math.random() * 10000000).toString().padStart(7, '0') + randomLetter;
    }

    // Date de validité (1 mois après)
    getValidityDate() {
        const date = new Date();
        date.setMonth(date.getMonth() + 1);
        return date.toLocaleDateString('fr-FR');
    }

    // Initialisation du module
    init() {
        this.render();
        this.attachEvents();
    }

    // Rendu du module devis
    render() {
        const contentArea = document.getElementById('content-area');
        contentArea.innerHTML = `
            <div class="devis-container">
                <div class="devis-header">
                    <h1>Créateur de Devis</h1>
                    <div class="devis-info">
                        <span><strong>N° Devis:</strong> ${this.devisData.numero}</span>
                        <span><strong>Date:</strong> ${this.devisData.date}</span>
                        <span><strong>Valide jusqu'au:</strong> ${this.devisData.dateValidite}</span>
                    </div>
                </div>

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
                        <h3>Expéditeur (Auto-entrepreneur)</h3>
                        <div class="form-grid">
                            <input type="text" id="exp-nom" placeholder="Nom de l'entreprise / Raison sociale" value="${this.devisData.expediteur.nom || ''}">
                            <input type="text" id="exp-dirigeant" placeholder="Nom du dirigeant" value="${this.devisData.expediteur.dirigeant || ''}">
                            <input type="text" id="exp-adresse" placeholder="Adresse de l'entreprise" value="${this.devisData.expediteur.adresse || ''}">
                            <input type="text" id="exp-telephone" placeholder="Téléphone professionnel" value="${this.devisData.expediteur.telephone || ''}">
                            <input type="email" id="exp-email" placeholder="Email professionnel" value="${this.devisData.expediteur.email || ''}">
                            <input type="text" id="exp-siret" placeholder="Numéro SIRET" value="${this.devisData.expediteur.siret || ''}">
                        </div>
                    </div>

                    <!-- Destinataire -->
                    <div class="form-section">
                        <h3>Destinataire</h3>
                        <div class="form-grid">
                            ${this.devisData.type === 'B2B' ? `
                                <input type="text" id="dest-nom" placeholder="Nom de l'entreprise" value="${this.devisData.destinataire.nom || ''}">
                                <input type="text" id="dest-statut" placeholder="Statut légal (SARL, SAS, etc.)" value="${this.devisData.destinataire.statut || ''}">
                                <input type="text" id="dest-siret" placeholder="Numéro SIRET" value="${this.devisData.destinataire.siret || ''}">
                                <input type="text" id="dest-adresse" placeholder="Adresse de l'entreprise" value="${this.devisData.destinataire.adresse || ''}">
                                <input type="email" id="dest-email" placeholder="Email (facultatif)" value="${this.devisData.destinataire.email || ''}">
                                <input type="text" id="dest-telephone" placeholder="Téléphone (facultatif)" value="${this.devisData.destinataire.telephone || ''}">
                            ` : `
                                <input type="text" id="dest-nom" placeholder="Nom Prénom" value="${this.devisData.destinataire.nom || ''}">
                                <input type="text" id="dest-adresse" placeholder="Adresse" value="${this.devisData.destinataire.adresse || ''}">
                                <input type="text" id="dest-telephone" placeholder="Téléphone" value="${this.devisData.destinataire.telephone || ''}">
                                <input type="email" id="dest-email" placeholder="Email" value="${this.devisData.destinataire.email || ''}">
                            `}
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
                            <strong>Total HT: ${this.calculateTotal()}€</strong>
                            <p class="tva-info">Prestations exemptes de TVA (Auto-entrepreneur)</p>
                        </div>
                    </div>

                    <!-- Actions -->
                    <div class="form-section">
                        <div class="action-buttons">
                            <button id="preview-devis" class="btn-primary">Prévisualiser</button>
                            <button id="save-devis" class="btn-success">Sauvegarder PDF</button>
                        </div>
                    </div>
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
                    <h4>${prestation.nom}</h4>
                    <p>${prestation.description}</p>
                    <span class="prix">${prestation.prix}€</span>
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

        // Bouton annuler édition
        const cancelBtn = document.getElementById('cancel-edit');
        if (cancelBtn) {
            cancelBtn.addEventListener('click', () => this.cancelEdit());
        }

        // Boutons d'action
        document.getElementById('preview-devis').addEventListener('click', () => this.previewDevis());
        document.getElementById('save-devis').addEventListener('click', () => this.saveDevisPDF());
    }

    // Sauvegarder les données du formulaire
    saveFormData() {
        this.devisData.expediteur = {
            nom: document.getElementById('exp-nom').value,
            dirigeant: document.getElementById('exp-dirigeant').value,
            adresse: document.getElementById('exp-adresse').value,
            telephone: document.getElementById('exp-telephone').value,
            email: document.getElementById('exp-email').value,
            siret: document.getElementById('exp-siret').value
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

        // Sauvegarder les données du formulaire avant d'ajouter
        this.saveFormData();

        const prestation = { nom, description, prix: parseFloat(prix) };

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
                <strong>Total HT: ${total}€</strong>
                <p class="tva-info">Prestations exemptes de TVA (Auto-entrepreneur)</p>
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
                        <input type="text" id="dest-nom" placeholder="Nom de l'entreprise" value="${this.devisData.destinataire.nom || ''}">
                        <input type="text" id="dest-statut" placeholder="Statut légal (SARL, SAS, etc.)" value="${this.devisData.destinataire.statut || ''}">
                        <input type="text" id="dest-siret" placeholder="Numéro SIRET" value="${this.devisData.destinataire.siret || ''}">
                        <input type="text" id="dest-adresse" placeholder="Adresse de l'entreprise" value="${this.devisData.destinataire.adresse || ''}">
                        <input type="email" id="dest-email" placeholder="Email (facultatif)" value="${this.devisData.destinataire.email || ''}">
                        <input type="text" id="dest-telephone" placeholder="Téléphone (facultatif)" value="${this.devisData.destinataire.telephone || ''}">
                    `;
                } else {
                    // Champs pour B2C : particulier
                    formGrid.innerHTML = `
                        <input type="text" id="dest-nom" placeholder="Nom Prénom" value="${this.devisData.destinataire.nom || ''}">
                        <input type="text" id="dest-adresse" placeholder="Adresse" value="${this.devisData.destinataire.adresse || ''}">
                        <input type="text" id="dest-telephone" placeholder="Téléphone" value="${this.devisData.destinataire.telephone || ''}">
                        <input type="email" id="dest-email" placeholder="Email" value="${this.devisData.destinataire.email || ''}">
                    `;
                }
            }
        }
    }

    // Validation du formulaire
    validateForm() {
        this.saveFormData();
        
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
    previewDevis() {
        if (!this.validateForm()) return;

        const previewWindow = window.open('', '_blank', 'width=800,height=600');
        previewWindow.document.write(this.generateDevisHTML());
        previewWindow.document.close();
    }

    // Sauvegarder en PDF
    async saveDevisPDF() {
        if (!this.validateForm()) return;

        try {
            // Générer le nom de fichier avec la convention CLIENT_DATE_NUMERODEVIS
            const today = new Date();
            const dateStr = today.toISOString().split('T')[0].replace(/-/g, '');
            const clientName = this.devisData.destinataire.nom ? 
                this.devisData.destinataire.nom.replace(/[^a-zA-Z0-9]/g, '_').substring(0, 20) : 
                'Client';
            
            const filename = `${clientName}_${dateStr}_${this.devisData.numero}.pdf`;
            
            // Utiliser l'API Electron pour sauvegarder le PDF
            const { ipcRenderer } = require('electron');
            const os = require('os');
            const path = require('path');
            
            // Obtenir le chemin du bureau
            const desktopPath = path.join(os.homedir(), 'Desktop');
            const fullPath = path.join(desktopPath, filename);
            
            // Sauvegarder directement via l'API Electron
            const result = await ipcRenderer.invoke('save-pdf', {
                path: fullPath,
                html: this.generateDevisHTML()
            });
            
            if (result.success) {
                alert(`✅ PDF sauvegardé avec succès !\n📁 ${result.path}`);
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
                alert('⚠️ Veuillez utiliser "Enregistrer au format PDF" dans la boîte de dialogue d\'impression.');
            }, 500);
        };
    }

    // Générer le HTML du devis
    generateDevisHTML() {
        // Convertir le logo en base64 pour l'intégrer directement dans le HTML
        const fs = require('fs');
        let logoBase64 = '';
        try {
            const logoPath = path.join(process.cwd(), 'src', 'assets', 'logo.png');
            const logoBuffer = fs.readFileSync(logoPath);
            logoBase64 = `data:image/png;base64,${logoBuffer.toString('base64')}`;
        } catch (error) {
            console.error('Erreur chargement logo:', error);
            logoBase64 = ''; // Logo vide si erreur
        }
        
        const conditions = `
        <strong>CONDITIONS GÉNÉRALES :</strong><br><br>
        
        <strong>1. VALIDITÉ ET ENGAGEMENT</strong><br>
        Le présent devis est valable 30 jours à compter de sa date d'émission.<br>
        La signature du devis par le client exprime son accord de principe sur la prestation envisagée, mais ne constitue pas à elle seule un engagement contractuel définitif.<br><br>
        
        L'engagement des parties n'est réputé formé qu'après :<br><br>
        
        1 - la signature d'un contrat de prestation reprenant l'ensemble des conditions générales et particulières, incluant le cahier des charges annexé ;<br><br>
        
        2- le versement de l'acompte prévu au contrat.<br><br>
        
        En l'absence de signature du contrat associé, le devis signé conserve la valeur d'une proposition commerciale et ne saurait à lui seul engager le prestataire.<br><br>
        
        <strong>2. PRIX ET MODALITÉS</strong><br>
        Les prix indiqués sont forfaitaires et exprimés en euros hors taxes. En qualité d'auto-entrepreneur, le prestataire bénéficie de la franchise de TVA (article 293 B du CGI). Les tarifs sont fermes et non révisables sauf modification substantielle du cahier des charges initial.<br><br>
        
        <strong>3. PRESTATIONS VARIABLES</strong><br>
        Certains postes peuvent être soumis à variation tarifaire selon les fournisseurs tiers (noms de domaine, hébergement, licences logicielles, etc.). Le client en sera informé préalablement à tout engagement.<br><br>
        
        <strong>4. EXÉCUTION DES PRESTATIONS</strong><br>
        Aucune prestation ne sera initiée sans signature préalable d'un contrat de prestation et versement d'un acompte. Les délais d'exécution courent à compter de la réception de l'ensemble des éléments nécessaires fournis par le client.<br><br>
        
        <strong>5. PROPRIÉTÉ INTELLECTUELLE</strong><br>
        Les droits de propriété intellectuelle sur les créations et développements restent la propriété du prestataire sauf mention contraire dans le contrat. Toute cession de droits fera l'objet d'une facturation supplémentaire selon accord préalable entre les parties.<br><br>
        
        <strong>6. GARANTIE ET RESPONSABILITÉ</strong><br>
        Le prestataire s'engage à réaliser les prestations conformément aux règles de l'art. Sa responsabilité est limitée au montant de la prestation facturée. Aucune garantie n'est accordée sur les éléments fournis par le client ou les services tiers.<br><br>
        
        <strong>7. RÉGLEMENT DES LITIGES</strong><br>
        En cas de litige, les parties s'efforceront de trouver une solution amiable. À défaut, les tribunaux d'Amiens dans la Somme (80) en France seront seuls compétents.
        `;

        return `
            <!DOCTYPE html>
            <html>
            <head>
                <meta charset="utf-8">
                <title>Devis ${this.devisData.numero}</title>
                <style>
                    body { font-family: Arial, sans-serif; margin: 20px; color: #333; }
                    .header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 30px; border-bottom: 2px solid #ddd; padding-bottom: 20px; }
                    .logo { width: 60px; height: 60px; }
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
                </style>
            </head>
            <body>
                <div class="header">
                    <img src="${logoBase64}" alt="Logo" class="logo">
                    <div class="company">
                        <h2>Blume Horizon</h2>
                    </div>
                </div>

                <div class="devis-info">
                    <h1>DEVIS N° ${this.devisData.numero}</h1>
                    <p><strong>Date:</strong> ${this.devisData.date} | <strong>Valide jusqu'au:</strong> ${this.devisData.dateValidite}</p>
                </div>

                <div class="parties">
                    <div class="partie">
                        <h3>Expéditeur</h3>
                        <p><strong>${this.devisData.expediteur.nom}</strong></p>
                        <p>Dirigeant: ${this.devisData.expediteur.dirigeant}</p>
                        <p>${this.devisData.expediteur.adresse}</p>
                        <p>Tél: ${this.devisData.expediteur.telephone}</p>
                        <p>Email: ${this.devisData.expediteur.email}</p>
                        ${this.devisData.expediteur.siret ? '<p>SIRET: ' + this.devisData.expediteur.siret + '</p>' : ''}
                        <p><em>Auto-entrepreneur</em></p>
                    </div>
                    <div class="partie">
                        <h3>Destinataire</h3>
                        <p><strong>${this.devisData.destinataire.nom}</strong></p>
                        ${this.devisData.type === 'B2B' && this.devisData.destinataire.statut ? '<p>Statut légal: ' + this.devisData.destinataire.statut + '</p>' : ''}
                        <p>${this.devisData.destinataire.adresse}</p>
                        ${this.devisData.destinataire.telephone ? '<p>Tél: ' + this.devisData.destinataire.telephone + '</p>' : ''}
                        ${this.devisData.destinataire.email ? '<p>Email: ' + this.devisData.destinataire.email + '</p>' : ''}
                        ${this.devisData.type === 'B2B' && this.devisData.destinataire.siret ? '<p>SIRET: ' + this.devisData.destinataire.siret + '</p>' : ''}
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

                <div class="total">
                    <p>Total HT: ${this.calculateTotal()}€</p>
                    <p style="font-size: 14px; font-weight: normal;">Prestations exemptes de TVA (Auto-entrepreneur)</p>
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