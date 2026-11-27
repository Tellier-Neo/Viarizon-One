# CRM Desktop

Application de bureau de gestion de la relation client, développée avec Electron, HTML, CSS, JavaScript et Express. Elle regroupe la gestion des clients, projets et documents, ainsi que des outils de création de devis, factures, contrats et cahiers des charges.

## Démarrage

Prérequis : Node.js et npm.

```bash
npm install
npm start
```

Le serveur Express local démarre avec l'application. Au premier lancement, les données sont enregistrées dans un fichier JSON du dossier utilisateur de l'application. Le moteur peut être changé dans **Paramètres de stockage**.

Pour créer le paquet Windows portable :

```bash
npm run build
```

Les fichiers de sortie sont générés dans `portable/`.

Les préférences d’affichage et de création de documents sont conservées dans `app-preferences.json`, dans le dossier utilisateur Electron (`app.getPath('userData')`). Elles comprennent les thèmes clair/sombre, la densité de l’interface, le profil d’entreprise, la langue, la devise et les valeurs documentaires proposées par défaut. Le profil de stockage est conservé séparément dans `storage-profile.json` au même emplacement.

## Stockage

Les moteurs proposés sont :

- **JSON** : fichier local, prévu pour une utilisation sur un poste.
- **SQLite** : base locale, prévue pour une utilisation sur un poste.
- **MySQL / MariaDB** : base locale ou distante. Les connexions distantes doivent utiliser TLS.

Les migrations versionnées créent le schéma CRM lors de l'initialisation d'une base SQL; l'interface demande confirmation avant cette opération. Les identifiants MySQL enregistrés sont protégés avec le stockage sécurisé fourni par Electron/Windows. Les anciennes variables `MYSQL_HOST`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE`, `MYSQL_PORT` et `MYSQL_SSL` peuvent servir à une configuration initiale.

Le transfert de moteur copie puis vérifie les données et conserve le stockage source. L'import d'une sauvegarde est limité à un profil vide. Les sauvegardes JSON contiennent les données CRM et les fichiers PDF et doivent être protégées comme des données confidentielles. Le stockage JSON et SQLite ne convient pas à plusieurs postes écrivant simultanément dans un dossier synchronisé.

Le serveur local écoute uniquement sur `127.0.0.1` et utilise un port éphémère. L'API est protégée par un jeton généré à chaque lancement.

## Parcours CRM

La liste des clients propose une recherche et des filtres côté serveur, une pagination, ainsi que l'import CSV avec aperçu des erreurs et des doublons et l'export CSV. Les valeurs exportées sont neutralisées contre l'interprétation de formules par les tableurs. Les étapes du pipeline sont configurables dans les paramètres; une étape active en cours, gagnée et perdue est nécessaire.

Depuis un profil client, les contacts, adresses, tâches, activités, projets, fichiers PDF et brouillons documentaires sont enregistrés dans le moteur choisi. Les brouillons comportent des lignes tarifaires et sont protégés par une version pour éviter d'écraser une modification concurrente. Les documents peuvent être émis avec une numérotation annuelle séquentielle, puis recevoir des paiements partiels; leur émission les rend immuables. Lors de l’export, les générateurs autonomes peuvent archiver le PDF et sa référence dans la fiche client choisie. Le rattachement direct aux projets et la reprise des brouillons par ces générateurs restent à intégrer.

La page d'accueil présente le nombre de clients convertis et de prospects, les projets en cours, les tâches ouvertes ou échues, les factures échues et les brouillons, avec les tâches à suivre.

## Architecture

```text
.
├── README.md
├── package.json
├── package-lock.json
├── .gitignore
└── src/
    ├── main.js                 # Fenêtre Electron, IPC et export PDF
    ├── server.js               # API Express locale et gestion du stockage
    ├── storage/                # Schémas, migrations et adaptateurs JSON/SQLite/MySQL
    ├── preload.js              # API IPC limitée exposée à l'interface
    ├── storage-settings.js     # Configuration et portabilité du stockage
    ├── main.html               # Interface et navigation principale
    ├── page-main.js            # Navigation et chargement des modules
    ├── dashboard.css            # Styles du tableau de bord
    ├── common.css              # Styles partagés
    ├── clientdatabase.js       # Clients, projets, documents et fichiers
    ├── devis.js                # Création et export de devis
    ├── devis.css               # Styles du module de devis
    ├── facture.js              # Création et export de factures
    ├── facture.css             # Styles du module de facturation
    ├── contrats.js             # Contrats et sélection de clauses
    ├── cahiercharges.js        # Cahiers des charges et export
    └── clauses_*.json          # Bibliothèque de clauses de contrat
```

### Composants

- `src/main.js` crée la fenêtre Electron, démarre le serveur, protège les identifiants de base et traite les demandes de génération PDF et de sauvegarde.
- `src/main.html` fournit la structure de l'application et charge les modules d'interface.
- `src/page-main.js` relie la navigation aux différents outils.
- `src/clientdatabase.js` gère les clients, projets, contacts, adresses, pipeline commercial, activités, tâches, brouillons, fichiers PDF et import/export CSV.
- `src/devis.js`, `src/facture.js`, `src/contrats.js` et `src/cahiercharges.js` contiennent les outils de création de documents.
- `src/clauses_*.json` contient des modèles de clauses sélectionnables dans le générateur de contrats. Ces textes ne constituent pas un avis juridique.
- La bibliothèque de clauses est répartie en fichiers pour le paiement, les finances, la livraison, la maintenance, la propriété intellectuelle et légale, les licences, la confidentialité, les données personnelles, la résiliation, la force majeure et les litiges.
- Fichiers de clauses : `clauses_paiement.json`, `clauses_finance.json`, `clauses_livraison.json`, `clauses_maintenance.json`, `clauses_propriete_intellectuelle.json`, `clauses_propriete_legale.json`, `clauses_licence.json`, `clauses_confidentialite.json`, `clauses_rgpd_donnees.json`, `clauses_resiliation.json`, `clauses_resiliation_force_majeure.json` et `clauses_litiges.json`.
- `src/server.js` expose l'API CRM locale; les adaptateurs de `src/storage/` fournissent les moteurs de stockage.
- Les fichiers CSS dédiés définissent la présentation des modules; `common.css` et `dashboard.css` couvrent des styles partagés.

## Remarques

- L'application ne comporte pas de compte utilisateur ni de système de connexion. Les identifiants MySQL configurés par environnement servent uniquement à accéder à la base de données.
- Les modèles de documents sont génériques. Vérifiez et complétez les informations et mentions requises selon le contexte avant d'utiliser un document.
- `npm test` exécute les tests Node.js portant sur les adaptateurs, l'API, les fichiers PDF et le transfert JSON/SQLite.
- Le workflow `.github/workflows/ci.yml` exécute les tests et le paquet portable Windows sur chaque push et pull request.
- La compatibilité avec des serveurs MySQL/MariaDB distants doit encore être validée sur les versions et configurations réellement utilisées. Les documents générés nécessitent une revue juridique et fiscale professionnelle avant un usage réglementé.
