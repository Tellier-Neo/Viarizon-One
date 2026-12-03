# Viarizon One

![Viarizon One](src/assets/Viarizon%20One-Photoroom.png)

[![Windows CI](https://github.com/Tellier-Neo/Viarizon-Suite-ITN/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Tellier-Neo/Viarizon-Suite-ITN/actions/workflows/ci.yml)
![Plateforme](https://img.shields.io/badge/plateforme-Windows%20x64-0078D4.svg)
![Licence](https://img.shields.io/badge/licence-personnalis%C3%A9e%20%7C%20sans%20revente-orange.svg)

**Viarizon One** est un CRM de bureau pour Windows qui regroupe la gestion des clients, prospects, projets, documents commerciaux et relances. L’application est développée avec Electron, JavaScript et Express, et propose plusieurs moteurs de stockage.

| | |
| --- | --- |
| Version du logiciel | 27.1 |
| Nom du build | Northstar27.1 |
| Plateforme | Windows x64 (version portable) |
| Stockages | JSON, SQLite, MySQL / MariaDB |

## Fonctionnalités

- Gestion des clients et prospects B2B et B2C, avec plusieurs contacts et adresses.
- Pipeline commercial configurable, activités, tâches, échéances et tableau de bord de suivi.
- Suivi des projets : client associé, statut, dates, budget et références documentaires.
- Création, aperçu PDF et export de devis, factures, contrats et cahiers des charges.
- Brouillons CRM, numérotation documentaire, suivi des paiements et création d’avoirs à partir de factures émises.
- Catalogue partagé de produits et prestations, bibliothèque de clauses réutilisables et profil d’entreprise.
- Recherche, filtres et pagination côté serveur, import CSV avec aperçu, export CSV, stockage PDF et archivage/restauration.
- Thèmes clair et sombre, densité compacte ou confortable, préférences utilisateur.

## Téléchargement

Le build portable Windows est généré sous le nom `Viarizon-One-Portable.exe` dans le dossier `portable/`. Pour le créer localement, suivez les instructions de compilation ci-dessous. GitHub Actions exécute également les tests et la génération du paquet Windows à chaque push et pull request.

## Prérequis

- Windows 10 ou version ultérieure (x64)
- Node.js et npm pour le développement ou la compilation locale

Le projet utilise Node.js 22 dans sa CI.

## Installation et démarrage

```bash
git clone https://github.com/Tellier-Neo/Viarizon-Suite-ITN.git
cd Viarizon-Suite-ITN
npm ci
npm start
```

Par défaut, l’application démarre avec un profil JSON local. Le moteur de stockage actif se choisit dans **Paramètres → Stockage des données**.

### Générer le paquet portable Windows

```bash
npm run build
```

L’exécutable portable est créé dans `portable/Viarizon-One-Portable.exe`. L’icône Windows et l’identité visuelle du produit sont configurées dans `package.json` et `src/assets/`.

### Exécuter les vérifications automatisées

```bash
npm test
```

## Stockage des données

| Moteur | Usage prévu | Remarques |
| --- | --- | --- |
| JSON | Un seul poste | Écritures atomiques et verrouillage ; ne convient pas aux écritures simultanées depuis plusieurs postes. |
| SQLite | Un seul poste | Base relationnelle locale avec migrations de schéma versionnées. |
| MySQL / MariaDB | Base partagée ou d’entreprise | Les connexions distantes nécessitent TLS. Utilisez un compte à privilèges limités. |

Les paramètres de stockage permettent de tester une connexion, transférer les données, exporter une sauvegarde et restaurer un profil vide. Un transfert copie et vérifie les données sans supprimer automatiquement la source. Les sauvegardes peuvent contenir des données personnelles et des PDF : protégez-les en conséquence. N’utilisez pas un dossier synchronisé comme base multi-écriture pour JSON ou SQLite.

L’API Express locale écoute sur `127.0.0.1`, sur un port éphémère, et exige un jeton renouvelé à chaque lancement. Les identifiants MySQL configurés dans l’application Windows sont protégés au moyen du stockage sécurisé d’Electron lorsque celui-ci est disponible.

### Données utilisateur et paramètres partagés

Les préférences d’apparence sont conservées dans le dossier de données utilisateur d’Electron. Le profil de stockage y est conservé séparément. Le profil d’entreprise, les paramètres documentaires, la numérotation, le catalogue et la bibliothèque de clauses sont stockés dans la base CRM active. Les installations connectées à cette même base partagent ces paramètres.

## Documents et numérotation

Les générateurs réservent leurs numéros dans un registre central, également utilisé lors de l’émission des brouillons CRM. Les modes disponibles sont séquentiel, année civile, exercice fiscal, aléatoire et manuel, avec préfixe facultatif. Les brouillons des générateurs peuvent être enregistrés dans le CRM et associés à un client et, si besoin, à un projet. Les PDF exportés peuvent aussi être archivés dans le CRM.

Les factures prennent en charge les paiements partiels ou complets. Une facture émise peut servir à créer un brouillon d’avoir qui reprend ses lignes. Un document émis ne peut plus être modifié.

Les modèles de documents sont génériques et configurables. Vérifiez les champs, taxes et mentions requis selon chaque situation. L’application ne certifie pas la conformité juridique, fiscale ou à la facturation électronique.

## Structure du projet

```text
src/
├── assets/              # Logo PNG et icône Windows
├── storage/             # Adaptateurs et schémas JSON, SQLite, MySQL/MariaDB
├── main.js              # Processus Electron, fenêtres et génération PDF
├── preload.js           # API restreinte entre l’interface et Electron
├── server.js            # API CRM locale protégée
├── main.html             # Structure et navigation de l’application
├── page-main.js          # Navigation entre modules et tableau de bord
├── clientdatabase.js     # Clients, projets, brouillons, fichiers et vues CRM
├── storage-settings.js   # Préférences, stockage, catalogue et clauses partagées
├── devis.js              # Créateur de devis
├── facture.js            # Créateur de factures
├── contrats.js           # Créateur de contrats
└── cahiercharges.js      # Créateur de cahiers des charges
```

## Sécurité et confidentialité

- Viarizon One ne propose pas de comptes applicatifs ni de rôles individuels. L’accès partagé à la base dépend des droits du compte de base de données configuré.
- Conservez les identifiants de base de données, sauvegardes, dossiers clients et PDF exportés dans des emplacements protégés.
- L’API de l’application est prévue pour un usage local et ne doit pas être exposée au réseau.
- Les clauses et modèles génériques du dépôt sont des bases modifiables, pas des conseils juridiques.

## Limites connues

- La cible principale de publication est Windows x64. Les autres systèmes ne font pas partie des critères de publication de cette version.
- La compatibilité MySQL / MariaDB doit être vérifiée avec la version de serveur et la configuration réellement utilisées.
- Les mentions juridiques et fiscales, règles de conservation, notices de confidentialité et exigences de facturation réglementée doivent être revues par des professionnels compétents pour le contexte visé.
- La signature du code nécessite le certificat du propriétaire et n’est pas incluse dans la configuration de build.

## Contribuer

Les modifications doivent préserver le contrat des adaptateurs de stockage et ajouter des tests automatisés pour les évolutions de l’API ou de la persistance. Exécutez `npm test` avant de soumettre une pull request. Le workflow CI lance les tests et génère le paquet Windows portable.

## Licence

Viarizon One est distribué sous la licence personnalisée décrite dans [LICENSE](LICENSE). Elle autorise l’utilisation, la modification et la redistribution gratuites avec attribution de l’auteur original, mais interdit la revente, les versions payantes et l’accès payant, y compris pour les versions modifiées. Les versions modifiées redistribuées doivent inclure leur code source et conserver les mêmes conditions.

Cette licence n’est pas une licence open source approuvée par l’OSI, car elle restreint la vente et certains usages payants. Le projet est donc publiquement consultable et modifiable selon ces conditions, mais ne doit pas être présenté comme un logiciel open source au sens strict. Les dépendances tierces restent soumises à leurs propres licences.
